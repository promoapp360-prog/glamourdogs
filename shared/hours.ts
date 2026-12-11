export const TIMEZONE = "Europe/Rome";

export interface TimeSlot { open: string; close: string } // "HH:MM"
/** Indice 0 = Lunedì ... 6 = Domenica */
export type WeekHours = TimeSlot[][];

export const DAY_NAMES = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];

/** Parti di data/ora nel fuso orario italiano. */
export function romeParts(date: Date = new Date()) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23",
  });
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  const wd = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(p.weekday);
  return {
    year: +p.year, month: +p.month, day: +p.day,
    hour: +p.hour, minute: +p.minute, dayIndex: wd,
    dateKey: `${p.year}-${p.month}-${p.day}`,
  };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + (m || 0);
};

export interface OpenStatus {
  open: boolean;
  label: string; // es. "Aperto ora · chiude alle 17:00"
}

export function openStatus(hours: WeekHours, now: Date = new Date()): OpenStatus {
  const { dayIndex, hour, minute } = romeParts(now);
  const cur = hour * 60 + minute;
  const today = hours[dayIndex] ?? [];
  for (const s of today) {
    if (cur >= toMin(s.open) && cur < toMin(s.close)) {
      return { open: true, label: `Aperto ora · chiude alle ${s.close}` };
    }
  }
  const later = today.find((s) => toMin(s.open) > cur);
  if (later) return { open: false, label: `Chiuso · apre alle ${later.open}` };
  for (let i = 1; i <= 7; i++) {
    const d = (dayIndex + i) % 7;
    const first = hours[d]?.[0];
    if (first) {
      const when = i === 1 ? "domani" : DAY_NAMES[d].toLowerCase();
      return { open: false, label: `Chiuso · apre ${when} alle ${first.open}` };
    }
  }
  return { open: false, label: "Chiuso" };
}

export function formatDayHours(slots: TimeSlot[]): string {
  if (!slots || slots.length === 0) return "Chiuso";
  return slots.map((s) => `${s.open}–${s.close}`).join(" / ");
}

/**
 * Converte data e ora "da muro" italiane (YYYY-MM-DD, HH:MM) in un Date UTC corretto,
 * gestendo ora legale/solare.
 */
export function romeWallTimeToDate(dateStr: string, timeStr: string): Date {
  const [y, mo, d] = dateStr.split("-").map(Number);
  const [h, mi] = timeStr.split(":").map(Number);
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // calcola lo scarto del fuso a quell'istante e correggi (due passaggi per i cambi d'ora)
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = romeParts(new Date(ts));
    const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
    ts = ts - (asUtc - guess);
  }
  return new Date(ts);
}

/** Restituisce { date: "YYYY-MM-DD", time: "HH:MM" } nel fuso italiano. */
export function dateToRomeWall(date: Date): { date: string; time: string } {
  const p = romeParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { date: p.dateKey, time: `${pad(p.hour)}:${pad(p.minute)}` };
}

export function formatRomeDateTime(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: TIMEZONE, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  }).format(new Date(date));
}

export function formatRomeDate(date: Date | string | null | undefined): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: TIMEZONE, day: "2-digit", month: "2-digit", year: "numeric",
  }).format(new Date(date));
}

export function formatRomeTime(date: Date | string | null | undefined): string {
  if (!date) return "";
  return new Intl.DateTimeFormat("it-IT", {
    timeZone: TIMEZONE, hour: "2-digit", minute: "2-digit",
  }).format(new Date(date));
}
