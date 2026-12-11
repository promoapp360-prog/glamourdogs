import crypto from "node:crypto";
import { sql } from "drizzle-orm";
import { db } from "./db";
import { announcements, customers, transactions } from "@shared/schema";
import { dateToRomeWall, romeWallTimeToDate } from "@shared/hours";

const DAY = 86_400_000;

/**
 * Clienti DIMOSTRATIVI (numeri fittizi 333 000 00xx) per provare subito filtri e notifiche.
 * Si eliminano dall'area admin quando non servono più.
 */
export async function seedDemo({ force = false } = {}) {
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(customers);
  if (n > 0 && !force) return false;
  const now = Date.now();
  const tomorrow = dateToRomeWall(new Date(now + DAY)).date;
  const token = () => crypto.randomBytes(16).toString("hex");
  const demo = [
    { firstName: "Giulia", lastName: "Demo", dogName: "Birba", phone: "+393330000001", points: 8,
      lastVisitAt: new Date(now - 12 * DAY), nextAppointmentAt: null },
    { firstName: "Marco", lastName: "Demo", dogName: "Rocky", phone: "+393330000002", points: 3,
      lastVisitAt: new Date(now - 35 * DAY), nextAppointmentAt: null },
    { firstName: "Sara", lastName: "Demo", dogName: "Luna", phone: "+393330000003", points: 5,
      lastVisitAt: new Date(now - 20 * DAY), nextAppointmentAt: romeWallTimeToDate(tomorrow, "10:30") },
    { firstName: "Luca", lastName: "Demo", dogName: "Fido", phone: "+393330000004", points: 6,
      lastVisitAt: new Date(now - 25 * DAY), nextAppointmentAt: new Date(Math.ceil((now + 2 * 3_600_000) / 900_000) * 900_000) },
    { firstName: "Elena", lastName: "Demo", dogName: "Nuvola", phone: "+393330000005", points: 10,
      lastVisitAt: new Date(now - 3 * DAY), nextAppointmentAt: null },
  ];
  for (const d of demo) {
    const [c] = await db.insert(customers).values({ ...d, qrToken: token(), createdAt: new Date(now - 120 * DAY) })
      .onConflictDoNothing().returning();
    if (!c) continue;
    for (let i = 1; i <= d.points; i++) {
      await db.insert(transactions).values({
        customerId: c.id, type: "add", delta: 1, pointsAfter: i,
        createdAt: new Date(d.lastVisitAt.getTime() - (d.points - i) * 21 * DAY),
      });
    }
  }
  await db.insert(announcements).values({
    title: "Domani lavaggio gratis per il tuo compleanno 🎂",
    body: "Ciao {nome}, questo è un avviso di ESEMPIO della bacheca: la titolare può modificarlo o eliminarlo da /admin → Bacheca.",
    tone: "oro", showWhatsapp: 1, active: 1,
  });
  console.log("🐶 Creati 5 clienti dimostrativi (cognome \"Demo\").");
  return true;
}
