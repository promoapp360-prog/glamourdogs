/** Servizi prenotabili in agenda (modificabili da Impostazioni) */
export interface Service { id: string; name: string; minutes: number; price: number | null }

export const DEFAULT_SERVICES: Service[] = [
  { id: "bagno", name: "Bagno e asciugatura", minutes: 60, price: null },
  { id: "bagno-taglio", name: "Bagno e taglio completo", minutes: 120, price: null },
  { id: "tosatura", name: "Tosatura", minutes: 90, price: null },
  { id: "forbice", name: "Taglio a forbice", minutes: 120, price: null },
  { id: "stripping", name: "Stripping", minutes: 120, price: null },
  { id: "cucciolo", name: "Primo bagnetto cucciolo", minutes: 45, price: null },
  { id: "igiene", name: "Taglio igienico (muso, zampe, zona intima)", minutes: 30, price: null },
  { id: "unghie", name: "Taglio unghie", minutes: 15, price: null },
  { id: "orecchie", name: "Pulizia orecchie", minutes: 15, price: null },
  { id: "antiparassitario", name: "Trattamento antiparassitario", minutes: 30, price: null },
];

export type AppointmentStatus = "booked" | "done" | "cancelled";

export interface AppointmentDTO {
  id: number; customerId: number; serviceId: string; serviceName: string; minutes: number;
  startsAt: string; notes: string; status: AppointmentStatus;
  /** Cane (o cani) di questo appuntamento */
  dogName: string;
  /** Promemoria mandato a mano su WhatsApp */
  remindedAt: string | null;
  /** Il cliente riceve da solo il promemoria: ha le notifiche attive e un promemoria programmato */
  autoReminder: boolean;
  customer: { id: number; firstName: string; lastName: string; dogName: string; dogs: string[]; phone: string };
}

/** YYYY-MM-DD + n giorni (aritmetica di calendario, senza fusi) */
export function addDays(dateKey: string, n: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** 0 = lunedì … 6 = domenica */
export function weekdayIndex(dateKey: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export const formatMinutes = (m: number) => (m < 60 ? `${m} min` : m % 60 === 0 ? `${m / 60} h` : `${Math.floor(m / 60)} h ${m % 60} min`);

/** ["Luna", "Rocky", "Bob"] → "Luna, Rocky e Bob" */
export function joinDogs(dogs: string[]): string {
  const d = dogs.map((x) => x.trim()).filter(Boolean);
  return d.length <= 1 ? d[0] ?? "" : `${d.slice(0, -1).join(", ")} e ${d[d.length - 1]}`;
}
