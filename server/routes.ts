import { Router, type Request, type Response } from "express";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { and, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "./db";
import { announcements, customers, notifications, pushSubscriptions, transactions, type Announcement, type Customer } from "@shared/schema";
import { announcementSchema, customerUpdateSchema, notifySchema, registerSchema, settingsUpdateSchema } from "@shared/api";
import { romeParts } from "@shared/hours";
import { normalizePhone } from "@shared/phone";
import { RULE_IDS, renderTemplate, type RuleId } from "@shared/rules";
import { ADMIN_SESSION_MS, appLoginToken, rateLimit, requireAdmin, requireCustomer, verifyAppToken } from "./auth";
import { getSettings, toPublic, updateSettings } from "./settings";
import { getVapidPublicKey, sendToCustomers } from "./push";
import { findMatches, runAutoRules, runScheduledReminders, sendRule } from "./rules-engine";
import { agenda, setSingleAppointment } from "./agenda";
import { joinDogs } from "@shared/agenda";

export const api = Router();

const newQrToken = () => crypto.randomBytes(16).toString("hex");
const fail = (res: Response, status: number, error: string) => res.status(status).json({ error });
const idParam = (req: Request) => Number.parseInt(String(req.params.id), 10);

function capitalize(s: string) {
  return s.trim().replace(/\s+/g, " ").toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
}

/** Cani dal modulo: elenco (uno per riga) oppure il vecchio campo unico */
function dogFields(dogs: string[] | undefined, dogName: string | undefined) {
  const list = (dogs ?? (dogName ? [dogName] : [])).map(capitalize).filter(Boolean);
  return { dogs: list, dogName: joinDogs(list) };
}

function publicCustomer(c: Customer) {
  return {
    id: c.id, firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, dogs: c.dogs, phone: c.phone,
    points: c.points, rewardsRedeemed: c.rewardsRedeemed, lastVisitAt: c.lastVisitAt,
    nextAppointmentAt: c.nextAppointmentAt, nextService: c.nextService, reminderOffsets: c.reminderOffsets, qrToken: c.qrToken, createdAt: c.createdAt,
  };
}

// ───────────── Pubblico ─────────────

api.get("/health", (_req, res) => res.json({ ok: true }));

api.get("/settings", async (_req, res) => {
  res.json(toPublic(await getSettings()));
});

// ───────────── Bacheca avvisi ─────────────

function announcementDTO(a: Announcement) {
  return { ...a, showWhatsapp: !!a.showWhatsapp, active: !!a.active };
}

/** Avvisi attivi oggi (ora italiana), nell'ordine scelto dall'admin. */
api.get("/announcements", async (_req, res) => {
  const today = romeParts().dateKey;
  const rows = await db.select().from(announcements)
    .where(and(
      eq(announcements.active, 1),
      or(isNull(announcements.startsOn), sql`${announcements.startsOn} <= ${today}`),
      or(isNull(announcements.endsOn), sql`${announcements.endsOn} >= ${today}`),
    ))
    .orderBy(announcements.sortOrder, desc(announcements.createdAt));
  res.json(rows.map(announcementDTO));
});

// ───────────── Cliente: accesso con numero di telefono ─────────────

api.post("/auth/customer", rateLimit(30, 10 * 60_000), async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Dati non validi.");
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) return fail(res, 400, "Numero di telefono non valido. Esempio: 333 1234567");

  const [existing] = await db.select().from(customers).where(eq(customers.phone, phone));
  if (existing) {
    req.session.customerId = existing.id;
    return res.json({ status: "login", customer: publicCustomer(existing) });
  }
  const { firstName, lastName, dogName, dogs, privacy } = parsed.data;
  if (!firstName || !lastName) {
    return res.json({ status: "needs_registration" });
  }
  if (!privacy) return fail(res, 400, "Per creare la tessera è necessario accettare l'informativa privacy.");
  const [created] = await db.insert(customers).values({
    firstName: capitalize(firstName), lastName: capitalize(lastName), ...dogFields(dogs, dogName),
    phone, qrToken: newQrToken(),
  }).onConflictDoNothing().returning();
  const customer = created ?? (await db.select().from(customers).where(eq(customers.phone, phone)))[0];
  req.session.customerId = customer.id;
  res.json({ status: created ? "registered" : "login", customer: publicCustomer(customer) });
});

/** Primo avvio dell'app installata: entra con il pass dello start_url */
api.post("/auth/app", rateLimit(30, 10 * 60_000), async (req, res) => {
  const id = verifyAppToken(String(req.body?.token ?? ""));
  if (!id) return fail(res, 401, "Accesso scaduto: entra con il tuo numero.");
  const [c] = await db.select().from(customers).where(eq(customers.id, id));
  if (!c) return fail(res, 401, "Tessera non trovata.");
  req.session.customerId = c.id;
  req.session.save(() => res.json({ customer: publicCustomer(c) }));
});

api.post("/auth/logout", (req, res) => {
  delete req.session.customerId;
  req.session.save(() => res.json({ ok: true }));
});

api.get("/me", requireCustomer, async (req, res) => {
  const [c] = await db.select().from(customers).where(eq(customers.id, req.session.customerId!));
  if (!c) {
    delete req.session.customerId;
    return fail(res, 401, "Tessera non trovata.");
  }
  const [{ unread }] = await db.select({ unread: sql<number>`count(*)::int` }).from(notifications)
    .where(and(eq(notifications.customerId, c.id), isNull(notifications.readAt)));
  const [{ subs }] = await db.select({ subs: sql<number>`count(*)::int` }).from(pushSubscriptions)
    .where(eq(pushSubscriptions.customerId, c.id));
  res.json({ customer: publicCustomer(c), unread, pushDevices: subs, appToken: appLoginToken(c.id) });
});

api.get("/me/notifications", requireCustomer, async (req, res) => {
  const rows = await db.select().from(notifications)
    .where(eq(notifications.customerId, req.session.customerId!))
    .orderBy(desc(notifications.createdAt)).limit(50);
  res.json(rows);
});

api.post("/me/notifications/read", requireCustomer, async (req, res) => {
  await db.update(notifications).set({ readAt: new Date() })
    .where(and(eq(notifications.customerId, req.session.customerId!), isNull(notifications.readAt)));
  res.json({ ok: true });
});

// ───────────── Web Push ─────────────

api.get("/push/public-key", (_req, res) => res.json({ publicKey: getVapidPublicKey() }));

const subSchema = z.object({
  endpoint: z.string().url().max(2000),
  keys: z.object({ p256dh: z.string().min(10).max(300), auth: z.string().min(4).max(100) }),
});

api.post("/push/subscribe", requireCustomer, async (req, res) => {
  const parsed = subSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Iscrizione non valida.");
  const { endpoint, keys } = parsed.data;
  await db.insert(pushSubscriptions)
    .values({ customerId: req.session.customerId!, endpoint, p256dh: keys.p256dh, auth: keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { customerId: req.session.customerId!, p256dh: keys.p256dh, auth: keys.auth },
    });
  res.json({ ok: true });
});

api.post("/push/unsubscribe", requireCustomer, async (req, res) => {
  const endpoint = String(req.body?.endpoint ?? "");
  await db.delete(pushSubscriptions).where(and(
    eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.customerId, req.session.customerId!),
  ));
  res.json({ ok: true });
});

// ───────────── Cron esterno (per deploy Autoscale) ─────────────

api.all("/cron/run", async (req, res) => {
  const key = req.get("x-cron-key") ?? String(req.query.key ?? "");
  const secret = process.env.CRON_SECRET;
  if (!secret || key.length !== secret.length || !crypto.timingSafeEqual(Buffer.from(key), Buffer.from(secret))) {
    return fail(res, 401, "Chiave non valida.");
  }
  res.json({ ok: true, sent: await runAutoRules(), reminders: await runScheduledReminders() });
});

// ───────────── Admin ─────────────

api.post("/admin/login", rateLimit(10, 15 * 60_000), async (req, res) => {
  const pin = String(req.body?.pin ?? "");
  const s = await getSettings();
    if (!pin || !s.adminPinHash || !(await bcrypt.compare(pin, s.adminPinHash))) return fail(res, 401, "Password errata.");
  const customerId = req.session.customerId; // la tessera aperta sullo stesso telefono resta attiva
  req.session.regenerate((err) => {
    if (err) return fail(res, 500, "Errore di sessione.");
    if (customerId) req.session.customerId = customerId;
    req.session.adminUntil = Date.now() + ADMIN_SESSION_MS;
    req.session.save(() => res.json({ ok: true }));
  });
});

api.post("/admin/logout", (req, res) => {
  delete req.session.adminUntil;
  req.session.save(() => res.json({ ok: true }));
});

api.get("/admin/session", (req, res) => {
  res.json({ admin: !!req.session.adminUntil && req.session.adminUntil > Date.now() });
});

const admin = Router();
admin.use(requireAdmin);
api.use("/admin", admin);

admin.get("/customers", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const digits = q.replace(/\D/g, "");
  const like = `%${q}%`;
  const where = q
    ? or(
        ilike(customers.firstName, like), ilike(customers.lastName, like), ilike(customers.dogName, like),
        sql`(${customers.firstName} || ' ' || ${customers.lastName}) ilike ${like}`,
        ...(digits.length >= 3 ? [ilike(customers.phone, `%${digits}%`)] : []),
      )
    : undefined;
  const rows = await db.select().from(customers).where(where)
    .orderBy(desc(sql`coalesce(${customers.lastVisitAt}, ${customers.createdAt})`)).limit(300);
  const ids = rows.map((r) => r.id);
  const subs = ids.length
    ? await db.select({ customerId: pushSubscriptions.customerId }).from(pushSubscriptions)
        .where(inArray(pushSubscriptions.customerId, ids))
    : [];
  const pushSet = new Set(subs.map((s) => s.customerId));
  res.json(rows.map((c) => ({ ...publicCustomer(c), hasPush: pushSet.has(c.id) })));
});

admin.post("/customers", async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  const phone = parsed.success ? normalizePhone(parsed.data.phone) : null;
  if (!parsed.success || !phone || !parsed.data.firstName) return fail(res, 400, "Inserisci almeno nome e un numero di telefono valido.");
  const [dup] = await db.select().from(customers).where(eq(customers.phone, phone));
  if (dup) return fail(res, 409, `Numero già registrato (${dup.firstName} ${dup.lastName}).`);
  const [c] = await db.insert(customers).values({
    firstName: capitalize(parsed.data.firstName), lastName: capitalize(parsed.data.lastName),
    ...dogFields(parsed.data.dogs, parsed.data.dogName), phone, qrToken: newQrToken(),
  }).returning();
  res.json(publicCustomer(c));
});

admin.get("/customers/by-qr/:token", async (req, res) => {
  const [c] = await db.select().from(customers).where(eq(customers.qrToken, String(req.params.token)));
  if (!c) return fail(res, 404, "QR non riconosciuto.");
  res.json({ id: c.id });
});

admin.get("/customers/:id", async (req, res) => {
  const id = idParam(req);
  const [c] = await db.select().from(customers).where(eq(customers.id, id));
  if (!c) return fail(res, 404, "Cliente non trovato.");
  const [tx, notes, subs] = await Promise.all([
    db.select().from(transactions).where(eq(transactions.customerId, id)).orderBy(desc(transactions.createdAt)).limit(30),
    db.select().from(notifications).where(eq(notifications.customerId, id)).orderBy(desc(notifications.createdAt)).limit(20),
    db.select({ id: pushSubscriptions.id }).from(pushSubscriptions).where(eq(pushSubscriptions.customerId, id)),
  ]);
  res.json({ customer: publicCustomer(c), transactions: tx, notifications: notes, pushDevices: subs.length });
});

admin.patch("/customers/:id", async (req, res) => {
  const parsed = customerUpdateSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Dati non validi.");
  const d = parsed.data;
  const patch: Partial<Customer> = {};
  if (d.firstName !== undefined) patch.firstName = capitalize(d.firstName);
  if (d.lastName !== undefined) patch.lastName = capitalize(d.lastName);
  if (d.dogs !== undefined || d.dogName !== undefined) Object.assign(patch, dogFields(d.dogs, d.dogName));
  if (d.phone !== undefined) {
    const p = normalizePhone(d.phone);
    if (!p) return fail(res, 400, "Numero di telefono non valido.");
    patch.phone = p;
  }
  if (d.lastVisitAt !== undefined) patch.lastVisitAt = d.lastVisitAt ? new Date(d.lastVisitAt) : null;
  if (d.reminderOffsets !== undefined) patch.reminderOffsets = [...new Set(d.reminderOffsets)].sort((a, b) => b - a);
  try {
    let [c] = Object.keys(patch).length
      ? await db.update(customers).set(patch).where(eq(customers.id, idParam(req))).returning()
      : await db.select().from(customers).where(eq(customers.id, idParam(req)));
    if (!c) return fail(res, 404, "Cliente non trovato.");
    if (d.nextAppointmentAt !== undefined) {
      // l'appuntamento vive in agenda: la scheda cliente viene riallineata da lì
      await setSingleAppointment(c.id, d.nextAppointmentAt ? new Date(d.nextAppointmentAt) : null);
      [c] = await db.select().from(customers).where(eq(customers.id, c.id));
    }
    res.json(publicCustomer(c));
  } catch (e: any) {
    if (e?.code === "23505") return fail(res, 409, "Questo numero è già usato da un altro cliente.");
    throw e;
  }
});

admin.delete("/customers/:id", async (req, res) => {
  await db.delete(customers).where(eq(customers.id, idParam(req)));
  res.json({ ok: true });
});

admin.post("/customers/:id/points", async (req, res) => {
  const action = String(req.body?.action) as "add" | "remove" | "redeem";
  if (!["add", "remove", "redeem"].includes(action)) return fail(res, 400, "Azione non valida.");
  const id = idParam(req);
  const s = await getSettings();
  const result = await db.transaction(async (tx) => {
    const [c] = await tx.select().from(customers).where(eq(customers.id, id)).for("update");
    if (!c) return { error: "Cliente non trovato.", status: 404 };
    let delta = 0;
    const patch: Partial<Customer> = {};
    if (action === "add") { delta = 1; patch.lastVisitAt = new Date(); }
    if (action === "remove") {
      if (c.points <= 0) return { error: "Il cliente non ha punti da togliere.", status: 400 };
      delta = -1;
    }
    if (action === "redeem") {
      if (c.points < s.stampsRequired) return { error: `Servono ${s.stampsRequired} timbri per il premio (ne ha ${c.points}).`, status: 400 };
      delta = -s.stampsRequired;
      patch.rewardsRedeemed = c.rewardsRedeemed + 1;
    }
    const points = c.points + delta;
    const [u] = await tx.update(customers).set({ ...patch, points }).where(eq(customers.id, id)).returning();
    await tx.insert(transactions).values({
      customerId: id, type: action, delta, pointsAfter: points,
      note: action === "redeem" ? `Premio riscattato: ${s.rewardDescription}` : "",
    });
    return { customer: u };
  });
  if ("error" in result) return fail(res, result.status!, result.error!);
  const c = result.customer!;
  // avviso in-app automatico quando la tessera si completa
  if (action === "add" && c.points === s.stampsRequired) {
    await sendToCustomers([{
      customerId: c.id, title: "Tessera completata! 🎉",
      body: `Complimenti ${c.firstName}! Hai raccolto tutti i timbri: il tuo ${s.rewardDescription} ti aspetta.`,
    }], "system");
  }
  res.json(publicCustomer(c));
});

admin.use("/appointments", agenda);

admin.get("/settings", async (_req, res) => {
  const s = await getSettings();
  res.json({ ...toPublic(s), rules: s.rules, templates: s.templates ?? [], services: s.services ?? [], cronConfigured: !!process.env.CRON_SECRET });
});

admin.put("/settings", async (req, res) => {
  const parsed = settingsUpdateSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Controlla i campi: " + parsed.error.issues.map((i) => i.path.join(".")).join(", "));
  const s = await updateSettings(parsed.data);
  res.json({ ...toPublic(s), rules: s.rules, templates: s.templates ?? [], services: s.services ?? [] });
});

admin.post("/pin", async (req, res) => {
  const { currentPin, newPin } = req.body ?? {};
  const s = await getSettings();
  if (!(await bcrypt.compare(String(currentPin ?? ""), s.adminPinHash))) return fail(res, 401, "Password attuale errata.");
  if (String(newPin ?? "").length < 6 || String(newPin).length > 64) return fail(res, 400, "La nuova password deve avere almeno 6 caratteri.");
  await updateSettings({ adminPinHash: await bcrypt.hash(String(newPin), 10) });
  res.json({ ok: true });
});

admin.post("/notify", async (req, res) => {
  const parsed = notifySchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, "Inserisci titolo e testo del messaggio.");
  const { target, customerIds, title, body } = parsed.data;
  const s = await getSettings();
  const list = target === "all"
    ? await db.select().from(customers)
    : customerIds.length ? await db.select().from(customers).where(inArray(customers.id, customerIds)) : [];
  if (list.length === 0) return fail(res, 400, "Nessun destinatario selezionato.");
  const items = list.map((c) => {
    const ctx = {
      firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, points: c.points,
      stampsRequired: s.stampsRequired, reward: s.rewardDescription, businessName: s.businessName,
      nextAppointmentAt: c.nextAppointmentAt, service: c.nextService,
    };
    return { customerId: c.id, title: renderTemplate(title, ctx), body: renderTemplate(body, ctx) };
  });
  res.json(await sendToCustomers(items, "manual"));
});

const ruleId = (req: Request): RuleId | null => {
  const id = String(req.params.rule) as RuleId;
  return RULE_IDS.includes(id) ? id : null;
};

admin.get("/rules/:rule/matches", async (req, res) => {
  const id = ruleId(req);
  if (!id) return fail(res, 404, "Regola inesistente.");
  const matches = await findMatches(id);
  res.json(matches.map((m) => ({
    customer: publicCustomer(m.customer), eventKey: m.eventKey, alreadySent: m.alreadySent,
    hasPush: m.hasPush, title: m.title, message: m.message,
  })));
});

admin.post("/rules/:rule/send", async (req, res) => {
  const id = ruleId(req);
  if (!id) return fail(res, 404, "Regola inesistente.");
  const ids = z.array(z.number().int()).min(1).safeParse(req.body?.customerIds);
  if (!ids.success) return fail(res, 400, "Seleziona almeno un cliente.");
  res.json(await sendRule(id, ids.data));
});

admin.post("/rules/run", async (_req, res) => {
  res.json({ sent: await runAutoRules() });
});

admin.get("/announcements", async (_req, res) => {
  const rows = await db.select().from(announcements).orderBy(announcements.sortOrder, desc(announcements.createdAt));
  res.json(rows.map(announcementDTO));
});

const toRow = (d: ReturnType<typeof announcementSchema.parse>) => ({
  title: d.title, body: d.body, tone: d.tone, showWhatsapp: d.showWhatsapp ? 1 : 0, active: d.active ? 1 : 0,
  startsOn: d.startsOn ?? null, endsOn: d.endsOn ?? null, sortOrder: d.sortOrder,
});

admin.post("/announcements", async (req, res) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? "Dati non validi.");
  if (parsed.data.startsOn && parsed.data.endsOn && parsed.data.endsOn < parsed.data.startsOn) return fail(res, 400, "La data di fine è prima di quella di inizio.");
  const [a] = await db.insert(announcements).values(toRow(parsed.data)).returning();
  res.json(announcementDTO(a));
});

admin.put("/announcements/:id", async (req, res) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) return fail(res, 400, parsed.error.issues[0]?.message ?? "Dati non validi.");
  if (parsed.data.startsOn && parsed.data.endsOn && parsed.data.endsOn < parsed.data.startsOn) return fail(res, 400, "La data di fine è prima di quella di inizio.");
  const [a] = await db.update(announcements).set(toRow(parsed.data)).where(eq(announcements.id, idParam(req))).returning();
  if (!a) return fail(res, 404, "Avviso non trovato.");
  res.json(announcementDTO(a));
});

admin.delete("/announcements/:id", async (req, res) => {
  await db.delete(announcements).where(eq(announcements.id, idParam(req)));
  res.json({ ok: true });
});

admin.get("/stats", async (_req, res) => {
  const [row] = await db.select({
    customers: sql<number>`count(*)::int`,
    rewardsReady: sql<number>`count(*) filter (where ${customers.points} >= (select stamps_required from settings where id = 1))::int`,
  }).from(customers);
  const [p] = await db.select({ n: sql<number>`count(distinct ${pushSubscriptions.customerId})::int` }).from(pushSubscriptions);
  res.json({ ...row, withPush: p.n });
});
