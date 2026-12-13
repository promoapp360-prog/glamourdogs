import { z } from "zod";

export const registerSchema = z.object({
  phone: z.string().min(6, "Inserisci il numero di telefono"),
  firstName: z.string().trim().max(60).optional().default(""),
  lastName: z.string().trim().max(60).optional().default(""),
  dogName: z.string().trim().max(60).optional().default(""),
  dogs: z.array(z.string().trim().max(40)).max(8).optional(),
  privacy: z.boolean().optional(),
});

export const slotSchema = z.object({
  open: z.string().regex(/^\d{2}:\d{2}$/),
  close: z.string().regex(/^\d{2}:\d{2}$/),
});

export const ruleSchema = z.object({
  auto: z.boolean(),
  title: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(500),
  param: z.number().int().min(0).max(365),
});

export const settingsUpdateSchema = z.object({
  businessName: z.string().trim().min(1).max(80),
  legalName: z.string().trim().max(120),
  vatNumber: z.string().trim().max(32),
  address: z.string().trim().max(200),
  mapsUrl: z.string().trim().max(500),
  whatsapp: z.string().trim().max(30),
  instagram: z.string().trim().max(300),
  facebook: z.string().trim().max(300),
  tiktok: z.string().trim().max(300),
  hours: z.array(z.array(slotSchema).max(3)).length(7),
  stampsRequired: z.number().int().min(3).max(30),
  rewardDescription: z.string().trim().min(1).max(80),
  whatsappTemplate: z.string().trim().max(300),
  logoDataUrl: z.string().max(400_000).refine((s) => s === "" || s.startsWith("data:image/"), "Logo non valido"),
  rules: z.object({ inactive: ruleSchema, nearReward: ruleSchema, dayBefore: ruleSchema, hoursBefore: ruleSchema }),
  services: z.array(z.object({
    id: z.string().trim().min(1).max(40),
    name: z.string().trim().min(1).max(60),
    minutes: z.number().int().min(5).max(480),
    price: z.number().min(0).max(9999).nullable(),
  })).min(1).max(40),
  templates: z.array(z.object({
    id: z.string().trim().min(1).max(40),
    label: z.string().trim().min(1).max(40),
    title: z.string().trim().min(1).max(80),
    text: z.string().trim().min(1).max(500),
  })).max(20),
}).partial();

export const customerUpdateSchema = z.object({
  firstName: z.string().trim().min(1).max(60),
  lastName: z.string().trim().max(60),
  dogName: z.string().trim().max(60),
  dogs: z.array(z.string().trim().max(40)).max(8),
  phone: z.string().trim().min(6),
  lastVisitAt: z.string().datetime({ offset: true }).nullable(),
  nextAppointmentAt: z.string().datetime({ offset: true }).nullable(),
  reminderOffsets: z.array(z.number().int().min(5).max(10080)).max(6),
}).partial();

export const notifySchema = z.object({
  target: z.enum(["all", "selected"]),
  customerIds: z.array(z.number().int()).optional().default([]),
  title: z.string().trim().min(1).max(80),
  body: z.string().trim().min(1).max(500),
});

const dateOrNull = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().or(z.literal("").transform(() => null));
export const announcementSchema = z.object({
  title: z.string().trim().min(1, "Inserisci un titolo").max(100),
  body: z.string().trim().max(600).default(""),
  tone: z.enum(["viola", "oro", "verde"]).default("viola"),
  showWhatsapp: z.boolean().default(false),
  active: z.boolean().default(true),
  startsOn: dateOrNull.optional().default(null),
  endsOn: dateOrNull.optional().default(null),
  sortOrder: z.number().int().min(-1000).max(1000).default(0),
});

export interface AnnouncementDTO {
  id: number; title: string; body: string; tone: "viola" | "oro" | "verde"; showWhatsapp: boolean;
  active: boolean; startsOn: string | null; endsOn: string | null; sortOrder: number; createdAt: string;
}

/** Variabili che richiedono un cliente collegato (non mostrate nella pagina pubblica). */
export const PERSONAL_VARS = /\{(nome|cognome|cane|punti|mancanti|ora_appuntamento|data_appuntamento)\}/;

/** Dati pubblici dell'attività esposti al client. */
export interface PublicSettings {
  businessName: string; legalName: string; vatNumber: string; address: string; mapsUrl: string;
  whatsapp: string; instagram: string; facebook: string; tiktok: string;
  hours: import("./hours").WeekHours; stampsRequired: number; rewardDescription: string;
  whatsappTemplate: string; logoDataUrl: string;
  /** Indirizzo pubblico dell'app (dominio del cliente), usato nei QR code */
  publicUrl: string;
}

export const appointmentCreateSchema = z.object({
  customerId: z.number().int(),
  serviceId: z.string().max(40),
  startsAt: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(300).optional().default(""),
  dogName: z.string().trim().max(120).optional(),
  reminderOffsets: z.array(z.number().int().min(5).max(10080)).max(6).optional(),
  force: z.boolean().optional(),
});
export const appointmentUpdateSchema = z.object({
  serviceId: z.string().max(40),
  startsAt: z.string().datetime({ offset: true }),
  notes: z.string().trim().max(300),
  dogName: z.string().trim().max(120),
  reminded: z.boolean(),
  status: z.enum(["booked", "done", "cancelled"]),
  force: z.boolean(),
}).partial();
