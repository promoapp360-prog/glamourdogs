import { DogsField, cleanDogs } from "@/components/DogsField";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { ArrowLeft, BellRing, CalendarClock, Check, Gift, Minus, Pencil, Plus, Send, Trash2, X } from "lucide-react";
import { api, type CustomerDTO, type NotificationDTO, type TransactionDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { copyText, isoToLocalInput, timeAgo, waLink, waMessage } from "@/lib/format";
import { formatPhone } from "@shared/phone";
import { formatRomeDateTime, romeWallTimeToDate } from "@shared/hours";
import { DEFAULT_TEMPLATES, REMINDER_OPTIONS, renderTemplate, type MessageTemplate, type RulesConfig } from "@shared/rules";
import { StampGrid } from "@/components/StampCard";
import { Sheet, Spinner, toast } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";
import { ChannelBadge } from "./shared";

interface Detail { customer: CustomerDTO; transactions: TransactionDTO[]; notifications: NotificationDTO[]; pushDevices: number }

const localToIso = (v: string) => {
  if (!v) return null;
  const [d, t] = v.split("T");
  return romeWallTimeToDate(d, t).toISOString();
};

const APPT_VARS = /\{(ora_appuntamento|data_appuntamento)\}/;

const TX_LABEL: Record<string, string> = { add: "Timbro aggiunto", remove: "Timbro tolto", redeem: "Premio riscattato" };

export default function CustomerDetail() {
  const { id } = useParams<{ id: string }>();
  const [, navigate] = useLocation();
  const { settings } = useSettings();
  const [d, setD] = useState<Detail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [appt, setAppt] = useState("");
  const [visit, setVisit] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [msgOpen, setMsgOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [preset, setPreset] = useState<MessageTemplate | null>(null);
  const [askConfirm, setAskConfirm] = useState(false);
  const [cfg, setCfg] = useState<{ rules: RulesConfig; templates: MessageTemplate[] } | null>(null);
  useEffect(() => { api<{ rules: RulesConfig; templates: MessageTemplate[] }>("/api/admin/settings").then(setCfg).catch(() => {}); }, []);
  const templates = cfg?.templates ?? DEFAULT_TEMPLATES;
  const tpl = (id: string) => templates.find((t) => t.id === id) ?? DEFAULT_TEMPLATES.find((t) => t.id === id)!;

  const load = useCallback(async () => {
    try {
      const r = await api<Detail>(`/api/admin/customers/${id}`);
      setD(r);
      setAppt(isoToLocalInput(r.customer.nextAppointmentAt));
      setVisit(isoToLocalInput(r.customer.lastVisitAt));
    } catch (e: any) { toast(e.message, "err"); navigate("/clienti"); }
  }, [id, navigate]);
  useEffect(() => { load(); }, [load]);

  if (!d || !settings) return <div className="grid py-24 place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;
  const c = d.customer;
  const total = settings.stampsRequired;

  async function points(action: "add" | "remove" | "redeem") {
    if (action === "redeem" && !confirm(`Confermi il riscatto del premio "${settings!.rewardDescription}" per ${c.firstName}? Verranno scalati ${total} timbri.`)) return;
    setBusy(action);
    try {
      await api(`/api/admin/customers/${c.id}/points`, { body: { action } });
      setJustAdded(action === "add");
      toast(action === "add" ? "+1 timbro ✓" : action === "remove" ? "Timbro tolto" : "Premio riscattato 🎉");
      await load();
    } catch (e: any) { toast(e.message, "err"); }
    finally { setBusy(null); }
  }

  async function patch(body: Record<string, unknown>, okMsg: string): Promise<boolean> {
    setBusy("patch");
    try { await api(`/api/admin/customers/${c.id}`, { method: "PATCH", body }); toast(okMsg); await load(); return true; }
    catch (e: any) { toast(e.message, "err"); return false; }
    finally { setBusy(null); }
  }
  const openMessage = (t: MessageTemplate | null) => { setPreset(t); setMsgOpen(true); };
  const hasAppt = !!c.nextAppointmentAt && new Date(c.nextAppointmentAt) > new Date();
  const offsets = c.reminderOffsets ?? [];

  const ctx = {
    firstName: c.firstName, lastName: c.lastName, dogName: c.dogName, points: c.points, stampsRequired: total,
    reward: settings.rewardDescription, businessName: settings.businessName, nextAppointmentAt: c.nextAppointmentAt, service: c.nextService,
  };
  // messaggio proposto quando apri WhatsApp: si può cambiare scegliendone un altro
  const suggested = hasAppt ? tpl("conferma") : tpl("timbri");

  return (
    <div className="px-4 pt-3 space-y-4">
      <Link href="/clienti" className="inline-flex items-center gap-1.5 font-bold text-plum min-h-11"><ArrowLeft className="h-5 w-5" /> Clienti</Link>

      <section className="card p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-semibold leading-tight">{c.firstName} {c.lastName}</h1>
            {c.dogName && <p className="text-muted font-bold">🐾 {c.dogName}</p>}
            <a href={`tel:${c.phone}`} className="inline-flex min-h-11 items-center text-plum font-bold tabular-nums">{formatPhone(c.phone)}</a>
          </div>
          <button onClick={() => setEditOpen(true)} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-sand" aria-label="Modifica dati"><Pencil className="h-5 w-5" /></button>
        </div>
        <div className="mt-2"><ChannelBadge hasPush={d.pushDevices > 0} /></div>

        <div className="mt-4 rounded-3xl bg-plum p-4">
          <StampGrid points={c.points} total={total} animateLast={justAdded} />
          <p className="mt-3 text-center font-bold text-cream">
            {c.points >= total ? `🎁 Premio pronto: ${settings.rewardDescription}` : `${c.points} / ${total} timbri · mancano ${total - c.points}`}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
          <button className="btn-ghost min-h-14" onClick={() => points("remove")} disabled={!!busy || c.points <= 0} aria-label="Togli un timbro">
            {busy === "remove" ? <Spinner className="h-5 w-5" /> : <><Minus className="h-5 w-5" /> 1</>}
          </button>
          <button className="btn-primary min-h-14 text-lg" onClick={() => points("add")} disabled={!!busy}>
            {busy === "add" ? <Spinner className="h-5 w-5" /> : <><Plus className="h-6 w-6" /> 1 Punto</>}
          </button>
        </div>
        <button className={`btn mt-2 w-full min-h-14 ${c.points >= total ? "bg-gold text-white" : "bg-sand text-muted"}`} onClick={() => points("redeem")} disabled={!!busy || c.points < total}>
          <Gift className="h-5 w-5" /> Riscatta premio
        </button>
      </section>

      {/* Appuntamento e visita */}
      <section className="card p-5 space-y-4">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><CalendarClock className="h-5 w-5 text-plum" /> Appuntamento</h2>
        {hasAppt ? (
          <div className="rounded-2xl bg-blush p-4">
            <p className="text-sm font-bold text-muted">Prossimo appuntamento</p>
            <p className="font-display text-xl leading-tight first-letter:uppercase">{formatRomeDateTime(c.nextAppointmentAt)}</p>
            {c.nextService && <p className="font-bold text-ink/80">{c.nextService}</p>}
          </div>
        ) : (
          <p className="text-sm text-muted">Nessun appuntamento in programma.</p>
        )}
        <Link href={`/?cliente=${c.id}`} className="btn-primary w-full"><CalendarClock className="h-5 w-5" /> {hasAppt ? "Prenota un altro appuntamento" : "Prenota appuntamento"}</Link>
        {hasAppt && <p className="-mt-2 text-center text-xs text-muted">Per spostarlo o annullarlo aprilo dall'<Link href="/" className="font-bold text-plum underline">Agenda</Link>.</p>}

        {hasAppt && (
          <div className="rounded-2xl border border-ink/10 p-4 space-y-3">
            <p className="flex items-center gap-2 font-bold"><BellRing className="h-5 w-5 text-plum" aria-hidden /> Promemoria al cliente</p>
            <button className="btn-primary w-full min-h-12" onClick={() => openMessage(tpl("promemoria"))}><Send className="h-4 w-4" /> Invia promemoria adesso</button>
            <div>
              <p className="label mb-2">Programma promemoria automatico</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Quando ricordare l'appuntamento">
                {REMINDER_OPTIONS.map((o) => {
                  const on = offsets.includes(o.minutes);
                  return (
                    <button key={o.minutes} type="button" aria-pressed={on} disabled={busy === "patch"}
                      onClick={() => {
                        const next = on ? offsets.filter((m) => m !== o.minutes) : [...offsets, o.minutes];
                        patch({ reminderOffsets: next }, on ? "Promemoria tolto" : `Promemoria programmato: ${o.label} ✓`);
                      }}
                      className={`chip min-h-10 px-4 text-sm transition ${on ? "bg-plum text-cream" : "bg-sand text-ink/80 hover:bg-blush"}`}>
                      {on && <Check className="h-4 w-4" aria-hidden />}{o.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {offsets.length > 0 ? (
              <ul className="space-y-1 rounded-2xl bg-sand/60 p-3 text-sm">
                {[...offsets].sort((a, b) => b - a).map((m) => {
                  const at = new Date(new Date(c.nextAppointmentAt!).getTime() - m * 60_000);
                  return (
                    <li key={m} className="flex justify-between gap-2">
                      <span>{REMINDER_OPTIONS.find((o) => o.minutes === m)?.label ?? `${m} minuti prima`}</span>
                      <span className="font-bold tabular-nums">{at <= new Date() ? "inviato" : formatRomeDateTime(at.toISOString())}</span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">Nessun promemoria programmato: scegli uno o più orari qui sopra.</p>
            )}
            <p className="text-xs text-muted">Il cliente lo riceve come notifica sul telefono (se le ha attivate) e nella campanella della tessera. Il testo si cambia in <Link href="/impostazioni" className="font-bold text-plum underline">Impostazioni → Messaggi pronti</Link> («Promemoria appuntamento»).</p>
          </div>
        )}
        <div>
          <label className="label" htmlFor="visit">Ultima visita</label>
          <input id="visit" type="datetime-local" className="field" value={visit} onChange={(e) => setVisit(e.target.value)} />
          {visit !== isoToLocalInput(c.lastVisitAt) && (
            <button className="btn-ghost mt-2 w-full" onClick={() => patch({ lastVisitAt: localToIso(visit) }, "Ultima visita aggiornata ✓")}>Salva ultima visita</button>
          )}
          <p className="mt-1.5 text-xs text-muted">Si aggiorna da sola ogni volta che aggiungi un timbro.</p>
        </div>
      </section>

      {/* Contatto */}
      <section>
        <button className="btn-primary w-full min-h-14" onClick={() => openMessage(suggested)}><Send className="h-5 w-5" /> Invia un messaggio</button>
        <p className="mt-1.5 text-center text-xs text-muted">Scegli il testo una volta sola, poi decidi se mandarlo come notifica o su WhatsApp.</p>
      </section>

      {/* Storico */}
      <section className="card p-5">
        <h2 className="font-display text-lg font-semibold">Storico punti</h2>
        {d.transactions.length === 0 ? <p className="mt-2 text-sm text-muted">Nessun movimento.</p> : (
          <ul className="mt-2 divide-y divide-ink/5">
            {d.transactions.map((t) => (
              <li key={t.id} className="flex items-center justify-between py-2.5 text-sm">
                <span><b className={t.type === "redeem" ? "text-gold" : t.delta > 0 ? "text-open" : "text-closed"}>{t.delta > 0 ? `+${t.delta}` : t.delta}</b> · {TX_LABEL[t.type]}</span>
                <span className="text-muted tabular-nums">{formatRomeDateTime(t.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5">
        <h2 className="font-display text-lg font-semibold">Avvisi inviati</h2>
        {d.notifications.length === 0 ? <p className="mt-2 text-sm text-muted">Nessun avviso.</p> : (
          <ul className="mt-2 space-y-2">
            {d.notifications.map((n) => (
              <li key={n.id} className="rounded-2xl bg-sand/60 p-3 text-sm">
                <div className="flex justify-between gap-2"><b>{n.title}</b><span className="shrink-0 text-xs text-muted">{timeAgo(n.createdAt)}</span></div>
                <p className="text-ink/80">{n.body}</p>
                <p className="mt-1 text-xs text-muted">{n.pushSent ? "Push consegnata" : "Solo in-app"} · {n.readAt ? "Letto" : "Non letto"}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button className="mx-auto flex items-center gap-2 py-3 text-sm font-bold text-closed" onClick={async () => {
        if (!confirm(`Eliminare definitivamente la tessera di ${c.firstName} ${c.lastName}? L'operazione non si può annullare.`)) return;
        await api(`/api/admin/customers/${c.id}`, { method: "DELETE" });
        toast("Cliente eliminato");
        navigate("/clienti");
      }}><Trash2 className="h-4 w-4" /> Elimina cliente</button>

      <EditSheet open={editOpen} customer={c} onClose={() => setEditOpen(false)} onSave={async (body) => { await patch(body, "Dati aggiornati ✓"); setEditOpen(false); }} />
      <MessageSheet open={msgOpen} customer={c} hasPush={d.pushDevices > 0} templates={templates} preset={preset} onClose={() => setMsgOpen(false)} onSent={load} />
    </div>
  );
}

function EditSheet({ open, customer, onClose, onSave }: { open: boolean; customer: CustomerDTO; onClose: () => void; onSave: (b: Record<string, unknown>) => void }) {
  const [f, setF] = useState({ firstName: "", lastName: "", phone: "" });
  const [dogs, setDogs] = useState<string[]>([""]);
  useEffect(() => {
    if (!open) return;
    setF({ firstName: customer.firstName, lastName: customer.lastName, phone: customer.phone });
    setDogs(customer.dogs?.length ? customer.dogs : [customer.dogName]);
  }, [open, customer]);
  return (
    <Sheet open={open} onClose={onClose} title="Modifica cliente">
      <form className="space-y-3 pb-2" onSubmit={(e) => { e.preventDefault(); onSave({ ...f, dogs: cleanDogs(dogs) }); }}>
        {(["firstName", "lastName", "phone"] as const).map((k) => (
          <div key={k}>
            <label className="label" htmlFor={`e-${k}`}>{{ firstName: "Nome", lastName: "Cognome", phone: "Cellulare" }[k]}</label>
            <input id={`e-${k}`} className="field" value={f[k]} type={k === "phone" ? "tel" : "text"} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </div>
        ))}
        <DogsField dogs={dogs} onChange={setDogs} id="e-dog" />
        <button className="btn-primary w-full">Salva</button>
      </form>
    </Sheet>
  );
}

/**
 * Un solo messaggio, due modi di recapitarlo: notifica nell'app (se il cliente le ha attivate arriva
 * sul telefono) oppure WhatsApp. In evidenza c'è il canale che arriva di sicuro a questo cliente.
 */
function MessageSheet({ open, customer, hasPush, templates, preset, onClose, onSent }: {
  open: boolean; customer: CustomerDTO; hasPush: boolean; templates: MessageTemplate[]; preset: MessageTemplate | null;
  onClose: () => void; onSent: () => void;
}) {
  const channel: "app" | "wa" = hasPush ? "app" : "wa";
  const [title, setTitle] = useState("Un messaggio per te 🐾");
  const [body, setBody] = useState("Ciao {nome}, ");
  const [busy, setBusy] = useState(false);
  const { settings } = useSettings();
  useEffect(() => {
    if (!open) return;
    setTitle(preset?.title ?? "Un messaggio per te 🐾");
    setBody(preset?.text ?? "Ciao {nome}, ");
  }, [open, preset]);
  const render = (t: string) => settings ? renderTemplate(t, {
    firstName: customer.firstName, lastName: customer.lastName, dogName: customer.dogName, points: customer.points,
    stampsRequired: settings.stampsRequired, reward: settings.rewardDescription, businessName: settings.businessName,
    nextAppointmentAt: customer.nextAppointmentAt, service: customer.nextService,
  }) : t;
  const preview = render(body);
  const waText = waMessage(render(title), preview);
  const noAppt = !customer.nextAppointmentAt && APPT_VARS.test(title + body);
  return (
    <Sheet open={open} onClose={onClose} title={`Messaggio a ${customer.firstName}`}>
      <div className="space-y-3 pb-2">
        {templates.length > 0 && (
          <div>
            <p className="label">Messaggi pronti</p>
            <div className="-mx-1 flex flex-wrap gap-1.5">
              {templates.map((t) => (
                <button key={t.id} type="button" onClick={() => { setTitle(t.title); setBody(t.text); }}
                  className={`chip min-h-11 px-4 text-sm ${body === t.text ? "bg-plum text-cream" : "bg-sand text-ink/80 hover:bg-blush"}`}>{t.label}</button>
              ))}
            </div>
          </div>
        )}
        <div><label className="label" htmlFor="m-title">Titolo</label><input id="m-title" className="field" value={title} onChange={(e) => setTitle(e.target.value)} /></div>
        <div><label className="label" htmlFor="m-body">Messaggio</label><textarea id="m-body" rows={4} className="field py-3" value={body} onChange={(e) => setBody(e.target.value)} /></div>
        <p className="rounded-2xl bg-sand p-3 text-sm"><b>{render(title)}</b><br />{preview}</p>
        {noAppt && <p className="rounded-2xl bg-gold-soft p-3 text-sm font-bold">Questo messaggio parla dell'appuntamento, ma {customer.firstName} non ne ha uno: prenotalo prima in Agenda.</p>}
        <p className="text-sm font-bold text-muted">{hasPush ? `${customer.firstName} ha le notifiche attive: gli arriva sul telefono.` : `${customer.firstName} non ha attivato le notifiche: meglio WhatsApp.`}</p>
        {(() => {
          const wa = (
            <div key="wa" className="space-y-2">
            <a className={`${channel === "wa" ? "btn-wa" : "btn-ghost"} w-full ${noAppt ? "pointer-events-none opacity-50" : ""}`} href={waLink(customer.phone, waText)} target="_blank" rel="noopener"
              onClick={() => { copyText(waText).then((ok) => ok && toast("Messaggio copiato: se WhatsApp non lo mostra intero, incollalo (Cmd/Ctrl+V)")); onClose(); }}><WhatsAppIcon className="h-5 w-5" /> Invia su WhatsApp</a>
            <button type="button" className="w-full min-h-11 text-sm font-bold text-plum" onClick={async () => toast(await copyText(waText) ? "Messaggio copiato ✓ Incollalo nella chat WhatsApp" : "Copia non riuscita", "ok")}>
              Copia messaggio
            </button>
          </div>
          );
          const app = (
            <button key="app" className={channel === "wa" ? "btn-ghost w-full" : "btn-primary w-full"} disabled={busy || noAppt} onClick={async () => {
              setBusy(true);
              try {
                const r = await api<{ pushDelivered: number }>("/api/admin/notify", { body: { target: "selected", customerIds: [customer.id], title, body } });
                toast(r.pushDelivered ? "Notifica inviata sul telefono ✓" : "Messo nella campanella della tessera ✓");
                onSent(); onClose();
              } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
            }}><Send className="h-5 w-5" /> {hasPush ? "Invia notifica sul telefono" : "Metti nella campanella della tessera"}</button>
          );
          return channel === "wa" ? [wa, app] : [app, wa];
        })()}
      </div>
    </Sheet>
  );
}
