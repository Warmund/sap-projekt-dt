// Eigene Sanktionsliste als CSV- oder Excel-Datei: Vorlage, Einlesen und Prüfen der Zeilen.
// Läuft im Browser (Vorschau) und auf dem Server (erneute Prüfung beim Übernehmen).
import { rowsOf } from "./csv";
import type { EtsCategory } from "./types";
import { CSV_LIST_PLACEHOLDER, ETS_ORDER } from "./workflow";
import { listNameProblem, UPLOADED_LIST_ID, type ExternalList, type ExternalListEntry } from "./lists";

export const MAX_UPLOAD_ROWS = 2000;

/** Spalten der Vorlage. Pflicht: Name, Land, ETS-Kategorie. */
export const TEMPLATE_COLUMNS = ["Name", "Land", "ETS-Kategorie", "BP-ID", "ERP-ID", "Region", "Referenz"] as const;
type Column = "name" | "country" | "ets" | "bpId" | "erpId" | "region" | "reference";

/** Erkannte Spaltenüberschriften (Groß-/Kleinschreibung und Satzzeichen egal), auch englisch und wie im SAP-Export. */
const HEADER_ALIASES: Record<Column, string[]> = {
  name: ["name", "customer name", "kundenname", "geschaftspartner", "business partner name"],
  country: ["land", "country"],
  ets: ["ets kategorie", "ets", "ets category", "kategorie"],
  bpId: ["bp id", "bp", "crm", "business partner id", "bp id gts"],
  erpId: ["erp id", "erp", "erp#"],
  region: ["region"],
  reference: ["referenz", "reference", "listenreferenz", "list reference"],
};

const normalizeHeader = (value: string) => value.toLocaleLowerCase("de").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/#/g, "#").replace(/[^a-z0-9#]+/g, " ").trim();

/** „ETS 4“, „ets4“ oder „ETS-4“ → ETS4. */
export function parseEts(value: string): EtsCategory | undefined {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return ETS_ORDER.find((ets) => ets === compact);
}

export type UploadError = { row: number; message: string };
export type ParsedUpload = { entries: ExternalListEntry[]; errors: UploadError[] };

/** Prüft die Zeilen einer Liste. Erste Zeile = Überschriften. */
export function parseListRows(rows: string[][]): ParsedUpload {
  const nonEmpty = rows.filter((row) => row.some((cell) => cell.trim() !== ""));
  const [header, ...data] = nonEmpty;
  if (!header) throw new Error("Die Datei ist leer.");
  const columns = new Map<Column, number>();
  header.forEach((title, index) => {
    const key = normalizeHeader(title);
    const column = (Object.keys(HEADER_ALIASES) as Column[]).find((c) => HEADER_ALIASES[c].includes(key));
    if (column && !columns.has(column)) columns.set(column, index);
  });
  const missing = (["name", "country", "ets"] as const).filter((c) => !columns.has(c));
  if (missing.length) {
    const labels = { name: "Name", country: "Land", ets: "ETS-Kategorie" };
    throw new Error(`Pflichtspalten fehlen: ${missing.map((c) => labels[c]).join(", ")}. Bitte die Vorlage verwenden.`);
  }
  if (!data.length) throw new Error("Die Datei enthält keine Einträge.");
  if (data.length > MAX_UPLOAD_ROWS) throw new Error(`Höchstens ${MAX_UPLOAD_ROWS} Einträge je Datei.`);
  const cell = (row: string[], column: Column) => { const index = columns.get(column); return index === undefined ? "" : (row[index] ?? "").trim(); };
  const entries: ExternalListEntry[] = [];
  const errors: UploadError[] = [];
  const seenBp = new Set<string>();
  data.forEach((row, index) => {
    const line = index + 2;
    const name = cell(row, "name"), country = cell(row, "country"), etsText = cell(row, "ets");
    const bpId = cell(row, "bpId");
    const fail = (message: string) => errors.push({ row: line, message });
    if (!name) return fail("Name fehlt.");
    if (!country) return fail("Land fehlt.");
    const ets = parseEts(etsText);
    if (!ets) return fail(etsText ? `Unbekannte ETS-Kategorie „${etsText}“.` : "ETS-Kategorie fehlt.");
    if ([name, country, bpId, cell(row, "erpId"), cell(row, "region"), cell(row, "reference")].some((value) => value.length > 300)) return fail("Ein Feld ist länger als 300 Zeichen.");
    if (bpId && seenBp.has(bpId)) return fail(`BP-ID ${bpId} kommt mehrfach vor.`);
    if (bpId) seenBp.add(bpId);
    entries.push({
      name, country, ets, row: line,
      bpId: bpId || undefined, erpId: cell(row, "erpId") || undefined,
      region: cell(row, "region") || undefined, reference: cell(row, "reference") || undefined,
    });
  });
  return { entries, errors };
}

/** CSV aus Excel: Trennzeichen Komma oder Semikolon, UTF-8 oder Windows-1252. */
export function csvRows(bytes: Uint8Array) {
  let text: string;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
  catch { text = new TextDecoder("windows-1252").decode(bytes); }
  text = text.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delimiter = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  return rowsOf(text, delimiter);
}

export function validListName(name: string) {
  const value = name.trim();
  if (!value) return "Wähle die Sanktionsliste aus den Stammdaten.";
  if (value.length > 200) return "Der Listenname darf höchstens 200 Zeichen haben.";
  if (value === CSV_LIST_PLACEHOLDER) return "Dieser Name ist für importierte Bestandsdaten reserviert.";
  return listNameProblem(value);
}

/** Hochgeladene Liste in dieselbe Form wie die Demo-Listen bringen. */
export function uploadedList(name: string, fileName: string, entries: ExternalListEntry[], now = new Date()): ExternalList {
  return {
    id: UPLOADED_LIST_ID, name: name.trim(), authority: "Hochgeladene Datei", version: fileName.trim() || "Datei",
    publishedAt: now.toISOString().slice(0, 10), entries,
  };
}

/** Beispielzeilen der Vorlage, erkennbar erfunden. */
export const TEMPLATE_EXAMPLES: readonly string[][] = [
  ["Beispiel Handels GmbH", "Russland", "ETS4", "1000801", "6001-RU", "EMEA", "LISTE-0001"],
  ["Muster Trading LLC", "Iran", "ETS5", "", "", "MEE", "LISTE-0002"],
];
