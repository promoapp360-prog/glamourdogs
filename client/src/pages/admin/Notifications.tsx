import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Play, RefreshCw, Send, Zap } from "lucide-react";
import { api, type CustomerDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { copyText, waLink, waMessage } from "@/lib/format";
import { RULE_IDS, RULE_META, TEMPLATE_VARS, type RuleConfig, type RuleId, type RulesConfig } from "@shared/rules";
import { Spinner, toast } from "@/components/ui";
import { WhatsAppIcon } from "@/components/icons";
import { ChannelBadge } from "./shared";

interface AdminSettings { rules: RulesConfig; cronConfigured: boolean; [k: string]: unknown }
interface Match { customer: CustomerDTO; alreadySent: boolean; hasPush: boolean; title: string; message: string }
interface SendRes { inApp: number; pushDelivered: number; pushFailed: number }

const resultText = (r: SendRes) =>
  `Inviato a ${r.inApp} ${r.inApp === 1 ? "cliente" : "clienti"} · ${r.pushDelivered} push consegnate${r.pushFailed ? ` · ${r.pushFailed} non riuscite` : ""}`;

/** Inserisce una variabile nel punto del cursore */
export function VarChips({ onPick }: { onPick: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="Variabili disponibili">
      {TEMPLATE_VARS.map((v) => (
        <button key={v} type="button" onClick={() => onPick(v)} className="chip bg-sand text-ink/80 hover:bg-blush font-mono">{v}</button>
      ))}
    </div>
  );
}

export function useInsert(value: string, set: (v: string) => void) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const insert = (v: string) => {
    const el = ref.current;
    if (!el) return set(value + v);
    const s = el.selectionStart ?? value.length, e = el.selectionEnd ?? value.length;
    set(value.slice(0, s) + v + value.slice(e));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(s + v.length, s + v.length); });
  };
  return { ref, insert };
}

export default function Notifications() {
  const [cfg, setCfg] = useState<AdminSettings | null>(null);
  const [running, setRunning] = useState(false);
  const load = useCallback(() => api<AdminSettings>("/api/admin/settings").then(setCfg).catch((e) => toast(e.message, "err")), []);
  useEffect(() => { load(); }, [load]);

  if (!cfg) return <div className="grid py-24 place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;

  return (
    <div className="px-4 pt-4 space-y-6">
      <ManualComposer />

      <section className="space-y-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Regole smart</h2>
            <p className="text-sm text-muted">Filtri automatici: scegli se inviare tu o lasciar fare all'app.</p>
          </div>
          <button className="btn-ghost min-h-11 px-3 text-sm whitespace-nowrap shrink-0" disabled={running} onClick={async () => {
            setRunning(true);
            try {
              const r = await api<{ sent: Record<string, number> }>("/api/admin/rules/run", { body: {} });
              const n = Object.values(r.sent).reduce((a, b) => a + b, 0);
              toast(Object.keys(r.sent).length ? `Regole automatiche eseguite: ${n} nuovi avvisi` : "Nessuna regola in modalità automatica");
            } catch (e: any) { toast(e.message, "err"); } finally { setRunning(false); }
          }}>{running ? <Spinner className="h-4 w-4" /> : <Play className="h-4 w-4" />} Esegui ora</button>
        </div>
        {RULE_IDS.map((id) => (
          <RuleCard key={id} id={id} rules={cfg.rules} onSaved={(rules) => setCfg({ ...cfg, rules })} />
        ))}
        <p className="rounded-2xl bg-sand/70 p-3 text-xs text-muted leading-relaxed">
          In modalità <b>automatica</b> l'app controlla le regole ogni 10 minuti e avvisa ogni cliente una sola volta per lo stesso evento
          (stesso appuntamento, stessa assenza, stesso ciclo di tessera).
          {!cfg.cronConfigured && " Se il servizio va in pausa quando nessuno lo usa, imposta CRON_SECRET e un richiamo esterno (vedi README)."}
        </p>
      </section>
    </div>
  );
}

function ManualComposer() {
  const { settings } = useSettings();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState<"all" | "selected">("all");
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const { ref, insert } = useInsert(body, setBody);

  useEffect(() => {
    if (target === "selected" && customers.length === 0) api<CustomerDTO[]>("/api/admin/customers").then(setCustomers).catch(() => {});
  }, [target, customers.length]);

  const filtered = useMemo(() => {
    const s = q.toLowerCase();
    return customers.filter((c) => `${c.firstName} ${c.lastName} ${c.dogName} ${c.phone}`.toLowerCase().includes(s));
  }, [customers, q]);

  async function send() {
    const n = target === "all" ? "tutti i clienti" : `${selected.size} clienti`;
    if (!confirm(`Inviare l'avviso a ${n}?`)) return;
    setBusy(true);
    try {
      const r = await api<SendRes>("/api/admin/notify", { body: { target, customerIds: [...selected], title, body } });
      toast(resultText(r));
      setTitle(""); setBody(""); setSelected(new Set());
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <section className="card p-5 space-y-3">
      <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><Send className="h-5 w-5 text-plum" /> Invia un avviso</h2>
      <div className="flex rounded-2xl bg-sand p-1 text-sm font-bold">
        {([["all", "Tutti i clienti"], ["selected", "Scegli clienti"]] as const).map(([v, l]) => (
          <button key={v} type="button" onClick={() => setTarget(v)} aria-pressed={target === v}
            className={`flex-1 rounded-xl min-h-11 ${target === v ? "bg-white text-plum shadow-sm" : "text-muted"}`}>{l}</button>
        ))}
      </div>
      {target === "selected" && (
        <div className="rounded-2xl border border-ink/10 p-2">
          <input className="field min-h-11" placeholder="Filtra clienti" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filtra clienti" />
          <ul className="mt-2 max-h-56 overflow-y-auto">
            {filtered.map((c) => (
              <li key={c.id}>
                <label className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-sand/60 cursor-pointer">
                  <input type="checkbox" className="h-5 w-5 accent-plum" checked={selected.has(c.id)} onChange={(e) => {
                    const s = new Set(selected); e.target.checked ? s.add(c.id) : s.delete(c.id); setSelected(s);
                  }} />
                  <span className="flex-1 text-sm"><b>{c.firstName} {c.lastName}</b>{c.dogName && ` · ${c.dogName}`}</span>
                  {c.hasPush && <span className="h-2 w-2 rounded-full bg-open" title="Push attive" />}
                </label>
              </li>
            ))}
          </ul>
          <p className="px-2 pt-1 text-xs text-muted">{selected.size} selezionati</p>
        </div>
      )}
      <div><label className="label" htmlFor="mc-title">Titolo</label>
        <input id="mc-title" className="field" placeholder="Es. Novità in negozio!" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} /></div>
      <div><label className="label" htmlFor="mc-body">Messaggio</label>
        <textarea id="mc-body" ref={ref} rows={3} className="field py-3" placeholder={`Ciao {nome}, questo mese da ${settings?.businessName ?? "noi"}...`} value={body} onChange={(e) => setBody(e.target.value)} maxLength={500} /></div>
      <VarChips onPick={insert} />
      <button className="btn-primary w-full" disabled={busy || !title.trim() || !body.trim() || (target === "selected" && selected.size === 0)} onClick={send}>
        {busy ? <Spinner className="h-5 w-5" /> : <><Send className="h-5 w-5" /> Invia push + campanella</>}
      </button>
    </section>
  );
}

function RuleCard({ id, rules, onSaved }: { id: RuleId; rules: RulesConfig; onSaved: (r: RulesConfig) => void }) {
  const meta = RULE_META[id];
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<RuleConfig>(rules[id]);
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const { ref, insert } = useInsert(draft.text, (text) => setDraft({ ...draft, text }));
  const dirty = JSON.stringify(draft) !== JSON.stringify(rules[id]);

  const loadMatches = useCallback(async () => {
    const m = await api<Match[]>(`/api/admin/rules/${id}/matches`);
    setMatches(m);
    setSelected(new Set(m.filter((x) => !x.alreadySent).map((x) => x.customer.id)));
  }, [id]);
  useEffect(() => { loadMatches().catch(() => setMatches([])); }, [loadMatches]);

  async function save(next = draft) {
    setBusy("save");
    try {
      const r = await api<{ rules: RulesConfig }>("/api/admin/settings", { method: "PUT", body: { rules: { ...rules, [id]: next } } });
      onSaved(r.rules);
      toast("Regola salvata ✓");
      await loadMatches();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(null); }
  }

  async function sendSelected() {
    setBusy("send");
    try {
      const r = await api<SendRes>(`/api/admin/rules/${id}/send`, { body: { customerIds: [...selected] } });
      toast(resultText(r));
      await loadMatches();
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(null); }
  }

  const pending = matches?.filter((m) => !m.alreadySent).length ?? 0;

  return (
    <article className="card overflow-hidden">
      <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${rules[id].auto ? "bg-gold text-white" : "bg-blush text-plum"}`}>
          {rules[id].auto ? <Zap className="h-5 w-5" /> : <span className="font-display text-lg font-semibold">{matches?.length ?? "·"}</span>}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block font-bold leading-tight">{meta.name}</span>
          <span className="block text-sm text-muted">
            {rules[id].auto ? "Automatica" : "Manuale"} · {matches === null ? "…" : `${matches.length} ${matches.length === 1 ? "cliente" : "clienti"}${pending ? `, ${pending} da avvisare` : ""}`}
          </span>
        </span>
        <ChevronDown className={`h-5 w-5 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-ink/5 p-4">
          <p className="text-sm text-muted">{meta.description}</p>

          <div className="flex rounded-2xl bg-sand p-1 text-sm font-bold" role="radiogroup" aria-label="Modalità">
            {([[false, "Manuale assistita"], [true, "Automatica"]] as const).map(([v, l]) => (
              <button key={l} role="radio" aria-checked={draft.auto === v} onClick={() => setDraft({ ...draft, auto: v })}
                className={`flex-1 rounded-xl min-h-11 ${draft.auto === v ? "bg-white text-plum shadow-sm" : "text-muted"}`}>{l}</button>
            ))}
          </div>

          {meta.paramLabel && (
            <div>
              <label className="label" htmlFor={`p-${id}`}>{meta.paramLabel}</label>
              <input id={`p-${id}`} type="number" inputMode="numeric" min={meta.paramMin} max={meta.paramMax} className="field w-32"
                value={draft.param} onChange={(e) => setDraft({ ...draft, param: Number(e.target.value) || 0 })} />
            </div>
          )}
          <div><label className="label" htmlFor={`t-${id}`}>Titolo notifica</label>
            <input id={`t-${id}`} className="field" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} maxLength={80} /></div>
          <div><label className="label" htmlFor={`x-${id}`}>Testo del messaggio</label>
            <textarea id={`x-${id}`} ref={ref} rows={3} className="field py-3" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} maxLength={500} /></div>
          <VarChips onPick={insert} />
          {dirty && <button className="btn-primary w-full" disabled={busy === "save"} onClick={() => save()}>{busy === "save" ? <Spinner className="h-5 w-5" /> : "Salva regola"}</button>}

          <div className="flex items-center justify-between pt-2">
            <h3 className="font-bold">Clienti filtrati</h3>
            <button className="grid h-10 w-10 place-items-center rounded-xl hover:bg-sand" onClick={() => loadMatches()} aria-label="Aggiorna elenco"><RefreshCw className="h-4 w-4" /></button>
          </div>
          {matches === null ? <Spinner /> : matches.length === 0 ? (
            <p className="rounded-2xl bg-sand/60 p-4 text-center text-sm text-muted">Nessun cliente corrisponde a questa regola in questo momento.</p>
          ) : (
            <>
              <ul className="space-y-2">
                {matches.map((m) => (
                  <li key={m.customer.id} className="rounded-2xl border border-ink/10 p-3">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" className="mt-1 h-5 w-5 accent-plum" checked={selected.has(m.customer.id)} onChange={(e) => {
                        const s = new Set(selected); e.target.checked ? s.add(m.customer.id) : s.delete(m.customer.id); setSelected(s);
                      }} />
                      <span className="flex-1 min-w-0">
                        <span className="block font-bold">{m.customer.firstName} {m.customer.lastName}{m.customer.dogName && <span className="font-normal text-muted"> · {m.customer.dogName}</span>}</span>
                        <span className="mt-0.5 block text-sm text-ink/75 leading-snug">{m.message}</span>
                        <span className="mt-1.5 flex flex-wrap gap-1.5">
                          <ChannelBadge hasPush={m.hasPush} />
                          {m.alreadySent && <span className="chip bg-ink/5 text-muted">Già avvisato</span>}
                        </span>
                      </span>
                    </label>
                    <a href={waLink(m.customer.phone, waMessage(m.title, m.message))} target="_blank" rel="noopener" className="btn-wa mt-2 min-h-11 w-full text-sm" onClick={() => copyText(waMessage(m.title, m.message))}>
                      <WhatsAppIcon className="h-4 w-4" /> Invia su WhatsApp
                    </a>
                  </li>
                ))}
              </ul>
              <button className="btn-primary w-full" disabled={busy === "send" || selected.size === 0} onClick={sendSelected}>
                {busy === "send" ? <Spinner className="h-5 w-5" /> : <><Send className="h-5 w-5" /> Invia push + campanella a {selected.size}</>}
              </button>
            </>
          )}
        </div>
      )}
    </article>
  );
}
