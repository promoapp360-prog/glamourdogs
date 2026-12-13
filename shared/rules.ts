export type RuleId = "inactive" | "nearReward" | "dayBefore" | "hoursBefore";
export const RULE_IDS: RuleId[] = ["inactive", "nearReward", "dayBefore", "hoursBefore"];

export interface RuleConfig {
  auto: boolean;      // true = invio automatico, false = manuale assistito
  title: string;
  text: string;
  param: number;      // giorni (inactive), punti mancanti max (nearReward), ore (hoursBefore); ignorato per dayBefore
}
export type RulesConfig = Record<RuleId, RuleConfig>;

export const RULE_META: Record<RuleId, { name: string; description: string; paramLabel?: string; paramMin?: number; paramMax?: number }> = {
  inactive: {
    name: "Cliente assente da tempo",
    description: "Clienti che non vengono da almeno X giorni.",
    paramLabel: "Giorni di assenza", paramMin: 1, paramMax: 365,
  },
  nearReward: {
    name: "Vicino al premio",
    description: "Clienti a cui mancano pochi timbri per il premio.",
    paramLabel: "Timbri mancanti (massimo)", paramMin: 1, paramMax: 5,
  },
  dayBefore: {
    name: "Promemoria giorno prima",
    description: "Clienti con un appuntamento fissato per domani.",
  },
  hoursBefore: {
    name: "Promemoria poche ore prima",
    description: "Clienti con un appuntamento nelle prossime X ore.",
    paramLabel: "Ore di anticipo", paramMin: 1, paramMax: 12,
  },
};

export const DEFAULT_RULES: RulesConfig = {
  inactive: {
    auto: false, param: 30, title: "Ci manchi! 🐾",
    text: "Ciao {nome}, è da un po' che non vediamo {cane}! Prenota un bagnetto: hai già {punti} timbri sulla tua tessera.",
  },
  nearReward: {
    auto: false, param: 2, title: "Il premio è vicino! 🎁",
    text: "Ciao {nome}, ti mancano solo {mancanti} timbri per il tuo {premio}. Ti aspettiamo con {cane}!",
  },
  dayBefore: {
    auto: false, param: 1, title: "Promemoria appuntamento",
    text: "Ciao {nome}, ti ricordiamo l'appuntamento di domani alle {ora_appuntamento} per {cane}. A domani!",
  },
  hoursBefore: {
    auto: false, param: 3, title: "Ci vediamo tra poco! ✂️",
    text: "Ciao {nome}, ti aspettiamo oggi alle {ora_appuntamento} con {cane}.",
  },
};

export const TEMPLATE_VARS = ["{nome}", "{cognome}", "{cane}", "{punti}", "{mancanti}", "{premio}", "{ora_appuntamento}", "{data_appuntamento}", "{servizio}", "{attivita}"];

export interface TemplateContext {
  firstName: string; lastName: string; dogName: string; points: number;
  stampsRequired: number; reward: string; businessName: string;
  nextAppointmentAt: Date | string | null;
  service?: string;
}

export function renderTemplate(tpl: string, c: TemplateContext): string {
  const appt = c.nextAppointmentAt ? new Date(c.nextAppointmentAt) : null;
  const time = appt ? new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" }).format(appt) : "";
  const date = appt ? new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", weekday: "long", day: "numeric", month: "long" }).format(appt) : "";
  const missing = Math.max(0, c.stampsRequired - c.points);
  const map: Record<string, string> = {
    nome: c.firstName, cognome: c.lastName, cane: c.dogName || "il tuo cane",
    punti: String(c.points), mancanti: String(missing), premio: c.reward,
    ora_appuntamento: time, data_appuntamento: date, attivita: c.businessName,
    servizio: c.service || "appuntamento",
  };
  return tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in map ? map[k] : m));
}

/** Promemoria programmabili per appuntamento: minuti prima */
export const REMINDER_OPTIONS: { minutes: number; label: string }[] = [
  { minutes: 30, label: "30 minuti prima" },
  { minutes: 60, label: "1 ora prima" },
  { minutes: 120, label: "2 ore prima" },
  { minutes: 180, label: "3 ore prima" },
  { minutes: 1440, label: "Il giorno prima" },
];

/** Modelli di messaggio pronti, modificabili da Impostazioni e usati nella scheda cliente */
export interface MessageTemplate { id: string; label: string; title: string; text: string }

export const DEFAULT_TEMPLATES: MessageTemplate[] = [
  { id: "conferma", label: "Conferma appuntamento", title: "Appuntamento confermato ✓",
    text: "Ciao {nome}, ti confermiamo l'appuntamento per {cane}: {servizio}, {data_appuntamento} alle {ora_appuntamento}. A presto! 🐾" },
  { id: "promemoria", label: "Promemoria appuntamento", title: "Promemoria appuntamento",
    text: "Ciao {nome}, ti ricordiamo l'appuntamento di {data_appuntamento} alle {ora_appuntamento} per {cane}. Ti aspettiamo!" },
  { id: "spostato", label: "Appuntamento spostato", title: "Appuntamento spostato",
    text: "Ciao {nome}, il tuo appuntamento è stato spostato a {data_appuntamento} alle {ora_appuntamento}. Per qualsiasi dubbio scrivici!" },
  { id: "pronto", label: "Cane pronto", title: "{cane} è pronto! 🐶",
    text: "Ciao {nome}, {cane} è pronto e profumato: puoi passare a prenderlo quando vuoi." },
  { id: "timbri", label: "Situazione timbri", title: "La tua tessera 🐾",
    text: "Ciao {nome}! Hai {punti} timbri sulla tua tessera {attivita}: ti mancano {mancanti} timbri al {premio}." },
];

/** Testo di conferma usato prima dell'agenda: se è rimasto quello, viene aggiornato con {servizio} */
export const OLD_CONFIRM_TEXT = "Ciao {nome}, ti confermiamo l'appuntamento di {data_appuntamento} alle {ora_appuntamento} per {cane}. A presto! 🐾";
