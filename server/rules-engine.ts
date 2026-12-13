import { and, eq, gt, inArray, isNotNull } from "drizzle-orm";
import { db } from "./db";
import { customers, pushSubscriptions, ruleDispatches, type Customer, type Settings } from "@shared/schema";
import { DEFAULT_TEMPLATES, RULE_IDS, renderTemplate, type RuleId } from "@shared/rules";
import { romeParts } from "@shared/hours";
import { getSettings } from "./settings";
import { sendToCustomers, type SendResult } from "./push";

export interface RuleMatch {
  customer: Customer;
  eventKey: string;
  alreadySent: boolean;
  hasPush: boolean;
  message: string;
  title: string;
}

const DAY = 86_400_000;

/** Chiave evento: un solo invio per cliente e per evento (es. per appuntamento). */
function matchRule(rule: RuleId, c: Customer, s: Settings, now: Date): string | null {
  const param = s.rules[rule].param;
  switch (rule) {
    case "inactive": {
      if (c.nextAppointmentAt && c.nextAppointmentAt > now) return null; // ha già prenotato
      const ref = c.lastVisitAt ?? c.createdAt;
      if (now.getTime() - ref.getTime() < param * DAY) return null;
      return `visit:${ref.toISOString()}`;
    }
    case "nearReward": {
      const missing = s.stampsRequired - c.points;
      if (missing < 1 || missing > param) return null;
      return `cycle:${c.rewardsRedeemed}`;
    }
    case "dayBefore": {
      if (!c.nextAppointmentAt || c.nextAppointmentAt <= now) return null;
      const tomorrow = romeParts(new Date(now.getTime() + DAY)).dateKey;
      if (romeParts(c.nextAppointmentAt).dateKey !== tomorrow) return null;
      return `appt:${c.nextAppointmentAt.toISOString()}`;
    }
    case "hoursBefore": {
      if (!c.nextAppointmentAt) return null;
      const diff = c.nextAppointmentAt.getTime() - now.getTime();
      if (diff <= 0 || diff > param * 3_600_000) return null;
      return `appt:${c.nextAppointmentAt.toISOString()}`;
    }
  }
}

export async function findMatches(rule: RuleId, now = new Date()): Promise<RuleMatch[]> {
  const s = await getSettings();
  const all = await db.select().from(customers);
  const candidates = all
    .map((c) => ({ c, key: matchRule(rule, c, s, now) }))
    .filter((x): x is { c: Customer; key: string } => x.key !== null);
  if (candidates.length === 0) return [];
  const ids = candidates.map((x) => x.c.id);
  const sent = await db.select().from(ruleDispatches)
    .where(and(eq(ruleDispatches.rule, rule), inArray(ruleDispatches.customerId, ids)));
  const sentSet = new Set(sent.map((d) => `${d.customerId}|${d.eventKey}`));
  const subs = await db.select({ customerId: pushSubscriptions.customerId }).from(pushSubscriptions)
    .where(inArray(pushSubscriptions.customerId, ids));
  const pushSet = new Set(subs.map((x) => x.customerId));
  const cfg = s.rules[rule];
  return candidates.map(({ c, key }) => {
    const ctx = {
      firstName: c.firstName, lastName: c.lastName, points: c.points,
      dogName: (rule === "dayBefore" || rule === "hoursBefore") && c.nextDog ? c.nextDog : c.dogName,
      stampsRequired: s.stampsRequired, reward: s.rewardDescription, businessName: s.businessName,
      nextAppointmentAt: c.nextAppointmentAt, service: c.nextService,
    };
    return {
      customer: c, eventKey: key,
      alreadySent: sentSet.has(`${c.id}|${key}`),
      hasPush: pushSet.has(c.id),
      title: renderTemplate(cfg.title, ctx),
      message: renderTemplate(cfg.text, ctx),
    };
  }).sort((a, b) => Number(a.alreadySent) - Number(b.alreadySent));
}

/** Invia la regola ai clienti indicati (o a tutti quelli non ancora avvisati). */
export async function sendRule(rule: RuleId, customerIds?: number[]): Promise<SendResult & { skipped: number }> {
  const matches = await findMatches(rule);
  const targets = matches.filter((m) => (customerIds ? customerIds.includes(m.customer.id) : !m.alreadySent));
  const items: { customerId: number; title: string; body: string }[] = [];
  for (const m of targets) {
    // "prenota" l'evento: se un altro processo l'ha già inviato, salta (no doppioni)
    const claimed = await db.insert(ruleDispatches)
      .values({ rule, customerId: m.customer.id, eventKey: m.eventKey })
      .onConflictDoNothing().returning();
    if (claimed.length === 0 && !customerIds) continue;
    items.push({ customerId: m.customer.id, title: m.title, body: m.message });
  }
  const res = await sendToCustomers(items, `rule:${rule}`);
  return { ...res, skipped: targets.length - items.length };
}

/** Esegue tutte le regole impostate in modalità automatica. */
export async function runAutoRules() {
  const s = await getSettings();
  const report: Record<string, number> = {};
  for (const id of RULE_IDS) {
    if (!s.rules[id].auto) continue;
    const r = await sendRule(id);
    report[id] = r.inApp;
  }
  return report;
}

/**
 * Promemoria programmati sul singolo appuntamento (30 min / 1 ora / 2 ore prima…).
 * Un solo invio per appuntamento e anticipo; se più anticipi scadono insieme ne parte uno solo.
 */
export async function runScheduledReminders(now = new Date()): Promise<number> {
  const s = await getSettings();
  const tpl = s.templates?.find((t) => t.id === "promemoria") ?? DEFAULT_TEMPLATES.find((t) => t.id === "promemoria")!;
  const list = await db.select().from(customers)
    .where(and(isNotNull(customers.nextAppointmentAt), gt(customers.nextAppointmentAt, now)));
  const items: { customerId: number; title: string; body: string }[] = [];
  for (const c of list) {
    const appt = c.nextAppointmentAt!;
    const due = (c.reminderOffsets ?? []).filter((m) => appt.getTime() - now.getTime() <= m * 60_000);
    if (due.length === 0) continue;
    let fresh = false;
    for (const m of due) {
      const claimed = await db.insert(ruleDispatches)
        .values({ rule: "reminder", customerId: c.id, eventKey: `appt:${appt.toISOString()}:${m}` })
        .onConflictDoNothing().returning();
      if (claimed.length) fresh = true;
    }
    if (!fresh) continue;
    const ctx = {
      firstName: c.firstName, lastName: c.lastName, dogName: c.nextDog || c.dogName, points: c.points,
      stampsRequired: s.stampsRequired, reward: s.rewardDescription, businessName: s.businessName,
      nextAppointmentAt: appt, service: c.nextService,
    };
    items.push({ customerId: c.id, title: renderTemplate(tpl.title, ctx), body: renderTemplate(tpl.text, ctx) });
  }
  if (items.length === 0) return 0;
  const r = await sendToCustomers(items, "reminder");
  return r.inApp;
}

let timer: NodeJS.Timeout | null = null;
export function startScheduler(intervalMinutes = 10) {
  if (timer) return;
  const tick = () => runAutoRules()
    .then((r) => { if (Object.values(r).some((n) => n > 0)) console.log("⏰ Regole automatiche:", r); })
    .catch((e) => console.error("Errore scheduler:", e));
  const reminders = () => runScheduledReminders()
    .then((n) => { if (n > 0) console.log(`⏰ Promemoria appuntamento inviati: ${n}`); })
    .catch((e) => console.error("Errore promemoria:", e));
  setTimeout(() => { tick(); reminders(); }, 15_000);
  timer = setInterval(tick, intervalMinutes * 60_000);
  setInterval(reminders, 60_000); // ogni minuto, per rispettare i 30 minuti
}
