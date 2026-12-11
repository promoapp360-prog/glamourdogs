import { pool } from "../server/db";
import { runMigrations } from "../server/db";
import { ensureSettings } from "../server/settings";
import { seedDemo } from "../server/seed";

await runMigrations();
await ensureSettings(); // crea impostazioni e PIN admin da ADMIN_PIN
const created = await seedDemo();
console.log(created ? "✅ Dati iniziali pronti." : "ℹ️  Ci sono già clienti: dati demo non ricreati. Impostazioni verificate.");
await pool.end();
