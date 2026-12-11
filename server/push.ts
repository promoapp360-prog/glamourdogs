import * as webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { appKv, notifications, pushSubscriptions } from "@shared/schema";

let publicKey = "";
let ready = false;

/** Chiavi VAPID: da env, altrimenti dal database, altrimenti generate e salvate. */
export async function initPush() {
  let pub = process.env.VAPID_PUBLIC_KEY;
  let priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) {
    const rows = await db.select().from(appKv).where(inArray(appKv.key, ["vapid_public", "vapid_private"]));
    const kv = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    pub = kv.vapid_public; priv = kv.vapid_private;
    if (!pub || !priv) {
      const keys = webpush.generateVAPIDKeys();
      pub = keys.publicKey; priv = keys.privateKey;
      await db.insert(appKv).values([
        { key: "vapid_public", value: pub },
        { key: "vapid_private", value: priv },
      ]).onConflictDoNothing();
      // in caso di avvio concorrente rilegge le chiavi effettivamente salvate
      const saved = await db.select().from(appKv).where(inArray(appKv.key, ["vapid_public", "vapid_private"]));
      const s = Object.fromEntries(saved.map((r) => [r.key, r.value]));
      pub = s.vapid_public; priv = s.vapid_private;
      console.log("🔑 Chiavi VAPID generate e salvate nel database.");
    }
  }
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:promoapp360@gmail.com", pub!, priv!);
  publicKey = pub!;
  ready = true;
}

export const getVapidPublicKey = () => publicKey;

export interface SendResult { inApp: number; pushDelivered: number; pushFailed: number; customersWithPush: number }

/**
 * Registra l'avviso nella campanella di ogni cliente e invia la Web Push
 * a tutti i dispositivi iscritti. Le iscrizioni scadute vengono rimosse.
 */
export async function sendToCustomers(
  items: { customerId: number; title: string; body: string }[],
  source: string,
): Promise<SendResult> {
  const result: SendResult = { inApp: 0, pushDelivered: 0, pushFailed: 0, customersWithPush: 0 };
  if (items.length === 0) return result;
  const ids = [...new Set(items.map((i) => i.customerId))];
  const subs = await db.select().from(pushSubscriptions).where(inArray(pushSubscriptions.customerId, ids));
  const byCustomer = new Map<number, typeof subs>();
  for (const s of subs) byCustomer.set(s.customerId, [...(byCustomer.get(s.customerId) ?? []), s]);

  for (const item of items) {
    const [n] = await db.insert(notifications).values({ ...item, source }).returning();
    result.inApp++;
    const list = byCustomer.get(item.customerId) ?? [];
    if (list.length) result.customersWithPush++;
    let delivered = 0;
    for (const s of list) {
      if (!ready) break;
      try {
        await webpush.sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: item.title, body: item.body, url: "/?notifiche=1", id: n.id }),
          { TTL: 60 * 60 * 24, urgency: "normal" },
        );
        delivered++;
        result.pushDelivered++;
      } catch (err: any) {
        result.pushFailed++;
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          await db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, s.id));
        } else {
          console.error("Errore invio push:", err?.statusCode, err?.body ?? err?.message);
        }
      }
    }
    if (delivered) await db.update(notifications).set({ pushSent: delivered }).where(eq(notifications.id, n.id));
  }
  return result;
}
