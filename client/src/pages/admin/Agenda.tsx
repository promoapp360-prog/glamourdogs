import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { BellRing, CalendarPlus, Check, ChevronLeft, ChevronRight, Clock, Phone, Search, Send, StickyNote, UserPlus, UserRound, X } from "lucide-react";
import { DogsField, cleanDogs } from "@/components/DogsField";
import { api, type CustomerDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { copyText, waLink, waMessage } from "@/lib/format";
import { addDays, formatMinutes, joinDogs, weekdayIndex, DEFAULT_SERVICES, type AppointmentDTO, type Service } from "@shared/agenda";
import { formatDayHours, formatRomeDateTime, formatRomeTime, romeParts, romeWallTimeToDate, type TimeSlot } from "@shared/hours";
import { DEFAULT_TEMPLATES, REMINDER_OPTIONS, renderTemplate, type MessageTemplate } from "@shared/rules";
import { formatPhone } from "@shared/phone";
import { Sheet, Spinner, toast } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";

interface Cfg { templates: MessageTemplate[]; services: Service[] }
type Person = AppointmentDTO["customer"];

const WD = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"];
const utc = (key: string) => { const [y, m, d] = key.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const fmtDay = (key: string, opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", ...opts }).format(utc(key));
const longDay = (key: string) => fmtDay(key, { weekday: "long", day: "numeric", month: "long" });
const todayKey = () => romeParts().dateKey;
const dayOf = (iso: string) => romeParts(new Date(iso)).dateKey;
const endTime = (a: { startsAt: string; minutes: number }) => formatRomeTime(new Date(new Date(a.startsAt).getTime() + a.minutes * 60_000));
const REM_KEY = "gd.agenda.reminders";

export default function Agenda() {
  const { settings } = useSettings();
  const search = useSearch();
  const [, navigate] = useLocation();
  const [day, setDay] = useState(todayKey());
  const [items, setItems] = useState<AppointmentDTO[] | null>(null);
  const [cfg, setCfg] = useState<Cfg | null>(null);
  const [booking, setBooking] = useState<{ customer?: Person; edit?: AppointmentDTO } | null>(null);
  const [detail, setDetail] = useState<AppointmentDTO | null>(null);
  const [soon, setSoon] = useState<AppointmentDTO[]>([]);
  const [remOpen, setRemOpen] = useState(false);
  const weekStart = addDays(day, -weekdayIndex(day));

  const load = useCallback(async () => {
    try { setItems(await api<AppointmentDTO[]>(`/api/admin/appointments?from=${weekStart}&to=${addDays(weekStart, 6)}`)); }
    catch (e: any) { toast(e.message, "err"); setItems([]); }
    // promemoria: appuntamenti di oggi e domani ancora da fare
    const t = todayKey();
    api<AppointmentDTO[]>(`/api/admin/appointments?from=${t}&to=${addDays(t, 1)}`)
      .then((r) => setSoon(r.filter((a) => a.status === "booked" && new Date(a.startsAt) > new Date()))).catch(() => {});
  }, [weekStart]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { api<Cfg>("/api/admin/settings").then(setCfg).catch(() => {}); }, []);

  // arrivo dalla scheda cliente: /agenda?cliente=ID apre subito la prenotazione
  useEffect(() => {
    const id = Number(new URLSearchParams(search).get("cliente"));
    if (!id) return;
    api<{ customer: CustomerDTO }>(`/api/admin/customers/${id}`)
      .then((r) => setBooking({ customer: r.customer }))
      .catch(() => {})
      .finally(() => navigate("/", { replace: true }));
  }, [search, navigate]);

  const services = cfg?.services?.length ? cfg.services : DEFAULT_SERVICES;
  const templates = cfg?.templates?.length ? cfg.templates : DEFAULT_TEMPLATES;
  const today = todayKey();
  const dayItems = useMemo(() => (items ?? []).filter((a) => dayOf(a.startsAt) === day && a.status !== "cancelled"), [items, day]);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of items ?? []) if (a.status !== "cancelled") { const k = dayOf(a.startsAt); m[k] = (m[k] ?? 0) + 1; }
    return m;
  }, [items]);
  const hours: TimeSlot[] = settings?.hours?.[weekdayIndex(day)] ?? [];

  return (
    <div className="px-4 pt-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-display text-2xl leading-tight first-letter:uppercase">{day === today ? "Oggi" : day === addDays(today, 1) ? "Domani" : fmtDay(day, { weekday: "long" })}</h1>
          <p className="text-sm text-muted">{fmtDay(day, { day: "numeric", month: "long", year: "numeric" })}</p>
        </div>
        <div className="flex items-center gap-2">
          {day !== today && <button className="btn-ghost min-h-11 px-4 text-sm" onClick={() => setDay(today)}>Oggi</button>}
          <label className="btn-ghost relative min-h-11 px-4 text-sm">
            Vai a…
            <input type="date" className="absolute inset-0 opacity-0" value={day} aria-label="Scegli una data" onChange={(e) => e.target.value && setDay(e.target.value)} />
          </label>
        </div>
      </div>

      {soon.length > 0 && (() => {
        const todo = soon.filter(needsReminder).length;
        return (
          <button onClick={() => setRemOpen(true)} className={`mt-3 flex w-full items-center gap-3 rounded-2xl p-3 text-left ${todo ? "bg-gold-soft" : "bg-open/10"}`}>
            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-white ${todo ? "bg-gold" : "bg-open"}`}>{todo ? <BellRing className="h-5 w-5" /> : <Check className="h-5 w-5" />}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold leading-tight">{todo ? `${todo} promemoria da mandare` : "Promemoria: tutti avvisati"}</span>
              <span className="block text-sm text-ink/70">Appuntamenti di oggi e domani</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
          </button>
        );
      })()}

      {/* Settimana */}
        <div className="mt-3 grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((k, i) => {
            const sel = k === day, n = counts[k] ?? 0;
            return (
              <button key={k} onClick={() => setDay(k)} aria-pressed={sel} aria-label={`${longDay(k)}, ${n} appuntamenti`}
                className={`flex flex-col items-center rounded-2xl py-2 transition ${sel ? "bg-plum text-cream shadow-[0_6px_16px_-8px_rgba(113,75,143,.8)]" : k === today ? "bg-blush text-plum" : "bg-white text-ink"}`}>
                <span className={`text-[11px] font-bold ${sel ? "text-cream/80" : "text-muted"}`}>{WD[i]}</span>
                <span className="text-lg font-extrabold leading-tight tabular-nums">{utc(k).getUTCDate()}</span>
                <span className={`mt-0.5 h-4 min-w-4 rounded-full px-1 text-[11px] font-extrabold leading-4 tabular-nums ${n === 0 ? "opacity-0" : sel ? "bg-cream text-plum" : "bg-gold text-white"}`}>{n}</span>
              </button>
            );
          })}
        </div>
      <div className="mt-1 flex items-center justify-between">
        <button className="inline-flex min-h-11 items-center gap-1 pr-3 text-sm font-bold text-plum" onClick={() => setDay(addDays(day, -7))}><ChevronLeft className="h-5 w-5" /> Settimana prima</button>
        <button className="inline-flex min-h-11 items-center gap-1 pl-3 text-sm font-bold text-plum" onClick={() => setDay(addDays(day, 7))}>Settimana dopo <ChevronRight className="h-5 w-5" /></button>
      </div>

      <p className="mt-1 flex items-center justify-between text-sm text-muted">
        <span className="font-bold text-ink">{dayItems.length === 0 ? "Nessun appuntamento" : `${dayItems.length} ${dayItems.length === 1 ? "appuntamento" : "appuntamenti"}`}</span>
        <span>{hours.length ? `Orario ${formatDayHours(hours)}` : "Giorno di chiusura"}</span>
      </p>

      {items === null ? (
        <div className="grid place-items-center py-16 text-plum"><Spinner className="h-7 w-7" /></div>
      ) : dayItems.length === 0 ? (
        <div className="mt-3 rounded-3xl border border-dashed border-ink/15 px-6 py-10 text-center">
          <p className="font-bold">Giornata libera</p>
          <p className="mt-1 text-sm text-muted">Tocca «Prenota» per fissare un appuntamento {day === today ? "oggi" : longDay(day)}.</p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2">
          {dayItems.map((a) => {
            const past = new Date(a.startsAt).getTime() + a.minutes * 60_000 < Date.now();
            return (
              <li key={a.id}>
                <button onClick={() => setDetail(a)} className={`card flex w-full items-stretch gap-3 p-3 text-left transition active:scale-[0.99] ${a.status === "done" ? "opacity-60" : ""}`}>
                  <span className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-2xl py-2 ${a.status === "done" ? "bg-open/10 text-open" : past ? "bg-gold-soft text-ink" : "bg-blush text-plum"}`}>
                    <span className="text-lg font-extrabold leading-none tabular-nums">{formatRomeTime(a.startsAt)}</span>
                    <span className="mt-1 text-[11px] font-bold opacity-70 tabular-nums">{endTime(a)}</span>
                  </span>
                  <span className="min-w-0 flex-1 py-0.5">
                    <span className="block truncate font-extrabold leading-tight">{a.customer.firstName} {a.customer.lastName}{a.dogName && <span className="font-bold text-muted"> · {a.dogName}</span>}</span>
                    <span className="mt-0.5 block truncate text-sm text-ink/80">{a.serviceName}</span>
                    {a.notes && <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted"><StickyNote className="h-3 w-3 shrink-0" />{a.notes}</span>}
                  </span>
                  <span className="flex shrink-0 flex-col items-end justify-center">
                    {a.status === "done" ? <span className="chip bg-open/10 text-open"><Check className="h-3 w-3" /> Fatto</span>
                      : past ? <span className="chip bg-gold-soft text-ink">Da chiudere</span>
                      : <ChevronRight className="h-5 w-5 text-muted" />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Prenota: sempre raggiungibile col pollice */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] z-30 flex justify-center px-4">
        <button className="btn-primary pointer-events-auto w-full max-w-md min-h-14 text-lg shadow-[0_14px_30px_-12px_rgba(113,75,143,.9)]" onClick={() => setBooking({})}>
          <CalendarPlus className="h-6 w-6" /> Prenota appuntamento
        </button>
      </div>

      {booking && (
        <BookingSheet key={booking.edit?.id ?? "new"} initialDay={day < today ? today : day} preset={booking.customer} edit={booking.edit}
          services={services} templates={templates} onClose={() => setBooking(null)}
          onSaved={(a) => { setDay(dayOf(a.startsAt)); load(); }} />
      )}
      {remOpen && <RemindersSheet items={soon} templates={templates} onClose={() => setRemOpen(false)} onChanged={load} />}
      {detail && (
        <DetailSheet a={detail} templates={templates} onClose={() => setDetail(null)} onChanged={load}
          onMove={() => { setBooking({ edit: detail }); setDetail(null); }} />
      )}
    </div>
  );
}

/** Messaggio dal modello, con i dati di QUESTO appuntamento */
function useMessage(templates: MessageTemplate[]) {
  const { settings } = useSettings();
  return (id: string, c: Person, a: { startsAt: string; serviceName: string; dogName?: string }) => {
    const t = templates.find((x) => x.id === id) ?? DEFAULT_TEMPLATES.find((x) => x.id === id)!;
    const ctx = {
      firstName: c.firstName, lastName: c.lastName, dogName: a.dogName || c.dogName, points: (c as Partial<CustomerDTO>).points ?? 0,
      stampsRequired: settings?.stampsRequired ?? 10, reward: settings?.rewardDescription ?? "", businessName: settings?.businessName ?? "",
      nextAppointmentAt: a.startsAt, service: a.serviceName,
    };
    return { title: renderTemplate(t.title, ctx), body: renderTemplate(t.text, ctx) };
  };
}

/** Da ricordare a mano: non l'ho ancora fatto e l'app non lo fa da sola per questo cliente */
const needsReminder = (a: AppointmentDTO) => !a.remindedAt && !a.autoReminder;
const markReminded = (a: AppointmentDTO) => api(`/api/admin/appointments/${a.id}`, { method: "PATCH", body: { reminded: true } });

function WaButton({ phone, msg, label, className = "", onSent }: { phone: string; msg: { title: string; body: string }; label: string; className?: string; onSent?: () => void }) {
  const text = waMessage(msg.title, msg.body);
  return (
    <a href={waLink(phone, text)} target="_blank" rel="noopener" className={`btn-wa w-full ${className}`}
      onClick={() => { copyText(text).then((ok) => ok && toast("Messaggio copiato: se WhatsApp non lo mostra intero, incollalo")); onSent?.(); }}>
      <WhatsAppIcon className="h-6 w-6" /> {label}
    </a>
  );
}

/* ───────────── Prenotazione guidata: cliente → servizio → giorno e ora ───────────── */

function BookingSheet({ initialDay, preset, edit, services, templates, onClose, onSaved }: {
  initialDay: string; preset?: Person; edit?: AppointmentDTO; services: Service[]; templates: MessageTemplate[];
  onClose: () => void; onSaved: (a: AppointmentDTO) => void;
}) {
  const { settings } = useSettings();
  const message = useMessage(templates);
  const [customer, setCustomer] = useState<Person | null>(edit?.customer ?? preset ?? null);
  const [service, setService] = useState<Service | null>(edit ? services.find((s) => s.id === edit.serviceId) ?? { id: edit.serviceId, name: edit.serviceName, minutes: edit.minutes, price: null } : null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(edit ? 3 : preset ? 2 : 1);
  const [day, setDay] = useState(edit ? dayOf(edit.startsAt) : initialDay);
  const [time, setTime] = useState(edit ? formatRomeTime(edit.startsAt) : "");
  const [notes, setNotes] = useState(edit?.notes ?? "");
  const [offsets, setOffsets] = useState<number[]>(() => { try { return JSON.parse(localStorage.getItem(REM_KEY) || "[1440,120]"); } catch { return [1440, 120]; } });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<AppointmentDTO | null>(null);
  const [notified, setNotified] = useState<"push" | "bell" | null>(null);
  const allDogs = customer?.dogs ?? [];
  const [picked, setPicked] = useState<string[]>(() => {
    const d = (edit?.customer ?? preset)?.dogs ?? [];
    const inEdit = edit ? d.filter((x) => edit.dogName.includes(x)) : [];
    return inEdit.length ? inEdit : d.slice(0, 1);
  });
  const apptDog = allDogs.length > 1 ? joinDogs(allDogs.filter((d) => picked.includes(d))) : customer?.dogName ?? "";

  async function confirm(force = false) {
    if (!customer || !service || !time) return;
    setBusy(true);
    const startsAt = romeWallTimeToDate(day, time).toISOString();
    try {
      const a = edit
        ? await api<AppointmentDTO>(`/api/admin/appointments/${edit.id}`, { method: "PATCH", body: { serviceId: service.id, startsAt, notes, dogName: apptDog, force } })
        : await api<AppointmentDTO>("/api/admin/appointments", { body: { customerId: customer.id, serviceId: service.id, startsAt, notes, dogName: apptDog, reminderOffsets: offsets, force } });
      localStorage.setItem(REM_KEY, JSON.stringify(offsets));
      setSaved(a); setStep(4); onSaved(a);
      // la stessa conferma finisce da sola nella tessera del cliente (e sul telefono, se ha le notifiche)
      const m = message(edit ? "spostato" : "conferma", a.customer, a);
      api<{ pushDelivered: number }>("/api/admin/notify", { body: { target: "selected", customerIds: [a.customer.id], title: m.title, body: m.body } })
        .then((r) => setNotified(r.pushDelivered ? "push" : "bell")).catch(() => {});
    } catch (e: any) {
      if (e.status === 409 && !force) {
        const who = (e.data?.conflicts as AppointmentDTO[] | undefined)?.map((c) => `${formatRomeTime(c.startsAt)} ${c.customer.firstName} (${c.serviceName})`).join(", ");
        if (window.confirm(`In questo orario c'è già: ${who ?? "un altro appuntamento"}.\nVuoi prenotare lo stesso?`)) { setBusy(false); return confirm(true); }
      } else toast(e.message, "err");
    } finally { setBusy(false); }
  }

  const title = step === 4 ? (edit ? "Appuntamento spostato" : "Appuntamento confermato") : edit ? "Sposta appuntamento" : "Nuovo appuntamento";
  return (
    <Sheet open onClose={onClose} title={title}>
      {step < 4 && (
        <ol className="mb-4 flex items-center gap-1.5 text-xs font-bold" aria-label="Passaggi">
          {([[1, "Cliente", customer && `${customer.firstName} ${customer.lastName}`], [2, "Servizio", service?.name], [3, "Giorno e ora", null]] as const).map(([n, label, value]) => (
            <li key={n} className="min-w-0 flex-1">
              <button disabled={n > step || (!!edit && n === 1)} onClick={() => setStep(n)}
                className={`w-full truncate rounded-xl px-2 py-2 text-left ${n === step ? "bg-plum text-cream" : n < step ? "bg-blush text-plum" : "bg-sand text-muted"}`}>
                <span className="block text-[11px] opacity-75">{n}. {label}</span>
                <span className="block truncate">{value || (n === step ? "Scegli" : "—")}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      {step === 1 && <PickCustomer onPick={(c) => { setCustomer(c); setPicked(c.dogs.slice(0, 1)); setStep(2); }} />}

      {step === 2 && allDogs.length > 1 && (
        <div className="mb-3">
          <p className="label">Per quale cane?</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Cane">
            {allDogs.map((d) => {
              const on = picked.includes(d);
              return (
                <button key={d} type="button" aria-pressed={on}
                  onClick={() => setPicked(on ? (picked.length > 1 ? picked.filter((x) => x !== d) : picked) : [...picked, d])}
                  className={`chip min-h-11 px-4 ${on ? "bg-plum text-cream" : "bg-sand text-ink/80"}`}>{on && <Check className="h-4 w-4" />}🐾 {d}</button>
              );
            })}
          </div>
        </div>
      )}
      {step === 2 && (
        <ul className="space-y-2 pb-2">
          {services.map((s) => (
            <li key={s.id}>
              <button onClick={() => { setService(s); setStep(3); }}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition active:scale-[0.99] ${service?.id === s.id ? "border-plum bg-blush" : "border-ink/10 bg-white"}`}>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold leading-tight">{s.name}</span>
                  <span className="mt-0.5 flex items-center gap-1 text-sm text-muted"><Clock className="h-3.5 w-3.5" /> {formatMinutes(s.minutes)}{s.price != null && <> · {s.price.toLocaleString("it-IT", { style: "currency", currency: "EUR" })}</>}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
              </button>
            </li>
          ))}
          <li className="pt-1 text-center text-xs text-muted">I servizi si modificano in Impostazioni → Servizi.</li>
        </ul>
      )}

      {step === 3 && service && customer && (
        <div className="space-y-4 pb-2">
          <PickSlot day={day} time={time} minutes={service.minutes} hours={settings?.hours ?? []} exceptId={edit?.id}
            onDay={(d) => { setDay(d); setTime(""); }} onTime={setTime} />

          {!edit && (
            <div>
              <p className="label">Promemoria automatico al cliente</p>
              <div className="flex flex-wrap gap-2">
                {REMINDER_OPTIONS.map((o) => {
                  const on = offsets.includes(o.minutes);
                  return (
                    <button key={o.minutes} type="button" aria-pressed={on} onClick={() => setOffsets(on ? offsets.filter((m) => m !== o.minutes) : [...offsets, o.minutes])}
                      className={`chip min-h-10 px-3.5 text-sm ${on ? "bg-plum text-cream" : "bg-sand text-ink/80"}`}>{on && <Check className="h-4 w-4" />}{o.label}</button>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <label className="label" htmlFor="bk-notes">Nota <span className="font-normal text-muted">(facoltativa)</span></label>
            <input id="bk-notes" className="field" maxLength={300} placeholder="Es. nodi sul pelo, porta il suo shampoo…" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="sticky bottom-0 -mx-5 border-t border-ink/5 bg-cream/95 px-5 pb-1 pt-3 backdrop-blur">
            <p className="mb-2 text-center text-sm">
              {time ? <><b>{customer.firstName}{apptDog && ` · ${apptDog}`}</b> — {service.name}<br /><b className="first-letter:uppercase">{longDay(day)} alle {time}</b></> : <span className="text-muted">Scegli un orario per confermare</span>}
            </p>
            <button className="btn-primary w-full min-h-14 text-lg" disabled={!time || busy} onClick={() => confirm()}>
              {busy ? <Spinner className="h-5 w-5" /> : <><Check className="h-6 w-6" /> {edit ? "Conferma spostamento" : "Conferma appuntamento"}</>}
            </button>
          </div>
        </div>
      )}

      {step === 4 && saved && (
        <div className="space-y-3 pb-3 text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-open text-white stamp-in"><Check className="h-9 w-9" strokeWidth={3} /></span>
          <div>
            <p className="font-display text-2xl leading-tight">{saved.customer.firstName}{saved.dogName && ` · ${saved.dogName}`}</p>
            <p className="text-ink/80">{saved.serviceName}</p>
            <p className="font-extrabold first-letter:uppercase">{longDay(dayOf(saved.startsAt))} alle {formatRomeTime(saved.startsAt)}</p>
          </div>
          {(() => {
            const msg = message(edit ? "spostato" : "conferma", saved.customer, saved);
            return (
              <>
                <p className="rounded-2xl bg-sand p-3 text-left text-sm"><b>{msg.title}</b><br />{msg.body}</p>
                <WaButton phone={saved.customer.phone} msg={msg} label={`Invia ${edit ? "avviso" : "conferma"} su WhatsApp`} className="min-h-14 text-lg" />
                <p className="text-sm text-muted">{notified === "push" ? "✓ Notifica già arrivata sul suo telefono." : notified === "bell" ? "✓ Conferma già messa nella campanella della sua tessera." : "Con WhatsApp sei sicura che lo legga."}</p>
              </>
            );
          })()}
          <button className="w-full py-3 font-bold text-muted" onClick={onClose}>Fatto, torna all'agenda</button>
        </div>
      )}
    </Sheet>
  );
}

function PickCustomer({ onPick }: { onPick: (c: Person) => void }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState<CustomerDTO[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ firstName: "", lastName: "", phone: "" });
  const [dogs, setDogs] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => api<CustomerDTO[]>(`/api/admin/customers?q=${encodeURIComponent(q)}`).then(setList).catch(() => setList([])), 200);
    return () => clearTimeout(t);
  }, [q]);

  if (adding) {
    return (
      <form className="space-y-3 pb-2" onSubmit={async (e) => {
        e.preventDefault(); setBusy(true);
        try { onPick(await api<CustomerDTO>("/api/admin/customers", { body: { ...f, dogs: cleanDogs(dogs) } })); }
        catch (err: any) { toast(err.message, "err"); } finally { setBusy(false); }
      }}>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="nc-fn">Nome</label><input id="nc-fn" className="field" required autoComplete="off" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></div>
          <div><label className="label" htmlFor="nc-ln">Cognome</label><input id="nc-ln" className="field" autoComplete="off" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></div>
        </div>
        <div><label className="label" htmlFor="nc-ph">Cellulare</label><input id="nc-ph" className="field" type="tel" inputMode="tel" required autoComplete="off" placeholder="333 123 4567" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
        <DogsField dogs={dogs} onChange={setDogs} id="nc-dog" />
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner className="h-5 w-5" /> : "Crea cliente e continua"}</button>
        <button type="button" className="w-full min-h-11 text-sm font-bold text-muted" onClick={() => setAdding(false)}>Torna alla ricerca</button>
      </form>
    );
  }
  return (
    <div className="pb-2">
      <div className="relative">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
        <input className="field pl-12" type="search" placeholder="Cerca per nome, cane o telefono" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca cliente" />
      </div>
      <button className="btn-ghost mt-2 w-full" onClick={() => { setF({ ...f, firstName: /\d{4,}/.test(q) ? "" : q, phone: /\d{4,}/.test(q) ? q : "" }); setAdding(true); }}>
        <UserPlus className="h-5 w-5" /> Nuovo cliente
      </button>
      {list === null ? <div className="grid place-items-center py-8 text-plum"><Spinner /></div> : list.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted">Nessun cliente trovato. Tocca «Nuovo cliente» per aggiungerlo.</p>
      ) : (
        <ul className="mt-2 divide-y divide-ink/5">
          {list.slice(0, 40).map((c) => (
            <li key={c.id}>
              <button className="flex w-full items-center gap-3 py-3 text-left" onClick={() => onPick(c)}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blush font-extrabold text-plum">{c.firstName[0]}{c.lastName[0] ?? ""}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-bold">{c.firstName} {c.lastName}{c.dogName && <span className="font-normal text-muted"> · {c.dogName}</span>}</span>
                  <span className="block text-sm text-muted tabular-nums">{formatPhone(c.phone)}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PickSlot({ day, time, minutes, hours, exceptId, onDay, onTime }: {
  day: string; time: string; minutes: number; hours: TimeSlot[][]; exceptId?: number; onDay: (d: string) => void; onTime: (t: string) => void;
}) {
  const today = todayKey();
  const [taken, setTaken] = useState<AppointmentDTO[]>([]);
  const strip = useRef<HTMLDivElement>(null);
  const days = useMemo(() => Array.from({ length: 28 }, (_, i) => addDays(today, i)), [today]);
  useEffect(() => {
    let live = true;
    api<AppointmentDTO[]>(`/api/admin/appointments?from=${day}&to=${day}`)
      .then((r) => live && setTaken(r.filter((a) => a.status === "booked" && a.id !== exceptId))).catch(() => {});
    return () => { live = false; };
  }, [day, exceptId]);
  useEffect(() => { strip.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: "center", block: "nearest" }); }, []);

  const open = hours[weekdayIndex(day)] ?? [];
  const ranges = open.length ? open : [{ open: "09:00", close: "18:00" }];
  const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  const pad = (n: number) => String(n).padStart(2, "0");
  const nowMin = day === today ? romeParts().hour * 60 + romeParts().minute : -1;
  const slots: { t: string; busy: boolean }[] = [];
  for (const r of ranges) {
    for (let m = toMin(r.open); m + 15 <= toMin(r.close); m += 30) {
      if (m <= nowMin) continue;
      const t = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
      const s = romeWallTimeToDate(day, t).getTime(), e = s + minutes * 60_000;
      slots.push({ t, busy: taken.some((a) => { const as = new Date(a.startsAt).getTime(); return as < e && as + a.minutes * 60_000 > s; }) });
    }
  }

  return (
    <div className="space-y-3">
      <div ref={strip} className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="Giorno">
        {days.map((k) => {
          const sel = k === day, closed = !(hours[weekdayIndex(k)]?.length);
          return (
            <button key={k} type="button" aria-pressed={sel} onClick={() => onDay(k)}
              className={`flex w-[58px] shrink-0 flex-col items-center rounded-2xl border py-2 ${sel ? "border-plum bg-plum text-cream" : closed ? "border-ink/5 bg-sand/60 text-muted" : "border-ink/10 bg-white"}`}>
              <span className="text-[11px] font-bold opacity-80">{k === today ? "Oggi" : WD[weekdayIndex(k)]}</span>
              <span className="text-lg font-extrabold leading-tight tabular-nums">{utc(k).getUTCDate()}</span>
              <span className="text-[11px] font-bold opacity-70">{closed ? "chiuso" : fmtDay(k, { month: "short" })}</span>
            </button>
          );
        })}
      </div>
      <p className="text-sm font-bold first-letter:uppercase">{longDay(day)}{!open.length && <span className="font-normal text-muted"> · giorno di chiusura</span>}</p>
      {slots.length === 0 ? <p className="rounded-2xl bg-sand/70 p-4 text-center text-sm text-muted">Nessun orario disponibile in questa giornata: scegli un altro giorno o inserisci un orario qui sotto.</p> : (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Orario">
          {slots.map(({ t, busy }) => (
            <button key={t} type="button" aria-pressed={time === t} onClick={() => onTime(t)}
              className={`rounded-xl border py-2.5 text-center font-extrabold tabular-nums transition ${time === t ? "border-plum bg-plum text-cream" : busy ? "border-ink/5 bg-sand/70 text-muted line-through decoration-1" : "border-ink/10 bg-white"}`}>
              {t}{busy && <span className="block text-[11px] font-bold no-underline">occupato</span>}
            </button>
          ))}
        </div>
      )}
      <label className="flex items-center justify-between gap-3 rounded-2xl bg-sand/60 px-4 py-2 text-sm font-bold">
        Altro orario
        <input type="time" step={300} className="field w-32 min-h-10" value={time} onChange={(e) => onTime(e.target.value)} />
      </label>
    </div>
  );
}

/* ───────────── Promemoria di oggi e domani ───────────── */

function RemindersSheet({ items, templates, onClose, onChanged }: { items: AppointmentDTO[]; templates: MessageTemplate[]; onClose: () => void; onChanged: () => void }) {
  const message = useMessage(templates);
  const today = todayKey();
  const groups = [["Oggi", items.filter((a) => dayOf(a.startsAt) === today)], ["Domani", items.filter((a) => dayOf(a.startsAt) !== today)]] as const;
  return (
    <Sheet open onClose={onClose} title="Promemoria">
      <div className="space-y-4 pb-3">
        <p className="text-sm text-muted">Chi ha l'app con le notifiche attive riceve il promemoria da solo. Agli altri lo mandi tu con un tocco: il messaggio è già scritto.</p>
        {groups.map(([label, list]) => list.length > 0 && (
          <section key={label}>
            <h3 className="label">{label}</h3>
            <ul className="space-y-2">
              {list.map((a) => (
                <li key={a.id} className="rounded-2xl border border-ink/10 bg-white p-3">
                  <div className="flex items-baseline gap-2">
                    <span className="font-extrabold tabular-nums text-plum">{formatRomeTime(a.startsAt)}</span>
                    <span className="min-w-0 flex-1 truncate font-bold">{a.customer.firstName} {a.customer.lastName}{a.dogName && <span className="font-normal text-muted"> · {a.dogName}</span>}</span>
                  </div>
                  <p className="text-sm text-muted">{a.serviceName}</p>
                  {a.remindedAt ? (
                    <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-open"><Check className="h-4 w-4" /> Promemoria mandato</p>
                  ) : (
                    <>
                      {a.autoReminder && <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-open"><BellRing className="h-4 w-4" /> Notifica automatica attiva</p>}
                      <WaButton phone={a.customer.phone} msg={message("promemoria", a.customer, a)} label={a.autoReminder ? "Ricorda anche su WhatsApp" : "Ricorda su WhatsApp"}
                        className={`mt-2 ${a.autoReminder ? "!bg-white !text-ink border border-ink/10" : ""}`} onSent={() => markReminded(a).then(onChanged).catch(() => {})} />
                    </>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-xs text-muted">Quando partono le notifiche automatiche lo scegli alla prenotazione (es. il giorno prima e 2 ore prima). Il testo si cambia in Altro → Messaggi pronti → «Promemoria appuntamento».</p>
      </div>
    </Sheet>
  );
}

/* ───────────── Dettaglio appuntamento ───────────── */

function DetailSheet({ a, templates, onClose, onChanged, onMove }: {
  a: AppointmentDTO; templates: MessageTemplate[]; onClose: () => void; onChanged: () => void; onMove: () => void;
}) {
  const message = useMessage(templates);
  const [busy, setBusy] = useState(false);
  const [stamp, setStamp] = useState(true);
  const upcoming = new Date(a.startsAt) > new Date();

  async function setStatus(status: "done" | "cancelled" | "booked") {
    setBusy(true);
    try {
      await api(`/api/admin/appointments/${a.id}`, { method: "PATCH", body: { status } });
      if (status === "done" && stamp) await api(`/api/admin/customers/${a.customerId}/points`, { body: { action: "add" } });
      toast(status === "done" ? (stamp ? "Fatto: +1 timbro ✓" : "Segnato come fatto ✓") : status === "cancelled" ? "Appuntamento annullato" : "Appuntamento ripristinato");
      onChanged(); onClose();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <Sheet open onClose={onClose} title={`${formatRomeTime(a.startsAt)} – ${endTime(a)}`}>
      <div className="space-y-3 pb-2">
        <div className="rounded-3xl bg-plum p-4 text-cream">
          <p className="font-display text-2xl leading-tight">{a.customer.firstName} {a.customer.lastName}</p>
          {a.dogName && <p className="font-bold text-cream/85">🐾 {a.dogName}</p>}
          <p className="mt-2 font-bold">{a.serviceName} · {formatMinutes(a.minutes)}</p>
          <p className="text-sm text-cream/85 first-letter:uppercase">{longDay(dayOf(a.startsAt))}</p>
          {a.notes && <p className="mt-2 rounded-xl bg-white/10 p-2 text-sm">{a.notes}</p>}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <a className="btn-ghost" href={`tel:${a.customer.phone}`}><Phone className="h-5 w-5" /> Chiama</a>
          <Link className="btn-ghost" href={`/cliente/${a.customerId}`}><UserRound className="h-5 w-5" /> Scheda</Link>
        </div>
        {a.status === "booked" && upcoming && (
          <div>
            <WaButton phone={a.customer.phone} msg={message("promemoria", a.customer, a)} label={a.remindedAt ? "Ricorda di nuovo su WhatsApp" : "Ricorda su WhatsApp"}
              onSent={() => markReminded(a).then(onChanged).catch(() => {})} />
            <p className="mt-1.5 text-center text-xs text-muted">
              {a.remindedAt ? `✓ Promemoria mandato ${formatRomeDateTime(a.remindedAt)}` : a.autoReminder ? "🔔 Riceve da solo la notifica di promemoria sul telefono." : "Non ha le notifiche attive: il promemoria va mandato da qui."}
            </p>
          </div>
        )}

        {a.status === "booked" ? (
          <>
            <div className="rounded-2xl border border-ink/10 p-3">
              <label className="flex items-center gap-3 text-sm font-bold">
                <input type="checkbox" className="h-5 w-5 accent-plum" checked={stamp} onChange={(e) => setStamp(e.target.checked)} />
                Aggiungi 1 timbro alla tessera
              </label>
              <button className="btn mt-3 w-full bg-open text-white" disabled={busy} onClick={() => setStatus("done")}><Check className="h-5 w-5" /> Segna come fatto</button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button className="btn-ghost" disabled={busy} onClick={onMove}><Clock className="h-5 w-5" /> Sposta</button>
              <button className="btn-ghost text-closed" disabled={busy} onClick={() => window.confirm(`Annullare l'appuntamento di ${a.customer.firstName}?`) && setStatus("cancelled")}><X className="h-5 w-5" /> Annulla</button>
            </div>
          </>
        ) : (
          <button className="btn-ghost w-full" disabled={busy} onClick={() => setStatus("booked")}>Riporta a «prenotato»</button>
        )}
      </div>
    </Sheet>
  );
}
