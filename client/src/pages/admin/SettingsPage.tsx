import { useEffect, useState } from "react";
import { Download, ImagePlus, KeyRound, Plus, Printer, Trash2 } from "lucide-react";
import QRCode from "qrcode";
import { api } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { DAY_NAMES, type WeekHours } from "@shared/hours";
import type { PublicSettings } from "@shared/api";
import type { MessageTemplate, RulesConfig } from "@shared/rules";
import { AppointmentReminders, TemplatesEditor } from "./MessageTexts";
import { ServicesEditor } from "./ServicesEditor";
import { DEFAULT_SERVICES, type Service } from "@shared/agenda";
import { QrCode } from "@/components/QrCode";
import { Logo, Spinner, toast } from "@/components/ui";

type Form = Omit<PublicSettings, "hours"> & { hours: WeekHours; rules: RulesConfig; templates: MessageTemplate[]; services: Service[] };

/** Ridimensiona l'immagine caricata a max 256px e la converte in data URL */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const max = 256;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error("Immagine non valida"));
    img.src = URL.createObjectURL(file);
  });
}

export default function SettingsPage() {
  const { reload } = useSettings();
  const [f, setF] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<Form>("/api/admin/settings").then(setF).catch((e) => toast(e.message, "err")); }, []);
  if (!f) return <div className="grid py-24 place-items-center text-plum"><Spinner className="h-8 w-8" /></div>;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF({ ...f, [k]: v });
  const text = (k: keyof Form, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, hint?: string) => (
    <div>
      <label className="label" htmlFor={`s-${k}`}>{label}</label>
      <input id={`s-${k}`} className="field" value={String(f[k] ?? "")} onChange={(e) => set(k, e.target.value as never)} {...props} />
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  );

  const setSlot = (day: number, i: number, key: "open" | "close", v: string) => {
    const hours = f.hours.map((d) => d.map((s) => ({ ...s })));
    hours[day][i][key] = v;
    set("hours", hours);
  };

  async function save() {
    setBusy(true);
    try {
      const { businessName, legalName, vatNumber, address, mapsUrl, whatsapp, instagram, facebook, tiktok, hours, stampsRequired, rewardDescription, whatsappTemplate, logoDataUrl } = f!;
      await api("/api/admin/settings", { method: "PUT", body: { businessName, legalName, vatNumber, address, mapsUrl, whatsapp, instagram, facebook, tiktok, hours, stampsRequired: Number(stampsRequired), rewardDescription, whatsappTemplate, logoDataUrl } });
      await reload();
      toast("Impostazioni salvate ✓");
    } catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
  }

  return (
    <div className="px-4 pt-4 space-y-4 pb-44">
      <Section title="Attività">
        <div className="flex items-center gap-4">
          <Logo src={f.logoDataUrl} name={f.businessName} size={72} />
          <div className="flex flex-col gap-2">
            <label className="btn-ghost min-h-11 cursor-pointer text-sm">
              <ImagePlus className="h-4 w-4" /> Carica logo
              <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) try { set("logoDataUrl", await resizeImage(file)); } catch (err: any) { toast(err.message, "err"); }
              }} />
            </label>
            {f.logoDataUrl && <button className="text-sm font-bold text-closed" onClick={() => set("logoDataUrl", "")}>Rimuovi logo</button>}
          </div>
        </div>
        {text("businessName", "Nome attività", { required: true })}
        {text("legalName", "Ragione sociale")}
        {text("vatNumber", "Partita IVA", { inputMode: "numeric" })}
        {text("address", "Indirizzo")}
        {text("mapsUrl", "Link Google Maps", { type: "url" }, "Se vuoto viene creato dall'indirizzo.")}
      </Section>

      <Section title="Contatti e social">
        {text("whatsapp", "Numero WhatsApp", { type: "tel", inputMode: "tel" })}
        {text("whatsappTemplate", "Messaggio WhatsApp precompilato", {}, "Variabili: {nome}, {cane}, {punti}")}
        {text("instagram", "Instagram (link)", { type: "url" })}
        {text("facebook", "Facebook (link)", { type: "url" })}
        {text("tiktok", "TikTok (link)", { type: "url" }, "Lascia vuoto per nasconderlo.")}
      </Section>

      <Section title="Orari di apertura">
        <ul className="space-y-3">
          {DAY_NAMES.map((d, day) => {
            const slots = f.hours[day] ?? [];
            return (
              <li key={d} className="rounded-2xl border border-ink/10 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold">{d}</span>
                  <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                    <input type="checkbox" className="h-5 w-5 accent-plum" checked={slots.length === 0} onChange={(e) => {
                      const hours = [...f.hours];
                      hours[day] = e.target.checked ? [] : [{ open: "09:00", close: "13:00" }];
                      set("hours", hours);
                    }} /> Chiuso
                  </label>
                </div>
                {slots.map((s, i) => (
                  <div key={i} className="mt-2 flex items-center gap-2">
                    <input type="time" aria-label={`${d} apertura ${i + 1}`} className="field min-h-11 flex-1" value={s.open} onChange={(e) => setSlot(day, i, "open", e.target.value)} />
                    <span className="text-muted">–</span>
                    <input type="time" aria-label={`${d} chiusura ${i + 1}`} className="field min-h-11 flex-1" value={s.close} onChange={(e) => setSlot(day, i, "close", e.target.value)} />
                    <button className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-closed hover:bg-closed/10" aria-label="Rimuovi fascia" onClick={() => {
                      const hours = [...f.hours]; hours[day] = slots.filter((_, j) => j !== i); set("hours", hours);
                    }}><Trash2 className="h-4 w-4" /></button>
                  </div>
                ))}
                {slots.length > 0 && slots.length < 3 && (
                  <button className="mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-bold text-plum" onClick={() => {
                    const hours = [...f.hours]; hours[day] = [...slots, { open: "15:30", close: "19:30" }]; set("hours", hours);
                  }}><Plus className="h-4 w-4" /> Aggiungi fascia oraria</button>
                )}
              </li>
            );
          })}
        </ul>
      </Section>

      <Section title="Tessera e premio">
        {text("stampsRequired", "Timbri necessari per il premio", { type: "number", min: 3, max: 30, inputMode: "numeric" })}
        {text("rewardDescription", "Descrizione del premio", {}, "Es. Bagno Omaggio, Taglio unghie gratis…")}
      </Section>

      <ServicesEditor services={f.services?.length ? f.services : DEFAULT_SERVICES} onSaved={(services) => setF((cur) => cur && { ...cur, services })} />

      <div className="pt-2">
        <h2 className="px-1 font-display text-xl font-semibold text-plum">Testi degli avvisi</h2>
        <p className="px-1 text-sm text-muted">Le parole tra graffe, come {"{nome}"} o {"{ora_appuntamento}"}, vengono sostituite con i dati di ogni cliente.</p>
      </div>
      <AppointmentReminders rules={f.rules} onSaved={(rules) => setF((cur) => cur && { ...cur, rules })} />
      <TemplatesEditor templates={f.templates} onSaved={(templates) => setF((cur) => cur && { ...cur, templates })} />

      <StoreQr publicUrl={f.publicUrl} />
      <PinChange />

      <div className="fixed inset-x-0 bottom-[72px] z-30 px-4 pb-3 pt-2 bg-gradient-to-t from-cream to-transparent">
        <button className="btn-primary mx-auto w-full max-w-2xl" disabled={busy} onClick={save}>{busy ? <Spinner className="h-5 w-5" /> : "Salva impostazioni"}</button>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 space-y-3">
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function StoreQr({ publicUrl }: { publicUrl: string }) {
  const url = (publicUrl || location.origin) + "/";
  return (
    <Section title="QR code del negozio">
      <p className="text-sm text-muted">Stampalo e mettilo in cassa: i clienti lo inquadrano per creare la tessera e installare l'app.</p>
      <div className="flex items-center gap-4">
        <div className="rounded-2xl border border-ink/10 bg-white p-2"><QrCode value={url} size={120} label="QR del negozio" /></div>
        <div className="flex flex-col gap-2">
          <button className="btn-ghost min-h-11 text-sm" onClick={async () => {
            const data = await QRCode.toDataURL(url, { width: 1200, margin: 2 });
            const a = document.createElement("a"); a.href = data; a.download = "qr-fidelity-card.png"; a.click();
          }}><Download className="h-4 w-4" /> Scarica PNG</button>
          <button className="btn-ghost min-h-11 text-sm" onClick={async () => {
            const data = await QRCode.toDataURL(url, { width: 900, margin: 1 });
            const w = window.open("", "_blank");
            if (!w) return;
            w.document.write(`<html><head><title>QR Fidelity</title></head><body style="font-family:sans-serif;text-align:center;padding:40px">
              <h1 style="font-size:32px;margin:0">La tua Fidelity Card digitale</h1>
              <p style="font-size:20px">Inquadra il codice con la fotocamera 🐾</p>
              <img src="${data}" style="width:70%;max-width:420px"/><p style="font-size:14px;color:#666">${url}</p>
              <script>setTimeout(()=>print(),300)<\/script></body></html>`);
          }}><Printer className="h-4 w-4" /> Stampa</button>
        </div>
      </div>
    </Section>
  );
}

function PinChange() {
  const [cur, setCur] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Password area admin">
      <div className="grid grid-cols-2 gap-3">
        <div><label className="label" htmlFor="pin-cur">Password attuale</label>
          <input id="pin-cur" type="password" className="field" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" /></div>
        <div><label className="label" htmlFor="pin-new">Nuova password</label>
          <input id="pin-new" type="password" className="field" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" /></div>
      </div>
      <button className="btn-ghost w-full" disabled={busy || !cur || next.length < 6} onClick={async () => {
        setBusy(true);
        try { await api("/api/admin/pin", { body: { currentPin: cur, newPin: next } }); toast("Password aggiornata ✓"); setCur(""); setNext(""); }
        catch (e: any) { toast(e.message, "err"); } finally { setBusy(false); }
      }}><KeyRound className="h-4 w-4" /> Cambia password</button>
    </Section>
  );
}
