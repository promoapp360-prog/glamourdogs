import { useEffect, useState } from "react";
import { BellRing, Download, EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
import { canPromptInstall, enablePush, getPushState, isAndroid, isInAppBrowser, isIOS, isStandalone, onInstallAvailable, promptInstall, type PushState } from "@/lib/pwa";
import { toast } from "./ui";

const DISMISS_KEY = "gd.install.dismissed";

export function InstallBanner({ compact = false }: { compact?: boolean }) {
  const [canInstall, setCanInstall] = useState(canPromptInstall());
  const [dismissed, setDismissed] = useState(() => Number(localStorage.getItem(DISMISS_KEY) || 0) > Date.now());
  useEffect(() => onInstallAvailable(() => setCanInstall(canPromptInstall())), []);

  if (isStandalone() || dismissed) return null;
  const ios = isIOS();
  const androidMenu = !ios && !canInstall && isAndroid() && !isInAppBrowser();
  if (!ios && !canInstall && !androidMenu) return null;

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + 3 * 86_400_000));
    setDismissed(true);
  };

  return (
    <div className={`relative rounded-3xl border border-plum/15 bg-blush p-4 ${compact ? "" : "shadow-sm"}`} role="region" aria-label="Installa l'app">
      <button onClick={dismiss} className="absolute right-2 top-2 grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-white/60" aria-label="Più tardi">
        <X className="h-4 w-4" />
      </button>
      <div className="flex gap-3 pr-8">
        <img src="/icons/icon-192.png" alt="" className="h-12 w-12 rounded-xl shrink-0" />
        <div>
          <p className="font-bold leading-snug">Aggiungi la tessera al telefono</p>
          <p className="text-sm text-muted leading-snug">Ritrovi i tuoi timbri con un tocco e ricevi gli avvisi su punti e appuntamenti.</p>
        </div>
      </div>
      {ios ? (
        <ol className="mt-3 space-y-2 text-sm">
          <li className="flex items-center gap-2.5 rounded-2xl bg-white/80 p-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink/5 text-[#0A84FF]"><Share className="h-4.5 w-4.5" /></span>
            <span>Tocca l'icona <b>Condividi</b> in basso</span>
          </li>
          <li className="flex items-center gap-2.5 rounded-2xl bg-white/80 p-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink/5"><SquarePlus className="h-4.5 w-4.5" /></span>
            <span>Seleziona <b>«Aggiungi alla schermata Home»</b></span>
          </li>
        </ol>
      ) : androidMenu ? (
        <ol className="mt-3 space-y-2 text-sm">
          <li className="flex items-center gap-2.5 rounded-2xl bg-white/80 p-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink/5"><EllipsisVertical className="h-4.5 w-4.5" /></span>
            <span>Tocca i <b>tre puntini</b> in alto a destra</span>
          </li>
          <li className="flex items-center gap-2.5 rounded-2xl bg-white/80 p-2.5">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-ink/5"><Download className="h-4.5 w-4.5" /></span>
            <span>Scegli <b>«Installa app»</b> o <b>«Aggiungi a schermata Home»</b></span>
          </li>
        </ol>
      ) : (
        <button className="btn-primary mt-3 w-full" onClick={async () => { if (await promptInstall()) toast("App installata! 🎉"); }}>
          <Download className="h-5 w-5" /> Installa l'app
        </button>
      )}
    </div>
  );
}

export function PushBanner({ onChange }: { onChange?: (s: PushState) => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { getPushState().then((s) => { setState(s); onChange?.(s); }); }, [onChange]);

  if (!state || state === "on" || state === "unsupported") return null;

  if (state === "needs-install") {
    return (
      <div className="flex items-center gap-3 rounded-3xl bg-gold-soft/70 p-4 text-sm">
        <BellRing className="h-6 w-6 shrink-0 text-gold" />
        <p>Per ricevere le notifiche su iPhone, prima <b>aggiungi l'app alla schermata Home</b>, poi aprila da lì.</p>
      </div>
    );
  }
  if (state === "denied") {
    return (
      <div className="flex items-center gap-3 rounded-3xl bg-sand p-4 text-sm text-muted">
        <BellRing className="h-6 w-6 shrink-0" />
        <p>Le notifiche sono bloccate. Puoi riattivarle dalle impostazioni del browser per questo sito.</p>
      </div>
    );
  }
  return (
    <div className="rounded-3xl bg-gold-soft/70 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gold text-white"><BellRing className="h-5 w-5" /></span>
        <div className="flex-1">
          <p className="font-bold leading-snug">Attiva le notifiche</p>
          <p className="text-sm text-muted leading-snug">Ti avvisiamo prima degli appuntamenti e quando sei vicino al premio.</p>
        </div>
      </div>
      <button className="btn mt-3 w-full bg-ink text-cream" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const s = await enablePush();
          setState(s); onChange?.(s);
          if (s === "on") toast("Notifiche attivate ✓");
        } catch (e: any) {
          toast(e?.message ?? "Impossibile attivare le notifiche", "err");
        } finally { setBusy(false); }
      }}>
        Attiva notifiche
      </button>
    </div>
  );
}
