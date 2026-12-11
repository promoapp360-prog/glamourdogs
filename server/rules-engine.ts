import { and, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { customers, pushSubscriptions, ruleDispatches, type Customer, type Settings } from "@shared/schema";
import { RULE_IDS, renderTemplate, type RuleId } from "@shared/rules";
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
      firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, points: c.points,
      stampsRequired: s.stampsRequired, reward: s.rewardDescription, businessName: s.businessName,
      nextAppointmentAt: c.nextAppointmentAt,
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

let timer: NodeJS.Timeout | null = null;
export function startScheduler(intervalMinutes = 10) {
  if (timer) return;
  const tick = () => runAutoRules()
    .then((r) => { if (Object.values(r).some((n) => n > 0)) console.log("⏰ Regole automatiche:", r); })
    .catch((e) => console.error("Errore scheduler:", e));
  setTimeout(tick, 15_000);
  timer = setInterval(tick, intervalMinutes * 60_000);
}
