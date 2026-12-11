import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import path from "node:path";
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL mancante: attiva il database PostgreSQL (su Replit: tool Database) e riavvia.");
}

const needsSsl = /sslmode=require/.test(process.env.DATABASE_URL) || process.env.PGSSLMODE === "require";

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
});

export const db = drizzle(pool, { schema });

/** Applica le migrazioni presenti in /migrations (idempotente). */
export async function runMigrations() {
  await migrate(db, { migrationsFolder: path.resolve(process.cwd(), "migrations") });
}
