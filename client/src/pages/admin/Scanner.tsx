import { useEffect, useRef, useState } from "react";
import QrScanner from "qr-scanner";
import { X } from "lucide-react";

/** Scanner QR a schermo intero con la fotocamera posteriore */
export function Scanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!video.current) return;
    let done = false;
    const s = new QrScanner(video.current, (r) => {
      if (done) return;
      done = true;
      navigator.vibrate?.(60);
      onResult(r.data);
    }, { preferredCamera: "environment", highlightScanRegion: true, highlightCodeOutline: true, maxScansPerSecond: 8 });
    s.start().catch((e) => {
      const msg = String(e?.message ?? e);
      setError(/permission|denied|NotAllowed/i.test(msg)
        ? "Permesso fotocamera negato. Consenti l'accesso alla fotocamera dalle impostazioni del browser."
        : "Fotocamera non disponibile su questo dispositivo (serve HTTPS).");
    });
    return () => { s.stop(); s.destroy(); };
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-[70] bg-black" role="dialog" aria-label="Scanner QR">
      <video ref={video} className="h-full w-full object-cover" muted playsInline />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 pt-safe-4 text-white">
        <p className="font-bold drop-shadow">Inquadra il QR della tessera</p>
        <button onClick={onClose} className="grid h-12 w-12 place-items-center rounded-full bg-black/50" aria-label="Chiudi scanner"><X /></button>
      </div>
      {error && <p className="absolute inset-x-6 bottom-24 rounded-2xl bg-white p-4 text-center font-bold text-closed">{error}</p>}
    </div>
  );
}

/** Estrae il token dal contenuto del QR (URL /admin/c/<token> o token puro) */
export function tokenFromQr(text: string): string | null {
  const m = text.match(/\/admin\/c\/([a-f0-9]{32})/i) ?? text.match(/^([a-f0-9]{32})$/i);
  return m ? m[1] : null;
}
