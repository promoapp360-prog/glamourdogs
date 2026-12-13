import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation } from "wouter";
import { Plus, ScanLine, Search, UserPlus } from "lucide-react";
import { DogsField, cleanDogs } from "@/components/DogsField";
import { api, type CustomerDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { relativeDays } from "@/lib/format";
import { formatPhone } from "@shared/phone";
import { Sheet, Spinner, toast } from "@/components/ui";
import { Scanner, tokenFromQr } from "./Scanner";
import { ChannelBadge } from "./shared";

export default function Customers() {
  const { settings } = useSettings();
  const [, navigate] = useLocation();
  const [q, setQ] = useState("");
  const [list, setList] = useState<CustomerDTO[] | null>(null);
  const [stats, setStats] = useState<{ customers: number; withPush: number; rewardsReady: number } | null>(null);
  const [scan, setScan] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async (query: string) => {
    try { setList(await api<CustomerDTO[]>(`/api/admin/customers?q=${encodeURIComponent(query)}`)); }
    catch (e: any) { toast(e.message, "err"); }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(q), q ? 220 : 0);
    return () => clearTimeout(t);
  }, [q, load]);
  useEffect(() => { api<typeof stats>("/api/admin/stats").then(setStats).catch(() => {}); }, [list]);

  const onScan = useCallback(async (text: string) => {
    setScan(false);
    const token = tokenFromQr(text);
    if (!token) return toast("Questo QR non è una tessera del negozio.", "err");
    try {
      const r = await api<{ id: number }>(`/api/admin/customers/by-qr/${token}`);
      navigate(`/cliente/${r.id}`);
    } catch (e: any) { toast(e.message, "err"); }
  }, [navigate]);

  async function quickAdd(c: CustomerDTO) {
    setBusyId(c.id);
    try {
      const u = await api<CustomerDTO>(`/api/admin/customers/${c.id}/points`, { body: { action: "add" } });
      setList((l) => l?.map((x) => (x.id === c.id ? { ...x, ...u } : x)) ?? null);
      toast(`+1 timbro a ${c.firstName} (${u.points}/${settings?.stampsRequired})`);
    } catch (e: any) { toast(e.message, "err"); }
    finally { setBusyId(null); }
  }

  const total = settings?.stampsRequired ?? 10;

  return (
    <div className="px-4 pt-4 space-y-4">
      {stats && (
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ["Clienti", stats.customers], ["Con push", stats.withPush], ["Premi pronti", stats.rewardsReady],
          ].map(([l, v]) => (
            <div key={l} className="rounded-2xl bg-white border border-ink/5 py-3">
              <p className="font-display text-2xl font-semibold text-plum">{v}</p>
              <p className="text-xs font-bold text-muted">{l}</p>
            </div>
          ))}
        </div>
      )}

      <button onClick={() => setScan(true)} className="btn-primary w-full text-lg min-h-14">
        <ScanLine className="h-6 w-6" /> Scansiona tessera
      </button>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input type="search" className="field pl-12" placeholder="Cerca nome, cane o telefono" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca clienti" />
        </div>
        <button onClick={() => setAdding(true)} className="btn-ghost px-4" aria-label="Nuovo cliente"><UserPlus className="h-5 w-5" /></button>
      </div>

      {list === null ? (
        <div className="grid py-12 place-items-center text-plum"><Spinner /></div>
      ) : list.length === 0 ? (
        <p className="py-10 text-center text-muted">{q ? "Nessun cliente trovato." : "Ancora nessun cliente: fai inquadrare il QR del negozio!"}</p>
      ) : (
        <ul className="space-y-2.5">
          {list.map((c) => {
            const ready = c.points >= total;
            return (
              <li key={c.id} className="card flex items-center gap-3 p-3 pl-4">
                <Link href={`/cliente/${c.id}`} className="flex-1 min-w-0">
                  <p className="font-bold leading-tight truncate">{c.firstName} {c.lastName}{c.dogName && <span className="font-normal text-muted"> · {c.dogName}</span>}</p>
                  <p className="text-sm text-muted tabular-nums">{formatPhone(c.phone)} · visita {relativeDays(c.lastVisitAt)}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <span className={`chip ${ready ? "bg-gold text-white" : "bg-blush text-plum"}`}>{ready ? "🎁 Premio pronto" : `${c.points}/${total} timbri`}</span>
                    <ChannelBadge hasPush={!!c.hasPush} />
                  </div>
                </Link>
                <button onClick={() => quickAdd(c)} disabled={busyId === c.id} className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-plum text-cream font-extrabold active:scale-95 transition disabled:opacity-60" aria-label={`Aggiungi un timbro a ${c.firstName}`}>
                  {busyId === c.id ? <Spinner className="h-5 w-5" /> : <span className="flex items-center text-lg"><Plus className="h-5 w-5" />1</span>}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {scan && <Scanner onResult={onScan} onClose={() => setScan(false)} />}
      <AddCustomer open={adding} onClose={() => setAdding(false)} onCreated={(c) => { setAdding(false); navigate(`/cliente/${c.id}`); }} />
    </div>
  );
}

function AddCustomer({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (c: CustomerDTO) => void }) {
  const [f, setF] = useState({ firstName: "", lastName: "", phone: "" });
  const [dogs, setDogs] = useState<string[]>([""]);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const c = await api<CustomerDTO>("/api/admin/customers", { body: { ...f, dogs: cleanDogs(dogs) } });
      toast("Cliente creato ✓");
      setF({ firstName: "", lastName: "", phone: "" }); setDogs([""]);
      onCreated(c);
    } catch (err: any) { toast(err.message, "err"); }
    finally { setBusy(false); }
  }
  const field = (k: keyof typeof f, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div><label className="label" htmlFor={`n-${k}`}>{label}</label>
      <input id={`n-${k}`} className="field" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...props} /></div>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Nuovo cliente">
      <form onSubmit={submit} className="space-y-3 pb-2">
        <div className="grid grid-cols-2 gap-3">{field("firstName", "Nome", { required: true })}{field("lastName", "Cognome")}</div>
        {field("phone", "Cellulare", { type: "tel", inputMode: "tel", required: true })}
        <DogsField dogs={dogs} onChange={setDogs} id="n-dog" />
        <button className="btn-primary w-full" disabled={busy}>{busy ? <Spinner className="h-5 w-5" /> : "Crea tessera"}</button>
      </form>
    </Sheet>
  );
}
