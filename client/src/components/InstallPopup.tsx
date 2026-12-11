import { useEffect, useState } from "react";
import { ArrowDown, BellRing, CalendarClock, Check, Copy, Download, EllipsisVertical, Gift, Share, SquarePlus, X } from "lucide-react";
import { enablePush, installMode, onInstallAvailable, promptInstall, snooze, type InstallMode, type PushState } from "@/lib/pwa";
import { useSettings } from "@/lib/settings";
import { Spinner, toast } from "./ui";

export const INSTALL_SNOOZE = "gd.popup.install";
export const PUSH_SNOOZE = "gd.popup.push";

function Modal({ children, onClose, label, bottomGap = false }: { children: React.ReactNode; onClose: () => void; label: string; bottomGap?: boolean }) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[55] flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal="true" aria-label={label}>
      <div className="absolute inset-0 bg-ink/50 fade-in" onClick={onClose} />
      <div className={`relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-[28px] bg-white p-5 shadow-2xl sheet-up ${bottomGap ? "mb-16 max-h-[calc(100dvh-6rem)]" : "safe-bottom"}`}>
        <button onClick={onClose} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full text-muted hover:bg-ink/5" aria-label="Chiudi"><X className="h-5 w-5" /></button>
        {children}
      </div>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-sand/70 p-3 text-[15px] leading-snug">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-plum font-extrabold text-cream">{n}</span>
      <span className="flex-1">{children}</span>
    </li>
  );
}

const Benefits = () => (
  <ul className="mt-4 space-y-2 text-[15px]">
    {[
      [Gift, "La tessera sempre a portata di mano, senza cercarla"],
      [CalendarClock, "Promemoria prima dei tuoi appuntamenti"],
      [BellRing, "Avvisi su timbri, premi e promozioni"],
    ].map(([Icon, t], i) => {
      const I = Icon as typeof Gift;
      return <li key={i} className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-blush text-plum"><I className="h-4 w-4" /></span>{t as string}</li>;
    })}
  </ul>
);

/** Popup di installazione guidata, con istruzioni diverse per ogni telefono/browser */
export function InstallPopup({ onClose }: { onClose: () => void }) {
  const { settings } = useSettings();
  const [mode, setMode] = useState<InstallMode>(installMode());
  useEffect(() => onInstallAvailable(() => setMode(installMode())), []);
  useEffect(() => { if (mode === "installed") onClose(); }, [mode, onClose]);

  const later = () => { snooze(INSTALL_SNOOZE, 3); onClose(); };
  const name = settings?.businessName ?? "la toelettatura";

  return (
    <>
      <Modal onClose={later} label="Installa l'app" bottomGap={mode === "ios-safari"}>
        <div className="flex items-center gap-3 pr-10">
          <img src="/icons/icon-192.png" alt="" className="h-14 w-14 rounded-2xl shadow-md" />
          <div>
            <p className="font-display text-2xl leading-tight">Installa l'app</p>
            <p className="text-sm text-muted">{name}</p>
          </div>
        </div>
        {mode === "ios-safari" ? <p className="mt-3 text-[15px] text-muted">Tessera sempre a portata di mano, promemoria degli appuntamenti e avvisi su premi e promozioni.</p> : <Benefits />}

        <div className="mt-4">
          {mode === "native" && (
            <button className="btn-primary w-full text-lg min-h-14" onClick={async () => {
              const ok = await promptInstall();
              if (ok) { toast("App installata! La trovi nella schermata Home 🎉"); onClose(); }
            }}><Download className="h-5 w-5" /> Installa ora</button>
          )}

          {mode === "ios-safari" && (
            <ol className="space-y-2">
              <Step n={1}>Tocca <Share className="inline h-5 w-5 -mt-1 text-[#0A84FF]" aria-label="Condividi" /> <b>Condividi</b> nella barra in basso</Step>
              <Step n={2}>Scorri e scegli <SquarePlus className="inline h-5 w-5 -mt-1" aria-hidden /> <b>«Aggiungi alla schermata Home»</b></Step>
              <Step n={3}>Tocca <b>Aggiungi</b> in alto a destra</Step>
              <li className="px-1 pt-1 text-sm text-muted">Poi apri l'app dalla schermata Home ed entra con il tuo numero: ritrovi subito i tuoi timbri.</li>
            </ol>
          )}

          {mode === "ios-other" && (
            <ol className="space-y-2">
              <Step n={1}>Tocca <Share className="inline h-5 w-5 -mt-1 text-[#0A84FF]" aria-label="Condividi" /> <b>Condividi</b> (nella barra dell'indirizzo)</Step>
              <Step n={2}>Scegli <b>«Aggiungi alla schermata Home»</b></Step>
              <li className="px-1 text-sm text-muted">Non trovi la voce? Apri questa pagina con <b>Safari</b> e ripeti.</li>
            </ol>
          )}

          {mode === "android-menu" && (
            <ol className="space-y-2">
              <Step n={1}>Tocca il menu <EllipsisVertical className="inline h-5 w-5 -mt-1" aria-label="tre puntini" /> in alto a destra</Step>
              <Step n={2}>Scegli <b>«Installa app»</b> o <b>«Aggiungi a schermata Home»</b></Step>
            </ol>
          )}

          {mode === "in-app" && <InAppHelp />}

          {mode === "desktop" && (
            <p className="rounded-2xl bg-sand/70 p-3 text-sm">Apri questa pagina dal <b>cellulare</b> (inquadra il QR in negozio) per installare l'app. Dal computer puoi usare l'icona di installazione nella barra dell'indirizzo.</p>
          )}
        </div>
        <button className="mt-3 w-full py-3 text-sm font-bold text-muted" onClick={later}>Più tardi</button>
      </Modal>

      {mode === "ios-safari" && (
        <div className="pointer-events-none fixed inset-x-0 bottom-1 z-[56] flex justify-center safe-bottom" aria-hidden>
          <div className="flex flex-col items-center animate-bounce text-white drop-shadow-lg">
            <span className="rounded-full bg-plum px-3 py-1 text-xs font-bold">Condividi è qui sotto</span>
            <ArrowDown className="h-9 w-9" strokeWidth={3} />
          </div>
        </div>
      )}
    </>
  );
}

function InAppHelp() {
  const [copied, setCopied] = useState(false);
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <div className="space-y-2">
      <p className="rounded-2xl bg-gold-soft p-3 text-sm">Stai usando il browser interno di un'app (es. Instagram o Facebook), che non permette di installare.</p>
      <ol className="space-y-2">
        <Step n={1}>Tocca i <b>tre puntini</b> <EllipsisVertical className="inline h-5 w-5 -mt-1" aria-hidden /> in alto</Step>
        <Step n={2}>Scegli <b>«Apri in {ios ? "Safari" : "Chrome"}»</b> (o «Apri nel browser»)</Step>
      </ol>
      <button className="btn-ghost w-full" onClick={async () => {
        try { await navigator.clipboard.writeText(location.origin); setCopied(true); } catch { toast("Copia non riuscita", "err"); }
      }}>{copied ? <><Check className="h-4 w-4" /> Link copiato</> : <><Copy className="h-4 w-4" /> Copia il link</>}</button>
    </div>
  );
}

/** Popup per attivare le notifiche push (la richiesta del telefono parte dal tocco sul pulsante) */
export function PushPopup({ onClose, onChange }: { onClose: () => void; onChange?: (s: PushState) => void }) {
  const [busy, setBusy] = useState(false);
  const later = () => { snooze(PUSH_SNOOZE, 3); onClose(); };
  return (
    <Modal onClose={later} label="Attiva le notifiche">
      <div className="text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-gold text-white shadow-lg"><BellRing className="h-8 w-8" /></span>
        <p className="mt-3 font-display text-2xl">Attiva le notifiche</p>
        <p className="mt-1 text-muted">Così non perdi un appuntamento e sai subito quando il tuo premio è pronto.</p>
      </div>
      <div className="mt-4 space-y-2 rounded-2xl bg-sand/70 p-3 text-sm">
        <p className="flex gap-2"><span>🔔</span><span>«Ciao Giulia, ti aspettiamo oggi alle 15:30 con Birba.»</span></p>
        <p className="flex gap-2"><span>🎁</span><span>«Ti manca 1 solo timbro al tuo Bagno Omaggio!»</span></p>
      </div>
      <button className="btn-primary mt-4 w-full text-lg min-h-14" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const s = await enablePush();
          onChange?.(s);
          if (s === "on") toast("Notifiche attivate ✓");
          else if (s === "denied") toast("Notifiche bloccate: puoi riattivarle dalle impostazioni del telefono", "err");
          onClose();
        } catch (e: any) {
          toast(e?.message ?? "Impossibile attivare le notifiche", "err");
        } finally { setBusy(false); }
      }}>{busy ? <Spinner className="h-5 w-5" /> : <><BellRing className="h-5 w-5" /> Sì, avvisami</>}</button>
      <button className="mt-2 w-full py-3 text-sm font-bold text-muted" onClick={later}>Non ora</button>
    </Modal>
  );
}
