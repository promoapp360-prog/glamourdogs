import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { settings, type Settings } from "@shared/schema";
import type { PublicSettings } from "@shared/api";
import { DEFAULT_SETTINGS } from "./defaults";
import { DEFAULT_RULES, RULE_IDS, type RulesConfig } from "@shared/rules";

let cache: Settings | null = null;

/** Password iniziale dell'area /admin se non è impostato ADMIN_PASSWORD nei Secrets. */
export const DEFAULT_ADMIN_PASSWORD = "Promoapp";

export async function ensureSettings(): Promise<Settings> {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1));
  if (row) {
    // aggiunge eventuali regole nuove mantenendo quelle salvate
    const rules = { ...DEFAULT_RULES, ...row.rules } as RulesConfig;
    let current = row;
    if (RULE_IDS.some((id) => !row.rules?.[id])) {
      [current] = await db.update(settings).set({ rules }).where(eq(settings.id, 1)).returning();
    }
    if (!current.adminPinHash) current = await initPin(current);
    cache = current;
    return current;
  }
  const [created] = await db.insert(settings).values(DEFAULT_SETTINGS).onConflictDoNothing().returning();
  cache = await initPin(created ?? (await db.select().from(settings).where(eq(settings.id, 1)))[0]);
  return cache;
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
    whatsappTemplate: s.whatsappTemplate, logoDataUrl: s.logoDataUrl,
  };
}
