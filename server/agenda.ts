import { Router } from "express";
import { and, asc, eq, gt, gte, lt, ne, sql } from "drizzle-orm";
import { db } from "./db";
import { appointments, customers, pushSubscriptions, type Appointment } from "@shared/schema";
import { appointmentCreateSchema, appointmentUpdateSchema } from "@shared/api";
import { DEFAULT_SERVICES, addDays, type AppointmentDTO } from "@shared/agenda";
import { romeWallTimeToDate } from "@shared/hours";
import { getSettings } from "./settings";

export const agenda = Router();
const fail = (res: any, status: number, error: string, extra: object = {}) => res.status(status).json({ error, ...extra });

/**
 * Allinea la scheda cliente al suo prossimo appuntamento in agenda:
 * promemoria, regole automatiche e tessera leggono customers.nextAppointmentAt.
 */
export async function syncNextAppointment(customerId: number) {
  const [next] = await db.select().from(appointments)
    .where(and(eq(appointments.customerId, customerId), eq(appointments.status, "booked"), gt(appointments.startsAt, new Date())))
    .orderBy(asc(appointments.startsAt)).limit(1);
  await db.update(customers)
    .set({ nextAppointmentAt: next?.startsAt ?? null, nextService: next?.serviceName ?? "", nextDog: next?.dogName ?? "" })
    .where(eq(customers.id, customerId));
}

/** Appuntamento impostato dalla scheda cliente (campo unico): lo riporta in agenda. */
export async function setSingleAppointment(customerId: number, when: Date | null) {
  const future = await db.select().from(appointments)
    .where(and(eq(appointments.customerId, customerId), eq(appointments.status, "booked"), gt(appointments.startsAt, new Date())))
    .orderBy(asc(appointments.startsAt));
  if (!when) {
    if (future[0]) await db.update(appointments).set({ status: "cancelled" }).where(eq(appointments.id, future[0].id));
  } else if (future[0]) {
    await db.update(appointments).set({ startsAt: when }).where(eq(appointments.id, future[0].id));
  } else {
    await db.insert(appointments).values({ customerId, startsAt: when });
  }
  await syncNextAppointment(customerId);
}

/** Primo avvio con l'agenda: porta in agenda gli appuntamenti già salvati sulle schede cliente. */
export async function backfillAppointments() {
  const rows = await db.select().from(customers).where(gt(customers.nextAppointmentAt, new Date()));
  for (const c of rows) {
    const [has] = await db.select({ id: appointments.id }).from(appointments)
      .where(and(eq(appointments.customerId, c.id), eq(appointments.status, "booked"), gt(appointments.startsAt, new Date()))).limit(1);
    if (!has) await db.insert(appointments).values({ customerId: c.id, startsAt: c.nextAppointmentAt! });
  }
  // clienti registrati prima dell'elenco cani: il nome già scritto diventa il primo cane
  await db.execute(sql`UPDATE customers SET dogs = jsonb_build_array(dog_name) WHERE dog_name <> '' AND dogs = '[]'::jsonb`);
}

async function toDTO(rows: Appointment[]): Promise<AppointmentDTO[]> {
  if (rows.length === 0) return [];
  const ids = [...new Set(rows.map((r) => r.customerId))];
  const cs = await db.select().from(customers).where(sql`${customers.id} in ${ids}`);
  const byId = new Map(cs.map((c) => [c.id, c]));
  const subs = await db.select({ customerId: pushSubscriptions.customerId }).from(pushSubscriptions).where(sql`${pushSubscriptions.customerId} in ${ids}`);
  const push = new Set(subs.map((x) => x.customerId));
  return rows.map((a) => {
    const c = byId.get(a.customerId)!;
    return {
      id: a.id, customerId: a.customerId, serviceId: a.serviceId, serviceName: a.serviceName, minutes: a.minutes,
      startsAt: a.startsAt.toISOString(), notes: a.notes, status: a.status as AppointmentDTO["status"],
      dogName: a.dogName || c.dogName,
      remindedAt: a.remindedAt?.toISOString() ?? null,
      autoReminder: push.has(c.id) && c.reminderOffsets.length > 0,
      customer: { id: c.id, firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, dogs: c.dogs, phone: c.phone },
    };
  });
}

/** Appuntamenti prenotati che si sovrappongono all'intervallo dato */
async function overlaps(start: Date, minutes: number, exceptId?: number) {
  const end = new Date(start.getTime() + minutes * 60_000);
  const rows = await db.select().from(appointments).where(and(
    eq(appointments.status, "booked"),
    lt(appointments.startsAt, end),
    sql`${appointments.startsAt} + (${appointments.minutes} * interval '1 minute') > ${start.toISOString()}::timestamptz`,
    ...(exceptId ? [ne(appointments.id, exceptId)] : []),
  ));
  return toDTO(rows);
}

async function service(id: string) {
  const s = await getSettings();
  return (s.services ?? DEFAULT_SERVICES).find((x) => x.id === id) ?? null;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Elenco per intervallo di giorni (ora italiana): ?from=YYYY-MM-DD&to=YYYY-MM-DD, oppure ?customerId= */
agenda.get("/", async (req, res) => {
  const customerId = Number(req.query.customerId);
  if (customerId) {
    const rows = await db.select().from(appointments)
      .where(and(eq(appointments.customerId, customerId), gte(appointments.startsAt, new Date(Date.now() - 3 * 3_600_000)), ne(appointments.status, "cancelled")))
      .orderBy(asc(appointments.startsAt)).limit(20);
    return res.json(await toDTO(rows));
  }
  const from = String(req.query.from ?? ""), to = String(req.query.to ?? from);
  if (!DATE.test(from) || !DATE.test(to)) return fail(res, 400, "Date non valide.");
  const rows = await db.select().from(appointments)
    .where(and(gte(appointments.startsAt, romeWallTimeToDate(from, "00:00")), lt(appointments.startsAt, romeWallTimeToDate(addDays(to, 1), "00:00"))))
    .orderBy(asc(appointments.startsAt)).limit(1000);
  res.json(await toDTO(rows));
});

agenda.post("/", async (req, res) => {
  const p = appointmentCreateSchema.safeParse(req.body);
  if (!p.success) return fail(res, 400, "Scegli cliente, servizio, giorno e ora.");
  const d = p.data;
  const [c] = await db.select().from(customers).where(eq(customers.id, d.customerId));
  if (!c) return fail(res, 404, "Cliente non trovato.");
  const svc = await service(d.serviceId);
  if (!svc) return fail(res, 400, "Servizio non trovato: controlla l'elenco in Impostazioni.");
  const start = new Date(d.startsAt);
  if (!d.force) {
    const busy = await overlaps(start, svc.minutes);
    if (busy.length) return fail(res, 409, "In questo orario c'è già un appuntamento.", { conflicts: busy });
  }
  const [a] = await db.insert(appointments).values({
    customerId: c.id, serviceId: svc.id, serviceName: svc.name, minutes: svc.minutes, startsAt: start, notes: d.notes, dogName: d.dogName ?? "",
  }).returning();
  if (d.reminderOffsets) {
    await db.update(customers).set({ reminderOffsets: [...new Set(d.reminderOffsets)].sort((x, y) => y - x) }).where(eq(customers.id, c.id));
  }
  await syncNextAppointment(c.id);
  res.json((await toDTO([a]))[0]);
});

agenda.patch("/:id", async (req, res) => {
  const p = appointmentUpdateSchema.safeParse(req.body);
  if (!p.success) return fail(res, 400, "Dati non validi.");
  const d = p.data;
  const id = Number.parseInt(String(req.params.id), 10);
  const [cur] = await db.select().from(appointments).where(eq(appointments.id, id));
  if (!cur) return fail(res, 404, "Appuntamento non trovato.");
  const patch: Partial<Appointment> = {};
  if (d.serviceId !== undefined) {
    const svc = await service(d.serviceId);
    if (!svc) return fail(res, 400, "Servizio non trovato.");
    Object.assign(patch, { serviceId: svc.id, serviceName: svc.name, minutes: svc.minutes });
  }
  if (d.startsAt !== undefined) patch.startsAt = new Date(d.startsAt);
  if (d.notes !== undefined) patch.notes = d.notes;
  if (d.dogName !== undefined) patch.dogName = d.dogName;
  if (d.reminded !== undefined) patch.remindedAt = d.reminded ? new Date() : null;
  if (d.startsAt !== undefined && d.reminded === undefined) patch.remindedAt = null; // spostato: va ricordato di nuovo
  if (d.status !== undefined) patch.status = d.status;
  if ((patch.startsAt || patch.minutes) && !d.force && (patch.status ?? cur.status) === "booked") {
    const busy = await overlaps(patch.startsAt ?? cur.startsAt, patch.minutes ?? cur.minutes, id);
    if (busy.length) return fail(res, 409, "In questo orario c'è già un appuntamento.", { conflicts: busy });
  }
  const [a] = await db.update(appointments).set(patch).where(eq(appointments.id, id)).returning();
  // "Fatto": aggiorna l'ultima visita (il timbro si aggiunge con l'azione punti, che gestisce anche il premio)
  if (d.status === "done" && cur.status !== "done") {
    await db.update(customers).set({ lastVisitAt: new Date() }).where(eq(customers.id, cur.customerId));
  }
  await syncNextAppointment(cur.customerId);
  res.json((await toDTO([a]))[0]);
});

agenda.delete("/:id", async (req, res) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const [a] = await db.delete(appointments).where(eq(appointments.id, id)).returning();
  if (a) await syncNextAppointment(a.customerId);
  res.json({ ok: true });
});
