import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { appKv, settings, type Settings } from "@shared/schema";
import type { PublicSettings } from "@shared/api";
import { DEFAULT_SETTINGS } from "./defaults";
import { DEFAULT_RULES, DEFAULT_TEMPLATES, OLD_CONFIRM_TEXT, RULE_IDS, type RulesConfig } from "@shared/rules";
import { DEFAULT_SERVICES } from "@shared/agenda";

let cache: Settings | null = null;

/** Password iniziale dell'area /admin se non è impostato ADMIN_PASSWORD nei Secrets. */
export const DEFAULT_ADMIN_PASSWORD = "Promoapp";

/** Dominio pubblico dell'app: è l'indirizzo stampato nei QR code (mai quello di Replit). */
export const PUBLIC_URL = (process.env.PUBLIC_URL || "https://glamourdogs.promoapp.it").replace(/\/+$/, "");

export async function ensureSettings(): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (row) {
    // aggiunge eventuali regole nuove mantenendo quelle salvate
    const rules = { ...DEFAULT_RULES, ...row.rules } as RulesConfig;
    let current = row;
    if (RULE_IDS.some((id) => !row.rules?.[id])) {
      [current] = await db.update(settings).set({ rules }).where(eq(settings.id, 1)).returning();
    }
    if (!current.templates) {
      [current] = await db.update(settings).set({ templates: DEFAULT_TEMPLATES }).where(eq(settings.id, 1)).returning();
    }
    if (!current.services) {
      // primo avvio con l'agenda: elenco servizi iniziale e conferma con il nome del servizio (se mai modificata)
      const templates = (current.templates ?? []).map((t) =>
        t.id === "conferma" && t.text === OLD_CONFIRM_TEXT ? { ...t, text: DEFAULT_TEMPLATES.find((d) => d.id === "conferma")!.text } : t);
      [current] = await db.update(settings).set({ services: DEFAULT_SERVICES, templates }).where(eq(settings.id, 1)).returning();
    }
    if (!current.adminPinHash) current = await initPin(current);
    current = await syncPasswordSecret(current);
    cache = current;
    return current;
  }
  const [created] = await db.insert(settings).values(DEFAULT_SETTINGS).onConflictDoNothing().returning();
  cache = await syncPasswordSecret(await initPin(created ?? (await db.select().from(settings).where(eq(settings.id, 1)))[0]));
  return cache;
}

/**
 * Se nei Secrets c'è ADMIN_PASSWORD, la applica ogni volta che il suo valore cambia
 * (ne salviamo solo l'impronta sha256, mai il testo). Una password cambiata dal pannello
 * resta valida finché il Secret non viene modificato.
 */
async function syncPasswordSecret(row: Settings): Promise<Settings> {
  const secret = process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN;
  if (!secret) return row;
  const fingerprint = crypto.createHash("sha256").update(secret).digest("hex");
  const [saved] = await db.select().from(appKv).where(eq(appKv.key, "admin_password_secret"));
  if (saved?.value === fingerprint) return row;
  const [u] = await db.update(settings).set({ adminPinHash: await bcrypt.hash(secret, 10) }).where(eq(settings.id, 1)).returning();
  await db.insert(appKv).values({ key: "admin_password_secret", value: fingerprint })
    .onConflictDoUpdate({ target: appKv.key, set: { value: fingerprint } });
  console.log("🔐 Password admin aggiornata dal Secret ADMIN_PASSWORD.");
  return u;
}

async function initPin(row: Settings): Promise<Settings> {
  const pin = process.env.ADMIN_PASSWORD || process.env.ADMIN_PIN || DEFAULT_ADMIN_PASSWORD;
  if (pin === DEFAULT_ADMIN_PASSWORD) {
    console.log("🔐 Password admin iniziale impostata (quella di default). Puoi cambiarla da /admin > Impostazioni.");
  }
  const [u] = await db.update(settings).set({ adminPinHash: await bcrypt.hash(pin, 10) }).where(eq(settings.id, 1)).returning();
  return u;
}

export async function getSettings(): Promise<Settings> {
  return cache ?? ensureSettings();
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const [u] = await db.update(settings).set({ ...patch, updatedAt: new Date() }).where(eq(settings.id, 1)).returning();
  cache = u;
  return u;
}

export function toPublic(s: Settings): PublicSettings {
  return {
    businessName: s.businessName, legalName: s.legalName, vatNumber: s.vatNumber, address: s.address,
    mapsUrl: s.mapsUrl, whatsapp: s.whatsapp, instagram: s.instagram, facebook: s.facebook, tiktok: s.tiktok,
    hours: s.hours, stampsRequired: s.stampsRequired, rewardDescription: s.rewardDescription,
    whatsappTemplate: s.whatsappTemplate, logoDataUrl: s.logoDataUrl, publicUrl: PUBLIC_URL,
  };
}
