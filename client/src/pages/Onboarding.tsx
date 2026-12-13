import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Phone } from "lucide-react";
import { api, type CustomerDTO } from "@/lib/api";
import { useSettings } from "@/lib/settings";
import { Footer, Logo, PawIcon, Spinner } from "@/components/ui";
import { OpenBadge } from "@/components/InfoSection";
import { AnnouncementsBoard } from "@/components/Announcements";
import { INSTALL_SNOOZE } from "@/components/InstallPopup";
import { InstallBar } from "@/components/NudgeBar";
import { installMode, snoozed } from "@/lib/pwa";

type Resp = { status: "login" | "registered" | "needs_registration"; customer?: CustomerDTO };

export function Onboarding({ onLogged }: { onLogged: (c: CustomerDTO, isNew: boolean) => void }) {
  const { settings } = useSettings();
  const [mode, setMode] = useState<"register" | "login">("register");
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", dogName: "", privacy: false });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showInstall, setShowInstall] = useState(false);
  const touched = useRef(false);
  // Arrivo dal QR: propone l'installazione solo se il cliente non sta già compilando
  useEffect(() => {
    const t = setTimeout(() => {
      const m = installMode();
      const typing = document.activeElement instanceof HTMLInputElement;
      // su iPhone l'invito arriva dopo l'iscrizione, così l'app installata si apre già sulla tessera
      if (!touched.current && !typing && (m === "native" || m === "android-menu") && !snoozed(INSTALL_SNOOZE)) setShowInstall(true);
    }, 6000);
    return () => clearTimeout(t);
  }, []);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => {
    touched.current = true;
    setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const body = mode === "login" ? { phone: form.phone } : form;
      const r = await api<Resp>("/api/auth/customer", { body });
      if (r.status === "needs_registration") {
        setMode("register");
        setError("Questo numero non ha ancora una tessera: completa i tuoi dati per crearla.");
      } else if (r.customer) {
        onLogged(r.customer, r.status === "registered");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const name = settings?.businessName ?? "Toelettatura";
  const reward = settings?.rewardDescription ?? "premio";
  const stamps = settings?.stampsRequired ?? 10;

  return (
    <div className="mx-auto max-w-lg">
      <header className="relative overflow-hidden bg-plum text-cream px-6 pt-safe-hero pb-20 rounded-b-[40px]">
        <PawIcon className="absolute -right-6 -top-4 h-40 w-40 text-cream/[0.06] rotate-12" />
        <PawIcon className="absolute left-4 bottom-2 h-20 w-20 text-cream/[0.05] -rotate-12" />
        <div className="relative flex items-center gap-3">
          <Logo src={settings?.logoDataUrl} name={name} size={52} />
          <div>
            <p className="font-display text-lg font-semibold leading-tight">{name}</p>
            {settings && <div className="mt-1"><OpenBadge settings={settings} light /></div>}
          </div>
        </div>
        <h1 className="relative mt-10 font-display text-[34px] leading-[1.1] font-semibold text-balance">
          La tua tessera fedeltà, sempre in tasca.
        </h1>
        <p className="relative mt-3 text-cream/85 text-[17px] leading-snug">
          Raccogli {stamps} zampe e ricevi un <b className="text-gold-soft">{reward}</b>. Niente carta da perdere: basta il tuo numero di telefono.
        </p>
      </header>

      <main className="px-4 -mt-12 space-y-4 relative">
        <form onSubmit={submit} className="card p-5 space-y-4" noValidate>
          <div className="flex rounded-2xl bg-sand p-1 text-sm font-bold" role="tablist">
            {(["register", "login"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => { setMode(m); setError(""); }}
                className={`flex-1 rounded-xl min-h-11 transition ${mode === m ? "bg-white shadow-sm text-plum" : "text-muted"}`}>
                {m === "register" ? "Crea la tessera" : "Ho già la tessera"}
              </button>
            ))}
          </div>

          {mode === "register" && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label" htmlFor="firstName">Nome</label>
                <input id="firstName" className="field" autoComplete="given-name" required value={form.firstName} onChange={set("firstName")} />
              </div>
              <div>
                <label className="label" htmlFor="lastName">Cognome</label>
                <input id="lastName" className="field" autoComplete="family-name" required value={form.lastName} onChange={set("lastName")} />
              </div>
            </div>
          )}

          <div>
            <label className="label" htmlFor="phone">Numero di cellulare</label>
            <div className="relative">
              <Phone className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
              <input id="phone" className="field pl-12" type="tel" inputMode="tel" autoComplete="tel" placeholder="333 123 4567"
                required value={form.phone} onChange={set("phone")} />
            </div>
            <p className="mt-1.5 text-xs text-muted">Il numero è la chiave della tua tessera: usalo per rientrare da qualsiasi telefono.</p>
          </div>

          {mode === "register" && (
            <>
              <div>
                <label className="label" htmlFor="dogName">Nome del cane <span className="font-normal text-muted">(facoltativo)</span></label>
                <input id="dogName" className="field" placeholder="Es. Birba" value={form.dogName} onChange={set("dogName")} />
              </div>
              <label className="flex items-start gap-3 text-sm leading-snug cursor-pointer">
                <input type="checkbox" className="mt-0.5 h-5 w-5 accent-plum shrink-0" checked={form.privacy} onChange={set("privacy")} />
                <span>Ho letto l'<a href="/privacy" className="font-bold text-plum underline" target="_blank">informativa privacy</a> e acconsento all'uso dei miei dati per la gestione della tessera e degli avvisi.</span>
              </label>
            </>
          )}

          {error && <p className="rounded-2xl bg-closed/10 px-4 py-3 text-sm font-bold text-closed" role="alert">{error}</p>}

          <button className="btn-primary w-full text-lg" disabled={busy}>
            {busy ? <Spinner className="h-5 w-5" /> : <>{mode === "register" ? "Crea la mia tessera" : "Apri la mia tessera"} <ArrowRight className="h-5 w-5" /></>}
          </button>
        </form>

        {settings && <AnnouncementsBoard settings={settings} />}
      </main>
      <Footer legalName={settings?.legalName ?? ""} vat={settings?.vatNumber ?? ""} />
      {showInstall && <InstallBar onClose={() => setShowInstall(false)} />}
    </div>
  );
}
