// Verifica reale dell'invio Web Push: un finto "push service" HTTPS riceve il messaggio
// cifrato dal server, che viene decifrato con le chiavi di un finto telefono.
// Uso: avvia il server con NODE_TLS_REJECT_UNAUTHORIZED=0 (solo test), poi
// BASE_URL=http://localhost:5055 ADMIN_PIN=Promoapp CERT_DIR=/percorso npx tsx tests/push.e2e.ts
import https from "node:https";
import crypto from "node:crypto";
import fs from "node:fs";
// @ts-ignore - libreria senza tipi, dipendenza di web-push
import ece from "http_ece";

const BASE = process.env.BASE_URL ?? "http://localhost:5000";
const dir = process.env.CERT_DIR!;
let failures = 0;
const check = (n: string, ok: boolean, x?: unknown) => { console.log(`${ok ? "✅" : "❌"} ${n}`); if (!ok) { failures++; if (x !== undefined) console.log("   ", x); } };

let cookie = "";
const req = async (path: string, body?: unknown, c = { v: "" }) => {
  const r = await fetch(BASE + path, { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json", "X-Forwarded-Proto": "https", cookie: c.v }, body: body ? JSON.stringify(body) : undefined });
  const sc = r.headers.get("set-cookie"); if (sc) c.v = sc.split(";")[0];
  return { status: r.status, data: await r.json().catch(() => ({})) as any };
};

// finto telefono: chiavi della sottoscrizione
const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
const authSecret = crypto.randomBytes(16);
const b64u = (b: Buffer) => b.toString("base64url");

const received: { headers: any; body: Buffer }[] = [];
const server = https.createServer({ key: fs.readFileSync(`${dir}/key.pem`), cert: fs.readFileSync(`${dir}/cert.pem`) }, (rq, rs) => {
  const chunks: Buffer[] = [];
  rq.on("data", (c) => chunks.push(c));
  rq.on("end", () => { received.push({ headers: rq.headers, body: Buffer.concat(chunks) }); rs.writeHead(201).end(); });
});
await new Promise<void>((r) => server.listen(8443, r));

const cust = { v: "" }, admin = { v: "" };
const phone = `+39 346 ${String(Date.now()).slice(-7)}`;
const reg = await req("/api/auth/customer", { phone, firstName: "Push", lastName: "Test", dogName: "Lilla", privacy: true }, cust);
const subRes = await req("/api/push/subscribe", { endpoint: "https://localhost:8443/push/telefono-1", keys: { p256dh: b64u(ecdh.getPublicKey()), auth: b64u(authSecret) } }, cust);
check("iscrizione push del telefono", subRes.data.ok === true);
await req("/api/admin/login", { pin: process.env.ADMIN_PIN ?? "Promoapp" }, admin);
const sent = await req("/api/admin/notify", { target: "selected", customerIds: [reg.data.customer.id], title: "Ciao {nome}!", body: "{cane} ti aspetta 🐾" }, admin);
check("server: push consegnata", sent.data.pushDelivered === 1, sent.data);

const msg = received[0];
check("push service ha ricevuto il messaggio", !!msg);
if (msg) {
  check("cifratura aes128gcm", msg.headers["content-encoding"] === "aes128gcm");
  check("firma VAPID presente", /^vapid t=.+, k=.+/.test(String(msg.headers.authorization)), msg.headers.authorization);
  check("TTL impostato", Number(msg.headers.ttl) > 0);
  const plain = ece.decrypt(msg.body, { version: "aes128gcm", privateKey: ecdh, authSecret });
  const payload = JSON.parse(plain.toString("utf8"));
  check("contenuto decifrato corretto", payload.title === "Ciao Push!" && payload.body === "Lilla ti aspetta 🐾", payload);
  check("apre le notifiche al tocco", payload.url === "/?notifiche=1");
}

// iscrizione scaduta (410) → rimossa automaticamente
const expired = https.createServer({ key: fs.readFileSync(`${dir}/key.pem`), cert: fs.readFileSync(`${dir}/cert.pem`) }, (_q, s) => s.writeHead(410).end());
server.close();
await new Promise<void>((r) => expired.listen(8443, r));
const s2 = await req("/api/admin/notify", { target: "selected", customerIds: [reg.data.customer.id], title: "x", body: "y" }, admin);
check("iscrizione scaduta segnalata", s2.data.pushFailed === 1, s2.data);
const det = await req(`/api/admin/customers/${reg.data.customer.id}`, undefined, admin);
check("iscrizione scaduta rimossa", det.data.pushDevices === 0, det.data.pushDevices);
expired.close();
await fetch(BASE + `/api/admin/customers/${reg.data.customer.id}`, { method: "DELETE", headers: { cookie: admin.v, "X-Forwarded-Proto": "https" } });
console.log(failures ? `\n${failures} test FALLITI` : "\nTest push superati ✔");
process.exit(failures ? 1 : 0);
