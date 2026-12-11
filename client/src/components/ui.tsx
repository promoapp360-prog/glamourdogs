import { useEffect, useState, type ReactNode } from "react";
import { Lock, X } from "lucide-react";

/** Icona zampa usata per i timbri */
export function PawIcon({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="-80 -90 160 175" className={className} aria-hidden={title ? undefined : true} role={title ? "img" : undefined} fill="currentColor">
      {title && <title>{title}</title>}
      <ellipse cx="0" cy="38" rx="50" ry="42" />
      <ellipse cx="-58" cy="-18" rx="20" ry="26" transform="rotate(-18 -58 -18)" />
      <ellipse cx="-22" cy="-54" rx="20" ry="27" transform="rotate(-6 -22 -54)" />
      <ellipse cx="22" cy="-54" rx="20" ry="27" transform="rotate(6 22 -54)" />
      <ellipse cx="58" cy="-18" rx="20" ry="26" transform="rotate(18 58 -18)" />
    </svg>
  );
}

export function Logo({ src, name, size = 48 }: { src?: string; name: string; size?: number }) {
  if (src) return <img src={src} alt={name} width={size} height={size} className="rounded-2xl object-contain bg-white" style={{ width: size, height: size }} />;
  return <img src="/icons/icon.svg" alt="" width={size} height={size} style={{ width: size, height: size }} />;
}

/** Pannello che sale dal basso (comodo da usare con il pollice) */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="absolute inset-0 bg-ink/40 fade-in" onClick={onClose} aria-label="Chiudi" />
      <div className="relative w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-t-[28px] bg-cream sheet-up safe-bottom">
        <div className="sticky top-0 z-10 flex items-center justify-between bg-cream/95 backdrop-blur px-5 pt-3 pb-3 border-b border-ink/5">
          <div className="absolute left-1/2 top-1.5 h-1.5 w-10 -translate-x-1/2 rounded-full bg-ink/15" />
          <h2 className="font-display text-xl font-semibold pt-2">{title}</h2>
          <button onClick={onClose} className="mt-1 grid h-10 w-10 place-items-center rounded-full hover:bg-ink/5" aria-label="Chiudi">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

// ── Toast ──
type ToastMsg = { id: number; text: string; tone: "ok" | "err" };
let push: ((t: ToastMsg) => void) | null = null;
export function toast(text: string, tone: "ok" | "err" = "ok") {
  push?.({ id: Date.now() + Math.random(), text, tone });
}
export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    push = (t) => {
      setItems((x) => [...x, t]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== t.id)), 3200);
    };
    return () => { push = null; };
  }, []);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-4 safe-top" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`fade-in pointer-events-auto max-w-md rounded-2xl px-4 py-3 text-sm font-bold shadow-lg ${t.tone === "ok" ? "bg-ink text-cream" : "bg-closed text-white"}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function Spinner({ className = "h-6 w-6" }: { className?: string }) {
  return <span className={`inline-block animate-spin rounded-full border-[3px] border-current border-r-transparent ${className}`} role="status" aria-label="Caricamento" />;
}

export function Footer({ legalName, vat }: { legalName: string; vat: string }) {
  return (
    <footer className="px-6 pt-6 pb-32 text-center text-xs text-muted space-y-1.5">
      {legalName && <p>{legalName}{vat && <> · <span className="whitespace-nowrap">P.IVA {vat}</span></>}</p>}
      <p><a href="/privacy" className="underline underline-offset-2">Privacy</a></p>
      <p>Realizzato da <a href="https://promoapp.it" target="_blank" rel="noopener" className="font-bold underline underline-offset-2">PromoApp</a></p>
      <p className="pt-3">
        <a href="/admin" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-ink/10 px-4 font-bold text-muted hover:text-plum hover:border-plum/30 transition">
          <Lock className="h-3.5 w-3.5" aria-hidden /> Area gestionale
        </a>
      </p>
    </footer>
  );
}
