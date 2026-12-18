// Weitere Sanktionslisten für den Listenimport. Alle Einträge sind frei erfunden (Demo).
// In echt liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID; die Demo-Liste
// enthält sie deshalb schon (simulierter Abgleich).
import type { BlockedPartner, EtsCategory, SanctionList } from "./types";
import { classify, CSV_LIST_PLACEHOLDER, currentListings, needsReviewAfterReclassification, type ClassifyInput } from "./workflow";

export type ExternalListEntry = {
  name: string; country: string; ets: EtsCategory;
  /** Bei hochgeladenen Listen optional. Ohne BP-ID kann nur ein bekannter Kunde (Abgleich über den Namen) ergänzt werden. */
  bpId?: string; erpId?: string; region?: string; reference?: string;
  /** Zeile in der hochgeladenen Datei (für Hinweise in der Vorschau). */
  row?: number;
};

export type ExternalList = {
  id: string; name: string; authority: string; version: string;
  /** Veröffentlichungstag der Listenversion (YYYY-MM-DD). */
  publishedAt: string;
  entries: readonly ExternalListEntry[];
};

export const EXTERNAL_LISTS: readonly ExternalList[] = [
  {
    id: "uk-demo",
    name: "UK-Sanktionsliste (Demo)",
    authority: "Fiktive Behörde (Demo)",
    version: "Dezember 2026",
    publishedAt: "2026-12-14",
    entries: [
      // Passen zu den simulierten GTS-Datensätzen 1000611 und 1000612 (Neuer Datensatz).
      { bpId: "1000611", erpId: "4912-CN", name: "Seidenstraße Components Co., Ltd.", country: "China", region: "Greater China", ets: "ETS4", reference: "DEMO-UK-0611" },
      { bpId: "1000612", erpId: "4913-AT", name: "Alpenblick Handel GmbH", country: "Österreich", region: "DACH", ets: "ETS4", reference: "DEMO-UK-0612" },
      { bpId: "1000701", erpId: "5101-AE", name: "Karawane Trading FZE", country: "VAE", region: "EMEA", ets: "ETS4", reference: "DEMO-UK-0701" },
      { bpId: "1000702", erpId: "5102-RU", name: "Baikal Messtechnik OOO", country: "Russland", region: "EMEA", ets: "ETS4", reference: "DEMO-UK-0702" },
      { bpId: "1000703", erpId: "5103-KZ", name: "Steppenwind Data Systems LLP", country: "Kasachstan", region: "EMEA", ets: "ETS5", reference: "DEMO-UK-0703" },
      { bpId: "1000704", erpId: "5104-CN", name: "Jadebrücke Elektronik Co., Ltd.", country: "China", region: "Greater China", ets: "ETS3", reference: "DEMO-UK-0704" },
    ],
  },
];

export function findExternalList(id: string) {
  return EXTERNAL_LISTS.find((list) => list.id === id);
}

/** Kennung für hochgeladene Listen; die Demo-Listen haben eigene IDs. */
export const UPLOADED_LIST_ID = "upload";

export function listSource(list: ExternalList) {
  return list.id === UPLOADED_LIST_ID ? `Listenimport: ${list.name}, Datei ${list.version}` : `Listenimport: ${list.name}, Stand ${list.version}`;
}

/** Name ohne Satzzeichen und Groß-/Kleinschreibung für den Abgleich. */
export function normalizeName(name: string) {
  return name.toLocaleLowerCase("de").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export type ImportAction = "new" | "addList" | "changeEts" | "unchanged" | "skipped";

export type ImportPlanItem = {
  entry: ExternalListEntry;
  action: ImportAction;
  partner?: BlockedPartner;
  /** ETS-Kategorie des Kunden vor dem Import, wenn die Liste eine andere nennt. */
  previousEts?: EtsCategory;
  /** Die Umstufung schickt den Fall erneut zur Vier-Augen-Freigabe („Sanktioniert ohne Sperre“ oder „Abgelehnt“). */
  reviewAgain: boolean;
  /** Grund, wenn der Eintrag nicht übernommen wird. */
  reason?: string;
};

/** Abgleich der Liste mit dem Register: zuerst über die BP-ID, sonst über den Namen. */
export function planListImport(list: ExternalList, partners: BlockedPartner[]): ImportPlanItem[] {
  const byBp = new Map(partners.map((p) => [p.bpId, p]));
  const byName = new Map(partners.map((p) => [normalizeName(p.name), p]));
  const used = new Set<string>();
  return list.entries.map((entry): ImportPlanItem => {
    const partner = (entry.bpId ? byBp.get(entry.bpId) : undefined) ?? byName.get(normalizeName(entry.name));
    // Ohne BP-ID lässt sich kein neuer Registereintrag anlegen; in echt käme sie aus dem Screening in GTS.
    if (!partner) return entry.bpId
      ? { entry, action: "new", reviewAgain: false }
      : { entry, action: "skipped", reviewAgain: false, reason: "Kein Kunde im Register gefunden und keine BP-ID angegeben" };
    if (used.has(partner.id)) return { entry, action: "skipped", partner, reviewAgain: false, reason: "Derselbe Kunde steht schon weiter oben in der Liste" };
    used.add(partner.id);
    const known = currentListings(partner).some((listing) => listing.list === list.name);
    const etsChanged = entry.ets !== partner.ets;
    const action: ImportAction = !known ? "addList" : etsChanged ? "changeEts" : "unchanged";
    return {
      entry, action, partner, previousEts: etsChanged ? partner.ets : undefined,
      reviewAgain: etsChanged && needsReviewAfterReclassification(partner),
    };
  });
}

/** Einstufung für einen bekannten Kunden aus dem Listenimport. */
export function classifyFromList(p: BlockedPartner, list: ExternalList, entry: ExternalListEntry, by: string, now = new Date()) {
  const input: ClassifyInput = { list: list.name, ets: entry.ets, by, source: listSource(list), reference: entry.reference };
  return classify(p, input, now);
}

/** „ETS 4“ o. Ä. ist eine Kategorie, kein Listenname. */
export function looksLikeEtsCategory(name: string) {
  return /^\s*ets\s*-?\s*\d+\s*$/i.test(name);
}

/** Fehlertext für einen ungeeigneten Listennamen, sonst undefined. */
export function listNameProblem(name: string) {
  return looksLikeEtsCategory(name) ? "Das ist eine ETS-Kategorie, kein Name einer Sanktionsliste. Wähle die Liste, z. B. EU-Sanktionsliste, und die Kategorie getrennt." : undefined;
}

/**
 * Sanktionslisten, die SAP im Termin am 18.12.2026 als Beispiele genannt hat. Die Migration legt sie an;
 * insgesamt gibt es bei SAP gut 80 Listen, die Export Control unter Administration → Sanktionslisten pflegt.
 */
export const SAP_EXAMPLE_LISTS: readonly Omit<SanctionList, "id">[] = [
  { code: "ACL", name: "Australia Consolidated List", regulator: "Australien", description: "" },
  { code: "CMIC", name: "Chinese Military Industrial Complex", regulator: "US", description: "" },
  { code: "CTL", name: "Canada List", regulator: "Kanada", description: "" },
  { code: "ERL", name: "End-User Requiring License", regulator: "US", description: "Kürzel im Termin als „ERL“ bzw. „RRL“ verstanden, mit SAP bestätigen." },
  { code: "EORU", name: "Executive Order Russia", regulator: "US", description: "" },
  { code: "EUS", name: "European Union Sanctions List", regulator: "EU", description: "" },
];

/** Kürzel prüfen und vereinheitlichen. Fehlertext oder bereinigte Stammdaten. */
export function normalizeSanctionList(input: { code?: unknown; name?: unknown; regulator?: unknown; description?: unknown }):
  { error: string } | { value: Omit<SanctionList, "id"> } {
  const field = (value: unknown, max: number) => typeof value === "string" && value.length <= max ? value.trim() : null;
  const code = field(input.code, 100), name = field(input.name, 300), regulator = field(input.regulator, 200), description = field(input.description, 2000);
  if (code === null || name === null || regulator === null || description === null) return { error: "Ungültige Angaben zur Sanktionsliste." };
  if (!code) return { error: "Gib das Kürzel der Liste an, z. B. CMIC." };
  if (code === CSV_LIST_PLACEHOLDER) return { error: "Dieser Name ist für importierte Bestandsdaten reserviert." };
  const problem = listNameProblem(code);
  if (problem) return { error: problem };
  if (!name) return { error: "Gib die Bezeichnung der Liste an." };
  if (!regulator) return { error: "Gib den Regulator an, z. B. US oder EU." };
  return { value: { code, name, regulator, description } };
}

/** Anzeige einer Liste: „Kürzel – Bezeichnung“, falls die Bezeichnung mehr sagt als das Kürzel. */
export function listLabel(code: string, lists: readonly SanctionList[]) {
  const known = lists.find((list) => list.code === code);
  return known && known.name && known.name !== code ? `${code} – ${known.name}` : code;
}
