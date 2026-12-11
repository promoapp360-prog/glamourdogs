/**
 * Normalizza un numero di telefono in formato internazionale (+39...).
 * Restituisce null se il numero non è valido.
 */
export function normalizePhone(input: string): string | null {
  if (!input) return null;
  let s = input.trim().replace(/[\s\-().\/]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) {
    // numeri italiani senza prefisso: cellulari (3xx) e fissi (0xx)
    if (/^[03]\d{5,10}$/.test(s)) s = "+39" + s;
    else if (/^39[03]\d{5,10}$/.test(s) && s.length >= 11) s = "+" + s;
    else return null;
  }
  if (!/^\+\d{8,15}$/.test(s)) return null;
  return s;
}

/** Formato leggibile: +39 347 257 3003 */
export function formatPhone(e164: string): string {
  const m = e164.match(/^\+39(3\d{2})(\d{3})(\d{3,5})$/);
  if (m) return `+39 ${m[1]} ${m[2]} ${m[3]}`;
  const it = e164.match(/^\+39(\d+)$/);
  if (it) return `+39 ${it[1]}`;
  return e164;
}

/** Cifre per i link wa.me (senza +). */
export function waDigits(phone: string): string {
  const n = normalizePhone(phone);
  return (n ?? phone).replace(/\D/g, "");
}
