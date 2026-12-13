import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import type { Service } from "@shared/agenda";
import { Spinner, toast } from "@/components/ui";

const DURATIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const label = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}` : ""}`);

/** Servizi prenotabili in agenda: nome, durata (decide gli orari liberi) e prezzo facoltativo. */
export function ServicesEditor({ services, onSaved }: { services: Service[]; onSaved: (s: Service[]) => void }) {
  const [list, setList] = useState(services);
  const [busy, setBusy] = useState(false);
  const dirty = JSON.stringify(list) !== JSON.stringify(services);
  const update = (i: number, v: Partial<Service>) => setList(list.map((s, j) => (j === i ? { ...s, ...v } : s)));

  async function save() {
    if (list.some((s) => !s.name.trim())) return toast("Scrivi il nome di ogni servizio.", "err");
    setBusy(true);
    try {
      const r = await api<{ services: Service[] }>("/api/admin/settings", { method: "PUT", body: { services: list } });
      setList(r.services); onSaved(r.services);
      toast("Servizi salvati ✓");
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <section className="card p-5 space-y-3">
      <div>
        <h2 className="font-display text-lg font-semibold">Servizi</h2>
        <p className="mt-1 text-sm text-muted">Sono quelli che scegli quando prenoti in Agenda. La durata serve a capire quali orari restano liberi.</p>
      </div>
      <ul className="space-y-2">
        {list.map((s, i) => (
          <li key={s.id} className="space-y-2 rounded-2xl border border-ink/10 p-3">
            <div className="flex gap-2">
              <input className="field" maxLength={60} aria-label="Nome del servizio" placeholder="Nome del servizio" value={s.name} onChange={(e) => update(i, { name: e.target.value })} />
              {list.length > 1 && (
                <button type="button" aria-label={`Elimina ${s.name}`} onClick={() => confirm(`Eliminare «${s.name}»?`) && setList(list.filter((_, j) => j !== i))}
                  className="grid h-[52px] w-12 shrink-0 place-items-center rounded-2xl text-closed"><Trash2 className="h-5 w-5" /></button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="min-w-0 text-xs font-bold text-muted">Durata
                <select className="field mt-1 text-base text-ink" value={s.minutes} onChange={(e) => update(i, { minutes: Number(e.target.value) })}>
                  {[...new Set([...DURATIONS, s.minutes])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{label(m)}</option>)}
                </select>
              </label>
              <label className="min-w-0 text-xs font-bold text-muted">Prezzo € (facoltativo)
                <input className="field mt-1 min-w-0 text-base text-ink" type="number" inputMode="decimal" min={0} step="0.5" placeholder="—" value={s.price ?? ""}
                  onChange={(e) => update(i, { price: e.target.value === "" ? null : Number(e.target.value) })} />
              </label>
            </div>
          </li>
        ))}
      </ul>
      {list.length < 40 && (
        <button type="button" className="btn-ghost w-full" onClick={() => setList([...list, { id: `s${Date.now().toString(36)}`, name: "", minutes: 60, price: null }])}>
          <Plus className="h-4 w-4" /> Aggiungi servizio
        </button>
      )}
      {dirty && <button className="btn-primary w-full" disabled={busy} onClick={save}>{busy ? <Spinner className="h-5 w-5" /> : "Salva servizi"}</button>}
    </section>
  );
}
