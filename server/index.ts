import express, { type NextFunction, type Request, type Response } from "express";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import { runMigrations } from "./db";
import { getSessionSecret, sessionMiddleware } from "./auth";
import { api } from "./routes";
import { ensureSettings, getSettings } from "./settings";
import { initPush } from "./push";
import { startScheduler } from "./rules-engine";
import { seedDemo } from "./seed";
import { backfillAppointments } from "./agenda";

const isProd = process.env.NODE_ENV === "production";
const PORT = Number(process.env.PORT) || 5000;

async function main() {
  await runMigrations();
  await ensureSettings();
  await initPush();
  if (process.env.SEED_DEMO !== "false") await seedDemo();
  await backfillAppointments();

  const app = express();
  const server = http.createServer(app);
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Permissions-Policy", "camera=(self), geolocation=()");
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.use(sessionMiddleware(await getSessionSecret()));

  // Versione pubblicata: le app già aperte/installate la confrontano con la loro e si aggiornano
  let appVersion = "dev";
  if (isProd) {
    try { appVersion = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), "dist/public/version.json"), "utf8")).version; } catch { /* build vecchia */ }
  }
  app.get("/api/version", (_req, res) => { res.setHeader("Cache-Control", "no-store"); res.json({ version: appVersion }); });

  app.use("/api", api);
  app.use("/api", (_req, res) => res.status(404).json({ error: "Endpoint inesistente." }));

  // Manifest dinamico: il nome dell'app segue quello impostato dall'admin
  app.get("/manifest.webmanifest", async (req, res) => {
    const s = await getSettings();
    res.type("application/manifest+json").setHeader("Cache-Control", "no-cache");
    res.send(JSON.stringify({
      name: `${s.businessName} – Fidelity Card`,
      short_name: s.businessName.replace(/^Toelettatura\s+/i, "").slice(0, 14) || "Fidelity",
      description: `La tessera fedeltà digitale di ${s.businessName}`,
      id: "/",
      // con il pass del cliente l'app installata apre già la sua tessera (serve su iPhone)
      start_url: /^\d+\.\d+\.[\w-]{32}$/.test(String(req.query.t ?? "")) ? `/?source=pwa&app=${req.query.t}` : "/?source=pwa",
      scope: "/",
      display: "standalone",
      orientation: "portrait",
      lang: "it",
      background_color: "#FBFAFD",
      theme_color: "#714B8F",
      icons: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
      shortcuts: [{ name: "La mia tessera", url: "/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] }],
    }));
  });

  if (!isProd) {
    const { createServer } = await import("vite");
    const vite = await createServer({
      configFile: path.resolve(process.cwd(), "vite.config.ts"),
      // HMR sulla stessa porta (Replit espone solo la 5000) e host di anteprima consentiti (*.replit.dev)
      server: { middlewareMode: true, hmr: { server }, allowedHosts: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const dist = path.resolve(process.cwd(), "dist/public");
    app.get("/sw.js", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(path.join(dist, "sw.js"));
    });
    app.use("/assets", express.static(path.join(dist, "assets"), { immutable: true, maxAge: "1y" }));
    app.use(express.static(dist, { index: false, maxAge: "1h" }));
    const indexHtml = fs.readFileSync(path.join(dist, "index.html"), "utf8");
    app.get("/{*splat}", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.type("html").send(indexHtml);
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: "Si è verificato un errore, riprova." });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`✅ Fidelity Card attiva su http://0.0.0.0:${PORT} (${isProd ? "produzione" : "sviluppo"})`);
  });

  if (process.env.DISABLE_SCHEDULER !== "true") startScheduler(Number(process.env.SCHEDULER_MINUTES) || 10);
}

main().catch((e) => {
  console.error("Avvio non riuscito:", e);
  process.exit(1);
});
