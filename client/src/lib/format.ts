import { waDigits } from "@shared/phone";

/**
 * Link WhatsApp con messaggio già scritto.
 * Usiamo direttamente api.whatsapp.com (non wa.me): il reindirizzamento di wa.me riscrive il testo
 * (spazi in "+", emoji rotte) e l'app WhatsApp per computer poi tronca il messaggio.
 */
export function waLink(phone: string, text: string) {
  const digits = waDigits(phone);
  // codifica anche ' ! ( ) * che alcune versioni dell'app leggono male
  const msg = encodeURIComponent(text.normalize("NFC")).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
  return `https://api.whatsapp.com/send?${digits ? `phone=${digits}&` : ""}text=${msg}`;
}

/**
 * Copia il messaggio negli appunti quando si apre WhatsApp: se l'app (es. WhatsApp per Mac)
 * mostra il testo a metà, basta incollarlo.
 */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Testo WhatsApp: titolo in grassetto e messaggio sotto, come la notifica */
export function waMessage(title: string, body: string) {
  const t = title.trim();
  return t ? `*${t}*\n${body}` : body;
}

export function relativeDays(iso: string | null): string {
  if (!iso) return "mai";
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "oggi";
  if (days === 1) return "ieri";
  return `${days} giorni fa`;
}

export function timeAgo(iso: string): string {
  const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (m < 1) return "adesso";
  if (m < 60) return `${m} min fa`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h fa`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ieri" : `${d} giorni fa`;
}

/** Converte ISO -> valore per <input type="datetime-local"> in ora italiana */
export function isoToLocalInput(iso: string | null): string {
  if (!iso) return "";
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Rome", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
