import { useEffect, useState } from "react";
import { BellRing, Download, X } from "lucide-react";
import { enablePush, installMode, onInstallAvailable, promptInstall, snooze, type InstallMode, type PushState } from "@/lib/pwa";
import { InstallPopup, INSTALL_SNOOZE, PUSH_SNOOZE } from "./InstallPopup";
import { Spinner, toast } from "./ui";

/** Barra discreta in basso: niente sfondo scuro, si chiude con la X e non torna per una settimana */
function Bar({ icon, title, text, action, onDismiss, bottomClass }: {
  icon: React.ReactNode; title: string; text: string; action: React.ReactNode; onDismiss: () => void; bottomClass: string;
}) {
  return (
    <div className={`fixed inset-x-0 z-[45] flex justify-center px-3 ${bottomClass}`} role="region" aria-label={title}>
      <div className="sheet-up flex w-full max-w-lg items-center gap-3 rounded-2xl border border-ink/10 bg-white py-2.5 pl-3 pr-1.5 shadow-[0_12px_32px_-16px_rgba(43,34,51,.45)]">
        {icon}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold leading-tight">{title}</p>
          <p className="text-xs text-muted leading-tight line-clamp-2">{text}</p>
        </div>
        {action}
        <button onClick={onDismiss} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-muted hover:bg-ink/5" aria-label="Chiudi, più tardi">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

const SNOOZE_DAYS = 7;

/**
 * Invito a installare l'app.
 * Android / Chrome (anche da computer): un tocco su «Installa» apre l'installazione del browser.
 * iPhone e browser senza installazione automatica: «Come fare» mostra i passaggi solo se richiesti.
 */
export function InstallBar({ onClose, bottomClass = "bottom-3 safe-bottom" }: { onClose: () => void; bottomClass?: string }) {
  const [mode, setMode] = useState<InstallMode>(installMode());
  const [help, setHelp] = useState(false);
  useEffect(() => onInstallAvailable(() => setMode(installMode())), []);
  useEffect(() => { if (mode === "installed") onClose(); }, [mode, onClose]);
  if (mode === "installed" || mode === "desktop") return null;

  const dismiss = () => { snooze(INSTALL_SNOOZE, SNOOZE_DAYS); onClose(); };
  const icon = <img src="/icons/icon-192.png" alt="" className="h-10 w-10 shrink-0 rounded-xl" />;

  if (help) return <InstallPopup onClose={() => { snooze(INSTALL_SNOOZE, SNOOZE_DAYS); onClose(); }} />;

  return (
    <Bar
      bottomClass={bottomClass}
      icon={icon}
      title="Installa la tessera"
      text={mode === "native" ? "La trovi tra le tue app" : "Sempre a portata di mano"}
      onDismiss={dismiss}
      action={mode === "native" ? (
        <button className="btn-primary min-h-10 shrink-0 rounded-xl px-3.5 text-sm" onClick={async () => {
          if (await promptInstall()) { toast("App installata! La trovi tra le tue app 🎉"); onClose(); }
        }}><Download className="h-4 w-4" /> Installa</button>
      ) : (
        <button className="btn-primary min-h-10 shrink-0 rounded-xl px-3.5 text-sm" onClick={() => setHelp(true)}>Come fare</button>
      )}
    />
  );
}

/** Invito ad attivare le notifiche: la richiesta del telefono parte dal tocco su «Attiva» */
export function PushBar({ onClose, onChange, bottomClass = "bottom-3 safe-bottom" }: { onClose: () => void; onChange?: (s: PushState) => void; bottomClass?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Bar
      bottomClass={bottomClass}
      icon={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold text-white"><BellRing className="h-5 w-5" /></span>}
      title="Attiva le notifiche"
      text="Promemoria e premi pronti"
      onDismiss={() => { snooze(PUSH_SNOOZE, SNOOZE_DAYS); onClose(); }}
      action={
        <button className="btn-primary min-h-10 shrink-0 rounded-xl px-3.5 text-sm" disabled={busy} onClick={async () => {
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
        }}>{busy ? <Spinner className="h-4 w-4" /> : "Attiva"}</button>
      }
    />
  );
}
