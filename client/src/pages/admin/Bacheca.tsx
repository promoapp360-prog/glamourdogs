import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Megaphone, Pencil, Plus, Send, Trash2 } from "lucide-react";
import type { AnnouncementDTO } from "@shared/api";
import { TEMPLATE_VARS } from "@shared/rules";
import { formatRomeDate, romeParts } from "@shared/hours";
import { api } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { AnnouncementCard, TONES } from "@/components/Announcements";
import { Sheet, Spinner, toast } from "@/components/ui";

type Draft = Omit<AnnouncementDTO, "id" | "createdAt"> & { id?: number };
const SAMPLE = { id: 0, firstName: "Giulia", lastName: "", dogName: "Birba", dogs: ["Birba"], phone: "", points: 7, rewardsRedeemed: 0, lastVisitAt: null, nextAppointmentAt: null, qrToken: "", createdAt: "" };
const EMPTY: Draft = { title: "", body: "", tone: "viola", showWhatsapp: false, active: true, startsOn: null, endsOn: null, sortOrder: 0 };

function status(a: AnnouncementDTO): { label: string; cls: string } {
  const today = romeParts().dateKey;
  if (!a.active) return { label: "Nascosto", cls: "bg-ink/5 text-muted" };
  if (a.startsOn && a.startsOn > today) return { label: `Dal ${formatRomeDate(a.startsOn + "T12:00:00Z")}`, cls: "bg-gold-soft text-ink" };
  if (a.endsOn && a.endsOn < today) return { label: "Scaduto", cls: "bg-closed/10 text-closed" };
  return { label: a.endsOn ? `Visibile fino al ${formatRomeDate(a.endsOn + "T12:00:00Z")}` : "Visibile ora", cls: "bg-open/12 text-open" };
}

export default function Bacheca() {
  const { settings } = useSettings();
  const [list, setList] = useState<AnnouncementDTO[] | null>(null);
  const [edit, setEdit] = useState<Draft | null>(null);
  const load = useCallback(() => api<AnnouncementDTO[]>("/api/admin/announcements").then(setList).catch((e) => toast(e.message, "err")), []);
  useEffect(() => { load(); }, [load]);

  async function save(d: Draft) {
    const { id, ...body } = d;
    await api(id ? `/api/admin/announcements/${id}` : "/api/admin/announcements", { method: id ? "PUT" : "POST", body });
    await load();
  }

  async function move(i: number, dir: -1 | 1) {
    if (!list) return;
    const arr = [...list];
    const j = i + dir;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    setList(arr);
    await Promise.all(arr.map((a, k) => (a.sortOrder === k ? null : api(`/api/admin/announcements/${a.id}`, { method: "PUT", body: { ...a, sortOrder: k } }))));
    await load();
  }

  async function broadcast(a: AnnouncementDTO) {
    if (!confirm(`Inviare "${a.title}" come notifica a tutti i clienti?`)) return;
    try {
      const r = await api<{ inApp: number; pushDelivered: number }>("/api/admin/notify", { body: { target: "all", title: a.title, body: a.body || a.title } });
      toast(`Inviato a ${r.inApp} clienti · ${r.pushDelivered} push consegnate`);
    } catch (e: any) { toast(e.message, "err"); }
  }

  if (!list || !settings) return <div className="grid py-24 place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;

  return (
    <div className="px-4 pt-4 space-y-4">
      <div>
        <h1 className="font-display text-2xl">Bacheca</h1>
        <p className="text-sm text-muted">Avvisi in evidenza in cima alla tessera di tutti i clienti: promozioni, chiusure, novità. L'anteprima usa un cliente di esempio (Giulia e Birba).</p>
      </div>
      <button className="btn-primary w-full" onClick={() => setEdit({ ...EMPTY, sortOrder: list.length })}><Plus className="h-5 w-5" /> Nuovo avviso</button>

      {list.length === 0 ? (
        <div className="rounded-3xl bg-sand/60 p-8 text-center">
          <Megaphone className="mx-auto h-10 w-10 text-rose" />
          <p className="mt-2 font-bold">Nessun avviso in bacheca</p>
          <p className="text-sm text-muted">Es. «Sabato chiusi per ferie» o «Lavaggio gratis per il tuo compleanno».</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {list.map((a, i) => {
            const st = status(a);
            return (
              <li key={a.id} className="card p-3 space-y-3">
                <div className={a.active ? "" : "opacity-50"}><AnnouncementCard a={a} settings={settings} customer={SAMPLE} /></div>
                <span className={`chip ${st.cls}`}>{st.label}</span>
                <div className="flex items-center justify-between gap-1">
                  <IconBtn label="Sposta su" onClick={() => move(i, -1)} disabled={i === 0}><ArrowUp className="h-4 w-4" /></IconBtn>
                  <IconBtn label="Sposta giù" onClick={() => move(i, 1)} disabled={i === list.length - 1}><ArrowDown className="h-4 w-4" /></IconBtn>
                  <IconBtn label={a.active ? "Nascondi" : "Mostra"} onClick={async () => { await save({ ...a, active: !a.active }); toast(a.active ? "Avviso nascosto" : "Avviso visibile ✓"); }}>
                    {a.active ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </IconBtn>
                  <IconBtn label="Invia come notifica" onClick={() => broadcast(a)}><Send className="h-4 w-4" /></IconBtn>
                  <IconBtn label="Modifica" onClick={() => setEdit(a)}><Pencil className="h-4 w-4" /></IconBtn>
                  <IconBtn label="Elimina" danger onClick={async () => {
                    if (!confirm("Eliminare questo avviso?")) return;
                    await api(`/api/admin/announcements/${a.id}`, { method: "DELETE" }); toast("Avviso eliminato"); load();
                  }}><Trash2 className="h-4 w-4" /></IconBtn>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <Editor draft={edit} onClose={() => setEdit(null)} onSave={async (d) => {
        try { await save(d); toast("Avviso salvato ✓"); setEdit(null); } catch (e: any) { toast(e.message, "err"); }
      }} />
    </div>
  );
}

function IconBtn({ label, onClick, children, disabled, danger }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean; danger?: boolean }) {
  return (
    <button aria-label={label} title={label} onClick={onClick} disabled={disabled}
      className={`grid h-11 w-11 place-items-center rounded-xl border border-ink/10 bg-white disabled:opacity-30 ${danger ? "text-closed" : "text-ink/80"}`}>{children}</button>
  );
}

function Editor({ draft, onClose, onSave }: { draft: Draft | null; onClose: () => void; onSave: (d: Draft) => Promise<void> }) {
  const { settings } = useSettings();
  const [d, setD] = useState<Draft>(EMPTY);
  const [busy, setBusy] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (draft) setD(draft); }, [draft]);
  const insert = (v: string) => {
    const el = bodyRef.current, s = el?.selectionStart ?? d.body.length, e = el?.selectionEnd ?? d.body.length;
    setD({ ...d, body: d.body.slice(0, s) + v + d.body.slice(e) });
  };
  return (
    <Sheet open={!!draft} onClose={onClose} title={d.id ? "Modifica avviso" : "Nuovo avviso"}>
      <form className="space-y-4 pb-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); await onSave(d); setBusy(false); }}>
        <div><label className="label" htmlFor="a-title">Titolo</label>
          <input id="a-title" className="field" required maxLength={100} placeholder="Es. Domani lavaggio gratis per il tuo compleanno 🎂" value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></div>
        <div><label className="label" htmlFor="a-body">Testo <span className="font-normal text-muted">(facoltativo)</span></label>
          <textarea id="a-body" ref={bodyRef} rows={3} maxLength={600} className="field py-3" placeholder="Dettagli, condizioni, orari…" value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></div>
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_VARS.slice(0, 5).map((v) => <button key={v} type="button" onClick={() => insert(v)} className="chip bg-sand font-mono text-ink/80">{v}</button>)}
        </div>
        <p className="-mt-2 text-xs text-muted">Gli avvisi con variabili personali ({"{nome}"}, {"{cane}"}…) si vedono solo ai clienti con la tessera aperta.</p>

        <div>
          <span className="label">Colore</span>
          <div className="flex gap-2">
            {(Object.keys(TONES) as AnnouncementDTO["tone"][]).map((t) => (
              <button key={t} type="button" onClick={() => setD({ ...d, tone: t })} aria-pressed={d.tone === t}
                className={`flex-1 rounded-2xl min-h-11 font-bold text-sm ${TONES[t].box} ${d.tone === t ? "ring-4 ring-plum/30" : "opacity-70"}`}>{TONES[t].label}</button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="a-from">Visibile dal</label>
            <input id="a-from" type="date" className="field" value={d.startsOn ?? ""} onChange={(e) => setD({ ...d, startsOn: e.target.value || null })} /></div>
          <div><label className="label" htmlFor="a-to">Fino al</label>
            <input id="a-to" type="date" className="field" value={d.endsOn ?? ""} onChange={(e) => setD({ ...d, endsOn: e.target.value || null })} /></div>
        </div>
        <p className="-mt-2 text-xs text-muted">Lascia vuoto per mostrarlo subito e finché non lo nascondi.</p>

        <label className="flex items-center gap-3 font-bold"><input type="checkbox" className="h-5 w-5 accent-plum" checked={d.showWhatsapp} onChange={(e) => setD({ ...d, showWhatsapp: e.target.checked })} /> Mostra pulsante «Prenota su WhatsApp»</label>
        <label className="flex items-center gap-3 font-bold"><input type="checkbox" className="h-5 w-5 accent-plum" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> Visibile ai clienti</label>

        {settings && d.title && (
          <div><span className="label">Anteprima</span>
            <AnnouncementCard a={{ ...d, id: 0, createdAt: "" }} settings={settings} customer={SAMPLE} />
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy || !d.title.trim()}>{busy ? <Spinner className="h-5 w-5" /> : "Salva avviso"}</button>
      </form>
    </Sheet>
  );
}
