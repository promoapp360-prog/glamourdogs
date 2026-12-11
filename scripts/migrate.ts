import { pool, runMigrations } from "../server/db";

await runMigrations();
console.log("✅ Database aggiornato.");
await pool.end();
