import { describe, expect, it } from "vitest";
import { normalizePhone, formatPhone } from "../shared/phone";
import { openStatus, romeWallTimeToDate, dateToRomeWall } from "../shared/hours";
import { renderTemplate } from "../shared/rules";

describe("normalizePhone", () => {
  it.each([
    ["333 123 4567", "+393331234567"],
    ["+39 333-123-4567", "+393331234567"],
    ["0039 3331234567", "+393331234567"],
    ["393331234567", "+393331234567"],
    ["040 123456", "+39040123456"],
    ["+44 7700 900123", "+447700900123"],
  ])("%s → %s", (input, out) => expect(normalizePhone(input)).toBe(out));
  it("rifiuta numeri non validi", () => {
    expect(normalizePhone("abc")).toBeNull();
    expect(normalizePhone("12345")).toBeNull();
  });
  it("formatta per la lettura", () => expect(formatPhone("+393472573003")).toBe("+39 347 257 3003"));
});

const hours = [
  [{ open: "14:00", close: "19:00" }], [{ open: "09:00", close: "17:00" }], [{ open: "09:00", close: "17:00" }],
  [{ open: "09:00", close: "17:00" }], [{ open: "09:00", close: "17:00" }], [{ open: "09:00", close: "13:00" }], [],
];

describe("openStatus (Europe/Rome)", () => {
  it("aperto il martedì alle 10 ora italiana", () => {
    expect(openStatus(hours, romeWallTimeToDate("2026-12-15", "10:00")).open).toBe(true);
  });
  it("chiuso la domenica, riapre lunedì", () => {
    const st = openStatus(hours, romeWallTimeToDate("2026-12-13", "11:00"));
    expect(st.open).toBe(false);
    expect(st.label).toContain("domani alle 14:00");
  });
  it("chiuso il lunedì mattina, apre alle 14", () => {
    expect(openStatus(hours, romeWallTimeToDate("2026-12-14", "10:00")).label).toBe("Chiuso · apre alle 14:00");
  });
  it("orario di chiusura escluso", () => {
    expect(openStatus(hours, romeWallTimeToDate("2026-12-12", "13:00")).open).toBe(false);
  });
});

describe("conversione ora italiana", () => {
  it("inverno (UTC+1)", () => expect(romeWallTimeToDate("2026-12-15", "10:30").toISOString()).toBe("2026-12-15T09:30:00.000Z"));
  it("estate (UTC+2)", () => expect(romeWallTimeToDate("2026-07-15", "10:30").toISOString()).toBe("2026-07-15T08:30:00.000Z"));
  it("andata e ritorno", () => expect(dateToRomeWall(romeWallTimeToDate("2026-03-29", "09:15"))).toEqual({ date: "2026-03-29", time: "09:15" }));
});

describe("renderTemplate", () => {
  it("sostituisce le variabili", () => {
    const out = renderTemplate("Ciao {nome}, {cane} ha {punti} timbri, ne mancano {mancanti} per il {premio} alle {ora_appuntamento}", {
      firstName: "Giulia", lastName: "Bianchi", dogName: "Birba", points: 8, stampsRequired: 10,
      reward: "Bagno Omaggio", businessName: "X", nextAppointmentAt: "2026-12-15T09:30:00.000Z",
    });
    expect(out).toBe("Ciao Giulia, Birba ha 8 timbri, ne mancano 2 per il Bagno Omaggio alle 10:30");
  });
  it("lascia intatte le variabili sconosciute", () => {
    expect(renderTemplate("{boh}", { firstName: "", lastName: "", dogName: "", points: 0, stampsRequired: 10, reward: "", businessName: "", nextAppointmentAt: null })).toBe("{boh}");
  });
});

import fs from "node:fs";
import path from "node:path";
describe("migrazioni", () => {
  // Su Replit la pubblicazione può aver già creato tabelle/colonne in produzione: ogni migrazione deve essere ripetibile
  it("sono tutte ripetibili (IF NOT EXISTS)", () => {
    const dir = path.resolve(__dirname, "../migrations");
    for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql"))) {
      const sql = fs.readFileSync(path.join(dir, f), "utf8");
      expect(sql, f).not.toMatch(/CREATE TABLE "(?!IF)/);
      expect(sql, f).not.toMatch(/CREATE (UNIQUE )?INDEX "/);
      expect(sql, f).not.toMatch(/ADD COLUMN "/);
      expect(sql.replace(/DO \$\$ BEGIN ALTER TABLE[^$]+\$\$;/g, ""), f).not.toMatch(/ADD CONSTRAINT/);
    }
  });
});
