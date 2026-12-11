import { Gift, Sparkles } from "lucide-react";
import { PawIcon } from "./ui";

export function StampGrid({ points, total, animateLast = false }: { points: number; total: number; animateLast?: boolean }) {
  const filled = Math.min(points, total);
  const cols = total <= 8 ? 4 : 5;
  return (
    <ol className="grid gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }} aria-label={`${filled} timbri su ${total}`}>
      {Array.from({ length: total }, (_, i) => {
        const on = i < filled;
        const isPrize = i === total - 1;
        return (
          <li key={i} className={`relative aspect-square rounded-2xl grid place-items-center border-2 transition
            ${on ? "bg-gold-soft border-gold/60 text-plum" : isPrize ? "border-dashed border-gold/60 text-gold/70 bg-white/50" : "border-dashed border-cream/40 text-cream/40"}`}>
            {on ? (
              <PawIcon className={`h-[58%] w-[58%] ${animateLast && i === filled - 1 ? "stamp-in" : ""}`} />
            ) : isPrize ? (
              <Gift className="h-[48%] w-[48%]" aria-hidden />
            ) : (
              <span className="font-display text-lg font-semibold">{i + 1}</span>
            )}
            <span className="sr-only">{on ? `Timbro ${i + 1} ottenuto` : `Timbro ${i + 1} da ottenere`}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function progressMessage(points: number, total: number, reward: string) {
  const missing = total - points;
  if (missing <= 0) return { text: `Premio sbloccato: ${reward}! Mostra la tessera in negozio.`, done: true };
  if (missing === 1) return { text: `Ti manca 1 solo timbro al tuo ${reward}!`, done: false };
  return { text: `Ti mancano ${missing} timbri al tuo ${reward}!`, done: false };
}

export function ProgressLine({ points, total, reward }: { points: number; total: number; reward: string }) {
  const { text, done } = progressMessage(points, total, reward);
  const pct = Math.min(100, (points / total) * 100);
  return (
    <div>
      <div className="flex items-start gap-2 text-cream">
        {done ? <Sparkles className="h-5 w-5 shrink-0 text-gold-soft" /> : <Gift className="h-5 w-5 shrink-0 text-gold-soft" />}
        <p className="font-bold leading-snug">{text}</p>
      </div>
      <div className="mt-3 h-2 rounded-full bg-cream/20 overflow-hidden" aria-hidden>
        <div className="h-full rounded-full bg-gold transition-all duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
