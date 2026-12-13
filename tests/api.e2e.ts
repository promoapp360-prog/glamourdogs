export {};
// Test end-to-end dell'API su un server avviato (BASE_URL, default http://localhost:5000).
// Uso: BASE_URL=http://localhost:5055 ADMIN_PIN=1234 npx tsx tests/api.e2e.ts
const BASE = process.env.BASE_URL ?? "http://localhost:5000";
const PIN = process.env.ADMIN_PIN ?? "1234";
let failures = 0;

class Client {
  cookie = "";
  async req(path: string, body?: unknown, method?: string) {
    const res = await fetch(BASE + path, {
      method: method ?? (body !== undefined ? "POST" : "GET"),
      headers: { "Content-Type": "application/json", "X-Forwarded-Proto": "https", cookie: this.cookie },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0];
    return { status: res.status, data: await res.json().catch(() => ({})) as any };
  }
}

function check(name: string, cond: boolean, extra?: unknown) {
  console.log(`${cond ? "✅" : "❌"} ${name}`);
  if (!cond) { failures++; if (extra !== undefined) console.log("   ", JSON.stringify(extra)); }
}

const phone = `+39 345 ${String(Date.now()).slice(-7)}`;
const cust = new Client();

check("health", (await cust.req("/api/health")).data.ok === true);
const s = await cust.req("/api/settings");
check("settings pubbliche con dati attività", s.data.businessName === "Toelettatura Glamour Dogs" && s.data.vatNumber === "01371540327");
check("settings non espongono il PIN", !("adminPinHash" in s.data));

let r = await cust.req("/api/auth/customer", { phone });
check("numero nuovo senza nome → richiede registrazione", r.data.status === "needs_registration", r.data);
r = await cust.req("/api/auth/customer", { phone, firstName: "anna", lastName: "rossi", dogName: "pepe" });
check("registrazione senza consenso privacy rifiutata", r.status === 400);
r = await cust.req("/api/auth/customer", { phone, firstName: "anna", lastName: "rossi", dogName: "pepe", privacy: true });
check("registrazione nuova tessera", r.data.status === "registered" && r.data.customer.firstName === "Anna" && r.data.customer.dogName === "Pepe", r.data);
const customerId = r.data.customer.id;
check("telefono normalizzato E.164", /^\+39345\d{7}$/.test(r.data.customer.phone), r.data.customer.phone);
check("sessione persistente /api/me", (await cust.req("/api/me")).data.customer?.id === customerId);

const other = new Client();
r = await other.req("/api/auth/customer", { phone: phone.replace("+39 ", "0039").replace(/ /g, "") });
check("login automatico con stesso numero (formato diverso)", r.data.status === "login" && r.data.customer.id === customerId, r.data);
check("numero non valido rifiutato", (await other.req("/api/auth/customer", { phone: "12ab" })).status === 400);

const anon = new Client();
check("admin protetto senza login", (await anon.req("/api/admin/customers")).status === 401);
check("PIN errato rifiutato", (await anon.req("/api/admin/login", { pin: "0000" })).status === 401);

const admin = new Client();
check("login admin", (await admin.req("/api/admin/login", { pin: PIN })).data.ok === true);
r = await admin.req("/api/admin/customers?q=pepe");
check("ricerca per nome cane", r.data.some((c: any) => c.id === customerId));
r = await admin.req(`/api/admin/customers?q=${phone.slice(-7)}`);
check("ricerca per telefono", r.data.some((c: any) => c.id === customerId));
r = await admin.req("/api/admin/customers?q=Anna Rossi");
check("ricerca per nome e cognome", r.data.some((c: any) => c.id === customerId));

const me = (await cust.req("/api/me")).data.customer;
r = await admin.req(`/api/admin/customers/by-qr/${me.qrToken}`);
check("risoluzione QR personale", r.data.id === customerId);

for (let i = 0; i < 10; i++) r = await admin.req(`/api/admin/customers/${customerId}/points`, { action: "add" });
check("+10 punti", r.data.points === 10, r.data);
check("ultima visita registrata", !!r.data.lastVisitAt && Date.now() - new Date(r.data.lastVisitAt).getTime() < 60_000);
r = await admin.req(`/api/admin/customers/${customerId}/points`, { action: "remove" });
check("-1 punto", r.data.points === 9);
r = await admin.req(`/api/admin/customers/${customerId}/points`, { action: "redeem" });
check("riscatto bloccato se punti insufficienti", r.status === 400);
await admin.req(`/api/admin/customers/${customerId}/points`, { action: "add" });
r = await admin.req(`/api/admin/customers/${customerId}/points`, { action: "redeem" });
check("riscatto premio scala i timbri", r.data.points === 0 && r.data.rewardsRedeemed === 1, r.data);
const det = (await admin.req(`/api/admin/customers/${customerId}`)).data;
check("storico transazioni salvato", det.transactions.length === 13 && det.transactions[0].type === "redeem");
check("avviso automatico 'tessera completata'", det.notifications.some((n: any) => n.source === "system"));

// appuntamento tra 90 minuti → regola "poche ore prima"
const appt = new Date(Date.now() + 90 * 60_000).toISOString();
r = await admin.req(`/api/admin/customers/${customerId}`, { nextAppointmentAt: appt }, "PATCH");
check("imposta prossimo appuntamento", r.data.nextAppointmentAt === appt, r.data);

// Filtri regole sui dati demo
const m = async (rule: string) => (await admin.req(`/api/admin/rules/${rule}/matches`)).data as any[];
const names = (list: any[]) => list.map((x) => x.customer.firstName);
check("filtro assenti ≥30gg include Marco (35gg)", names(await m("inactive")).includes("Marco"));
check("filtro vicino al premio include Giulia (8/10)", names(await m("nearReward")).includes("Giulia"));
check("filtro appuntamento domani include Sara", names(await m("dayBefore")).includes("Sara"));
const hb = await m("hoursBefore");
check("filtro prossime ore include Luca e la nuova cliente", names(hb).includes("Luca") && names(hb).includes("Anna"), names(hb));
check("messaggio personalizzato con variabili", hb.find((x) => x.customer.id === customerId)?.message.includes("Pepe"));

// Invio manuale regola → campanella + no duplicati in automatico
r = await admin.req("/api/admin/rules/hoursBefore/send", { customerIds: [customerId] });
check("invio regola (in-app)", r.data.inApp === 1, r.data);
const after = await m("hoursBefore");
check("cliente segnato come 'già avvisato'", after.find((x) => x.customer.id === customerId)?.alreadySent === true);

// Modalità automatica: attiva la regola e verifica nessun doppio invio
const cfg = (await admin.req("/api/admin/settings")).data;
await admin.req("/api/admin/settings", { rules: { ...cfg.rules, hoursBefore: { ...cfg.rules.hoursBefore, auto: true } } }, "PUT");
r = await admin.req("/api/admin/rules/run", {});
const firstRun = r.data.sent.hoursBefore;
r = await admin.req("/api/admin/rules/run", {});
check("automatica: secondo giro senza doppioni", r.data.sent.hoursBefore === 0 && firstRun >= 1, { firstRun, second: r.data.sent });
await admin.req("/api/admin/settings", { rules: cfg.rules }, "PUT");

// Cron esterno
check("cron senza chiave rifiutato", (await anon.req("/api/cron/run", {})).status === 401);
if (process.env.CRON_SECRET) check("cron con chiave", (await anon.req(`/api/cron/run?key=${process.env.CRON_SECRET}`, {})).data.ok === true);

// Notifica manuale libera
r = await admin.req("/api/admin/notify", { target: "selected", customerIds: [customerId], title: "Ciao {nome}", body: "Novità per {cane}!" });
check("notifica manuale", r.data.inApp === 1);
const me2 = (await cust.req("/api/me")).data;
check("badge non lette sulla campanella", me2.unread >= 3, me2.unread);
const list = (await cust.req("/api/me/notifications")).data;
check("variabili sostituite nel testo", list[0].title === "Ciao Anna" && list[0].body === "Novità per Pepe!", list[0]);
await cust.req("/api/me/notifications/read", {});
check("segna come lette", (await cust.req("/api/me")).data.unread === 0);

// Push: iscrizione (endpoint fittizio, verifichiamo salvataggio e pulizia)
r = await cust.req("/api/push/subscribe", { endpoint: "https://example.invalid/push/abc", keys: { p256dh: "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM", auth: "tBHItJI5svbpez7KI4CCXg" } });
check("iscrizione push salvata", r.data.ok === true);
check("indicatore canale push attivo", (await admin.req(`/api/admin/customers?q=pepe`)).data[0].hasPush === true);

// Impostazioni e validazione
r = await admin.req("/api/admin/settings", { stampsRequired: 1 }, "PUT");
check("validazione impostazioni (min 3 timbri)", r.status === 400);
check("logout cliente", (await cust.req("/api/auth/logout", {})).data.ok && (await cust.req("/api/me")).status === 401);

// Bacheca avvisi
const pub0 = (await anon.req("/api/announcements")).data as any[];
check("avviso di esempio in bacheca", pub0.some((a) => a.title.includes("compleanno")));
check("creazione avviso protetta", (await anon.req("/api/admin/announcements", { title: "x" })).status === 401);
r = await admin.req("/api/admin/announcements", { title: "Sabato chiusi", body: "Ci vediamo lunedì", tone: "verde" });
check("crea avviso", r.data.id > 0 && r.data.active === true, r.data);
const annId = r.data.id;
check("avviso visibile in bacheca", (await anon.req("/api/announcements")).data.some((a: any) => a.id === annId));
await admin.req(`/api/admin/announcements/${annId}`, { ...r.data, startsOn: "2099-01-01" }, "PUT");
check("avviso programmato nel futuro non visibile", !(await anon.req("/api/announcements")).data.some((a: any) => a.id === annId));
await admin.req(`/api/admin/announcements/${annId}`, { ...r.data, endsOn: "2000-01-01" }, "PUT");
check("avviso scaduto non visibile", !(await anon.req("/api/announcements")).data.some((a: any) => a.id === annId));
await admin.req(`/api/admin/announcements/${annId}`, { ...r.data, active: false }, "PUT");
check("avviso nascosto non visibile", !(await anon.req("/api/announcements")).data.some((a: any) => a.id === annId));
check("date incoerenti rifiutate", (await admin.req(`/api/admin/announcements/${annId}`, { ...r.data, startsOn: "2030-02-01", endsOn: "2030-01-01" }, "PUT")).status === 400);
await admin.req(`/api/admin/announcements/${annId}`, undefined, "DELETE");
check("elimina avviso", !(await admin.req("/api/admin/announcements")).data.some((a: any) => a.id === annId));

// Agenda: più cani, servizi, prenotazione, sovrapposizioni, fatto, annulla
r = await admin.req("/api/admin/customers", { firstName: "bea", lastName: "verdi", phone: `+39 346 ${String(Date.now()).slice(-7)}`, dogs: ["luna", "rocky", " "] });
check("cliente con due cani", r.data.dogs?.length === 2 && r.data.dogName === "Luna e Rocky", r.data);
const beaId = r.data.id;
const agendaCfg = (await admin.req("/api/admin/settings")).data;
check("dieci servizi già pronti", agendaCfg.services.length === 10, agendaCfg.services?.length);
const svc = agendaCfg.services[0];
const when = new Date(Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 26 * 3_600_000).toISOString();
check("agenda protetta", (await anon.req("/api/admin/appointments?from=2030-01-01")).status === 401);
r = await admin.req("/api/admin/appointments", { customerId: beaId, serviceId: svc.id, startsAt: when, dogName: "Luna", reminderOffsets: [120] });
check("prenota appuntamento", r.data.id > 0 && r.data.serviceName === svc.name && r.data.dogName === "Luna", r.data);
const apptId = r.data.id;
let bea = (await admin.req(`/api/admin/customers/${beaId}`)).data.customer;
check("scheda cliente allineata all'agenda", bea.nextAppointmentAt === when && bea.nextService === svc.name && bea.reminderOffsets[0] === 120, bea);
r = await admin.req("/api/admin/appointments", { customerId: customerId, serviceId: svc.id, startsAt: when });
check("orario occupato segnalato", r.status === 409 && r.data.conflicts?.[0]?.id === apptId, r.data);
r = await admin.req("/api/admin/appointments", { customerId: customerId, serviceId: svc.id, startsAt: when, force: true });
check("doppia prenotazione solo se confermata", r.data.id > 0);
await admin.req(`/api/admin/appointments/${r.data.id}`, undefined, "DELETE");
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Rome" }).format(new Date(when));
r = await admin.req(`/api/admin/appointments?from=${dayKey}&to=${dayKey}`);
check("appuntamento nella giornata giusta", r.data.some((a: any) => a.id === apptId) && r.data.every((a: any) => a.customer.firstName), r.data);
r = await admin.req(`/api/admin/appointments/${apptId}`, { reminded: true }, "PATCH");
check("promemoria segnato come mandato", !!r.data.remindedAt && r.data.autoReminder === false, r.data);
const later = new Date(new Date(when).getTime() + 2 * 3_600_000).toISOString();
r = await admin.req(`/api/admin/appointments/${apptId}`, { startsAt: later }, "PATCH");
bea = (await admin.req(`/api/admin/customers/${beaId}`)).data.customer;
check("sposta appuntamento (promemoria da rimandare)", r.data.startsAt === later && bea.nextAppointmentAt === later && r.data.remindedAt === null, r.data);
r = await admin.req(`/api/admin/appointments/${apptId}`, { status: "done" }, "PATCH");
bea = (await admin.req(`/api/admin/customers/${beaId}`)).data.customer;
check("fatto: libera la scheda e segna la visita", r.data.status === "done" && bea.nextAppointmentAt === null && !!bea.lastVisitAt, bea);
r = await admin.req("/api/admin/settings", { services: [{ id: "x1", name: "Bagno", minutes: 45, price: 25 }] }, "PUT");
check("servizi modificabili", r.data.services.length === 1 && r.data.services[0].price === 25, r.data.services);
await admin.req("/api/admin/settings", { services: agendaCfg.services }, "PUT");
await admin.req(`/api/admin/customers/${beaId}`, undefined, "DELETE");
check("eliminando il cliente spariscono i suoi appuntamenti", !(await admin.req(`/api/admin/appointments?from=${dayKey}&to=${dayKey}`)).data.some((a: any) => a.customerId === beaId));

await admin.req(`/api/admin/customers/${customerId}`, undefined, "DELETE");
console.log(failures ? `\n${failures} test FALLITI` : "\nTutti i test API superati ✔");
process.exit(failures ? 1 : 0);
