import type { WeekHours } from "@shared/hours";
import { DEFAULT_RULES, DEFAULT_TEMPLATES } from "@shared/rules";
import { DEFAULT_SERVICES } from "@shared/agenda";

// Dati reali dell'attività (fonte: sito ufficiale, Google Maps, registro imprese).
// Tutto modificabile dall'area /admin > Impostazioni.
const h = (open: string, close: string) => ({ open, close });
export const DEFAULT_HOURS: WeekHours = [
  [h("14:00", "19:00")],  // Lunedì
  [h("09:00", "17:00")],  // Martedì
  [h("09:00", "17:00")],  // Mercoledì
  [h("09:00", "17:00")],  // Giovedì
  [h("09:00", "17:00")],  // Venerdì
  [h("09:00", "13:00")],  // Sabato
  [],                      // Domenica: chiuso
];

export const DEFAULT_SETTINGS = {
  id: 1,
  businessName: "Toelettatura Glamour Dogs",
  legalName: "Toelettatura Glamour Dogs di Rizzi Debora",
  vatNumber: "01371540327",
  address: "Via Flavia 9, 34148 Trieste (TS)",
  mapsUrl: "https://www.google.com/maps/search/?api=1&query=Toelettatura+Glamour+Dogs+Via+Flavia+9+Trieste&query_place_id=ChIJqUJJs3Rre0cRB8aDmk9jNXE",
  whatsapp: "+393472573003",
  instagram: "https://www.instagram.com/toelettatura_glamour_dogs/",
  facebook: "https://www.facebook.com/toelettaturaglamourdogstrieste/",
  tiktok: "",
  hours: DEFAULT_HOURS,
  stampsRequired: 10,
  rewardDescription: "Bagno Omaggio",
  whatsappTemplate: "Ciao! Sono {nome}, vorrei prenotare un appuntamento per {cane}.",
  logoDataUrl: "",
  adminPinHash: "",
  rules: DEFAULT_RULES,
  templates: DEFAULT_TEMPLATES,
  services: DEFAULT_SERVICES,
};
