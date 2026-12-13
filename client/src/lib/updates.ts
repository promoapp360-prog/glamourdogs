import { toast } from "@/components/ui";

/**
 * Aggiornamento automatico dell'app installata.
 * Il telefono tiene l'app "addormentata" in memoria anche per giorni: quando il cliente la riapre
 * (o ogni 30 minuti) controlliamo se è uscita una versione nuova e ricarichiamo la pagina.
 * Nell'area admin non ricarichiamo da soli (si potrebbero perdere modifiche): proponiamo il pulsante.
 */
let checking = false;
let notified = false;

async function check() {
  if (checking || __APP_VERSION__ === "dev" || !navigator.onLine) return;
  checking = true;
  try {
    const r = await fetch("/api/version", { cache: "no-store" });
    const { version } = await r.json();
    if (!version || version === "dev" || version === __APP_VERSION__) return;
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update().catch(() => {});
    const busy = document.activeElement instanceof HTMLInputElement || document.activeElement instanceof HTMLTextAreaElement
      || !!document.querySelector('[role="dialog"]');
    if (location.pathname.startsWith("/admin") || busy) {
      if (!notified) {
        notified = true;
        toast("È disponibile un aggiornamento: chiudi e riapri l'app, oppure ricarica la pagina.");
      }
      return;
    }
    location.reload();
  } catch { /* offline: riproveremo */ } finally { checking = false; }
}

export function startUpdateChecks() {
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") check(); });
  window.addEventListener("focus", check);
  setInterval(check, 30 * 60_000);
  setTimeout(check, 5_000);
}
