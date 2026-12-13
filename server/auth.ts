import type { Request, Response, NextFunction } from "express";
import session from "express-session";
import connectPg from "connect-pg-simple";
import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "./db";
import { appKv } from "@shared/schema";

declare module "express-session" {
  interface SessionData {
    customerId?: number;
    adminUntil?: number;
  }
}

/** SESSION_SECRET dai Secrets; se manca viene generato una volta e salvato nel database. */
export async function getSessionSecret(): Promise<string> {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  await db.insert(appKv).values({ key: "session_secret", value: crypto.randomBytes(32).toString("hex") }).onConflictDoNothing();
  const [row] = await db.select().from(appKv).where(eq(appKv.key, "session_secret"));
  return row.value;
}

let tokenKey: Buffer | null = null;
const TOKEN_DAYS = 400;
const sign = (payload: string) => crypto.createHmac("sha256", tokenKey!).update(payload).digest("base64url").slice(0, 32);

/**
 * Pass personale per l'app installata: va nello start_url del manifest, così su iPhone
 * (dove l'app della schermata Home non vede i cookie di Safari) il cliente entra da solo.
 */
export function appLoginToken(customerId: number): string {
  const payload = `${customerId}.${Math.floor(Date.now() / 1000) + TOKEN_DAYS * 86400}`;
  return `${payload}.${sign(payload)}`;
}

export function verifyAppToken(token: string): number | null {
  if (!tokenKey || !/^\d+\.\d+\.[\w-]{32}$/.test(token)) return null;
  const [id, exp, sig] = token.split(".");
  const expected = sign(`${id}.${exp}`);
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  if (Number(exp) * 1000 < Date.now()) return null;
  return Number(id);
}

export function sessionMiddleware(secret: string) {
  tokenKey = crypto.createHash("sha256").update(`app-login:${secret}`).digest();
  const PgStore = connectPg(session);
  return session({
    store: new PgStore({ pool, tableName: "sessions", createTableIfMissing: true }),
    secret,
    name: "gd.sid",
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 365 * 24 * 3600 * 1000, // la tessera resta aperta sul telefono per un anno
    },
  });
}

export const ADMIN_SESSION_MS = 12 * 3600 * 1000;

export function requireCustomer(req: Request, res: Response, next: NextFunction) {
  if (!req.session.customerId) return res.status(401).json({ error: "Sessione scaduta: accedi di nuovo con il tuo numero." });
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.session.adminUntil || req.session.adminUntil < Date.now()) {
    return res.status(401).json({ error: "Accesso amministratore richiesto." });
  }
  next();
}

/** Limitatore semplice in memoria contro i tentativi ripetuti. */
export function rateLimit(max: number, windowMs: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? "x";
    const now = Date.now();
    const h = hits.get(key);
    if (!h || h.reset < now) hits.set(key, { n: 1, reset: now + windowMs });
    else if (++h.n > max) return res.status(429).json({ error: "Troppi tentativi, riprova tra qualche minuto." });
    if (hits.size > 5000) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
    next();
  };
}
