import { useState } from "react";
import { BellRing, Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { RULE_META, type MessageTemplate, type RuleConfig, type RulesConfig } from "@shared/rules";
import { Spinner, toast } from "@/components/ui";
import { VarChips, useInsert } from "./Notifications";

/** Impostazioni → testi dei promemoria appuntamento (regole automatiche) */
export function AppointmentReminders({ rules, onSaved }: { rules: RulesConfig; onSaved: (r: RulesConfig) => void }) {
  const [draft, setDraft] = useState({ dayBefore: rules.dayBefore, hoursBefore: rules.hoursBefore });
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify({ dayBefore: rules.dayBefore, hoursBefore: rules.hoursBefore });

  async function save() {
    setBusy(true);
    try {
      const r = await api<{ rules: RulesConfig }>("/api/admin/settings", { method: "PUT", body: { rules: { ...rules, ...draft } } });
      onSaved(r.rules);
      toast("Promemoria salvati ✓");
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <section className="card p-5 space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold">Promemoria appuntamenti</h2>
        <p className="mt-1 text-sm text-muted">
          Partono per ogni cliente a cui hai fissato un appuntamento nella sua scheda. In modalità <b>Automatica</b> li invia
          l'app da sola (una volta per appuntamento); in <b>Manuale</b> li trovi pronti in <b>Notifiche</b>.
        </p>
      </div>
      {(["dayBefore", "hoursBefore"] as const).map((id) => (
        <RuleEditor key={id} id={id} value={draft[id]} onChange={(v) => setDraft({ ...draft, [id]: v })} />
      ))}
      {dirty && <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? <Spinner className="h-5 w-5" /> : "Salva promemoria"}</button>}
    </section>
  );
}

function RuleEditor({ id, value, onChange }: { id: "dayBefore" | "hoursBefore"; value: RuleConfig; onChange: (v: RuleConfig) => void }) {
  const meta = RULE_META[id];
  const { ref, insert } = useInsert(value.text, (text) => onChange({ ...value, text }));
  return (
    <div className="space-y-3 rounded-2xl border border-ink/10 p-4">
      <div className="flex items-center gap-2">
        <BellRing className="h-5 w-5 text-plum" aria-hidden />
        <h3 className="font-bold">{meta.name}</h3>
      </div>
      <div className="flex rounded-2xl bg-sand p-1 text-sm font-bold" role="radiogroup" aria-label={`Modalità ${meta.name}`}>
        {([[false, "Manuale"], [true, "Automatica"]] as const).map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={value.auto === v} onClick={() => onChange({ ...value, auto: v })}
            className={`flex-1 rounded-xl min-h-11 ${value.auto === v ? "bg-white text-plum shadow-sm" : "text-muted"}`}>{l}</button>
        ))}
      </div>
      {meta.paramLabel && (
        <div>
          <label className="label" htmlFor={`rp-${id}`}>{meta.paramLabel}</label>
          <input id={`rp-${id}`} type="number" inputMode="numeric" min={meta.paramMin} max={meta.paramMax} className="field w-32"
            value={value.param} onChange={(e) => onChange({ ...value, param: Number(e.target.value) || 0 })} />
        </div>
      )}
      <div><label className="label" htmlFor={`rt-${id}`}>Titolo</label>
        <input id={`rt-${id}`} className="field" maxLength={80} value={value.title} onChange={(e) => onChange({ ...value, title: e.target.value })} /></div>
      <div><label className="label" htmlFor={`rx-${id}`}>Messaggio</label>
        <textarea id={`rx-${id}`} ref={ref} rows={3} maxLength={500} className="field py-3" value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} /></div>
      <VarChips onPick={insert} />
    </div>
  );
}

/** Impostazioni → messaggi pronti usati nella scheda cliente (conferma appuntamento, cane pronto…) */
export function TemplatesEditor({ templates, onSaved }: { templates: MessageTemplate[]; onSaved: (t: MessageTemplate[]) => void }) {
  const [list, setList] = useState(templates);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(list) !== JSON.stringify(templates);
  const update = (i: number, v: MessageTemplate) => setList(list.map((t, j) => (j === i ? v : t)));

  async function save() {
    if (list.some((t) => !t.label.trim() || !t.title.trim() || !t.text.trim())) return toast("Compila nome, titolo e testo di ogni messaggio.", "err");
    setBusy(true);
    try {
      const r = await api<{ templates: MessageTemplate[] }>("/api/admin/settings", { method: "PUT", body: { templates: list } });
      onSaved(r.templates);
      setList(r.templates);
      toast("Messaggi salvati ✓");
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <section className="card p-5 space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold">Messaggi pronti</h2>
        <p className="mt-1 text-sm text-muted">
          Li scegli con un tocco quando mandi un avviso a un cliente dalla sua scheda. Il messaggio <b>«Conferma appuntamento»</b>
          viene proposto ogni volta che fissi un appuntamento.
        </p>
      </div>
      {list.map((t, i) => <TemplateRow key={t.id} t={t} onChange={(v) => update(i, v)} onRemove={() => setList(list.filter((_, j) => j !== i))} />)}
      {list.length < 20 && (
        <button type="button" className="btn-ghost w-full" onClick={() => setList([...list, { id: `m${Date.now().toString(36)}`, label: "Nuovo messaggio", title: "", text: "Ciao {nome}, " }])}>
          <Plus className="h-4 w-4" /> Aggiungi messaggio
        </button>
      )}
      {dirty && <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? <Spinner className="h-5 w-5" /> : "Salva messaggi"}</button>}
    </section>
  );
}

function TemplateRow({ t, onChange, onRemove }: { t: MessageTemplate; onChange: (v: MessageTemplate) => void; onRemove: () => void }) {
  const { ref, insert } = useInsert(t.text, (text) => onChange({ ...t, text }));
  const locked = t.id === "conferma";
  return (
    <div className="space-y-3 rounded-2xl border border-ink/10 p-4">
      <div className="flex items-end gap-2">
        <div className="flex-1"><label className="label" htmlFor={`tl-${t.id}`}>Nome del pulsante</label>
          <input id={`tl-${t.id}`} className="field" maxLength={40} value={t.label} onChange={(e) => onChange({ ...t, label: e.target.value })} /></div>
        {!locked && (
          <button type="button" onClick={() => confirm(`Eliminare il messaggio «${t.label}»?`) && onRemove()}
            className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-closed hover:bg-closed/10" aria-label={`Elimina ${t.label}`}><Trash2 className="h-5 w-5" /></button>
        )}
      </div>
      <div><label className="label" htmlFor={`tt-${t.id}`}>Titolo</label>
        <input id={`tt-${t.id}`} className="field" maxLength={80} value={t.title} onChange={(e) => onChange({ ...t, title: e.target.value })} /></div>
      <div><label className="label" htmlFor={`tx-${t.id}`}>Messaggio</label>
        <textarea id={`tx-${t.id}`} ref={ref} rows={3} maxLength={500} className="field py-3" value={t.text} onChange={(e) => onChange({ ...t, text: e.target.value })} /></div>
      <VarChips onPick={insert} />
    </div>
  );
}
