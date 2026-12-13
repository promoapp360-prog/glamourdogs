import {
  pgTable, serial, integer, text, varchar, timestamp, jsonb, uniqueIndex, index,
} from "drizzle-orm/pg-core";
import type { WeekHours } from "./hours";
import type { MessageTemplate, RulesConfig } from "./rules";
import type { Service } from "./agenda";

/** Impostazioni dell'attività: una sola riga (id = 1). */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey(),
  businessName: text("business_name").notNull(),
  legalName: text("legal_name").notNull().default(""),
  vatNumber: text("vat_number").notNull().default(""),
  address: text("address").notNull().default(""),
  mapsUrl: text("maps_url").notNull().default(""),
  whatsapp: text("whatsapp").notNull().default(""),
  instagram: text("instagram").notNull().default(""),
  facebook: text("facebook").notNull().default(""),
  tiktok: text("tiktok").notNull().default(""),
  hours: jsonb("hours").$type<WeekHours>().notNull(),
  stampsRequired: integer("stamps_required").notNull().default(10),
  rewardDescription: text("reward_description").notNull().default("Bagno Omaggio"),
  whatsappTemplate: text("whatsapp_template").notNull().default(""),
  logoDataUrl: text("logo_data_url").notNull().default(""),
  adminPinHash: text("admin_pin_hash").notNull().default(""),
  rules: jsonb("rules").$type<RulesConfig>().notNull(),
  templates: jsonb("templates").$type<MessageTemplate[]>(),
  services: jsonb("services").$type<Service[]>(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const customers = pgTable("customers", {
  id: serial("id").primaryKey(),
  firstName: text("first_name").notNull(),
  lastName: text("last_name").notNull(),
  phone: varchar("phone", { length: 20 }).notNull(),
  /** Tutti i cani, per esteso ("Luna e Rocky"): è il testo usato in elenchi e messaggi */
  dogName: text("dog_name").notNull().default(""),
  /** I cani uno per uno */
  dogs: jsonb("dogs").$type<string[]>().notNull().default([]),
  points: integer("points").notNull().default(0),
  rewardsRedeemed: integer("rewards_redeemed").notNull().default(0),
  lastVisitAt: timestamp("last_visit_at", { withTimezone: true }),
  nextAppointmentAt: timestamp("next_appointment_at", { withTimezone: true }),
  /** Promemoria programmati: minuti prima dell'appuntamento (es. [30, 60, 120]) */
  reminderOffsets: jsonb("reminder_offsets").$type<number[]>().notNull().default([]),
  /** Servizio del prossimo appuntamento (per i messaggi: variabile {servizio}) */
  nextService: text("next_service").notNull().default(""),
  /** Cane del prossimo appuntamento (vuoto = tutti) */
  nextDog: text("next_dog").notNull().default(""),
  qrToken: varchar("qr_token", { length: 32 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  uniqueIndex("customers_phone_uq").on(t.phone),
  uniqueIndex("customers_qr_uq").on(t.qrToken),
]);

/** Storico movimenti punti. type: add | remove | redeem */
export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  type: varchar("type", { length: 16 }).notNull(),
  delta: integer("delta").notNull(),
  pointsAfter: integer("points_after").notNull(),
  note: text("note").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("transactions_customer_idx").on(t.customerId)]);

/** Avvisi in-app (campanella). source: manual | rule:<id> */
export const notifications = pgTable("notifications", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  body: text("body").notNull(),
  source: varchar("source", { length: 32 }).notNull().default("manual"),
  pushSent: integer("push_sent").notNull().default(0),
  readAt: timestamp("read_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("notifications_customer_idx").on(t.customerId)]);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("push_endpoint_uq").on(t.endpoint), index("push_customer_idx").on(t.customerId)]);

/** Registro invii delle regole automatiche: impedisce doppi invii per lo stesso evento. */
export const ruleDispatches = pgTable("rule_dispatches", {
  id: serial("id").primaryKey(),
  rule: varchar("rule", { length: 32 }).notNull(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  eventKey: text("event_key").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [uniqueIndex("rule_dispatch_uq").on(t.rule, t.customerId, t.eventKey)]);

/** Agenda: ogni riga è un appuntamento. customers.nextAppointmentAt viene tenuto allineato al prossimo. */
export const appointments = pgTable("appointments", {
  id: serial("id").primaryKey(),
  customerId: integer("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
  serviceId: varchar("service_id", { length: 40 }).notNull().default(""),
  serviceName: text("service_name").notNull().default("Appuntamento"),
  minutes: integer("minutes").notNull().default(60),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  dogName: text("dog_name").notNull().default(""),
  notes: text("notes").notNull().default(""),
  /** Quando il promemoria è stato mandato a mano (WhatsApp) */
  remindedAt: timestamp("reminded_at", { withTimezone: true }),
  status: varchar("status", { length: 12 }).notNull().default("booked"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("appointments_start_idx").on(t.startsAt), index("appointments_customer_idx").on(t.customerId)]);
export type Appointment = typeof appointments.$inferSelect;

/** Bacheca: avvisi in evidenza sulla tessera, gestiti dall'admin. Date in formato YYYY-MM-DD (ora italiana). */
export const announcements = pgTable("announcements", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  tone: varchar("tone", { length: 16 }).notNull().default("viola"),
  showWhatsapp: integer("show_whatsapp").notNull().default(0),
  active: integer("active").notNull().default(1),
  startsOn: varchar("starts_on", { length: 10 }),
  endsOn: varchar("ends_on", { length: 10 }),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Chiave/valore di sistema (es. chiavi VAPID generate automaticamente). */
export const appKv = pgTable("app_kv", {
  key: varchar("key", { length: 64 }).primaryKey(),
  value: text("value").notNull(),
});

export type Settings = typeof settings.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
