// Weitere Sanktionslisten für den Listenimport. Alle Einträge sind frei erfunden (Demo).
// In echt liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID; die Demo-Liste
// enthält sie deshalb schon (simulierter Abgleich).
import type { BlockedPartner, EtsCategory } from "./types";
import { classify, CSV_LIST_PLACEHOLDER, currentListings, RESTARTABLE_DECISIONS, type ClassifyInput } from "./workflow";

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
  /** ETS-Kategorie dieser Liste vor dem Import (nur bei changeEts). */
  previousEts?: EtsCategory;
  /** Kunde ist „Sanktioniert ohne Sperre“ oder abgelehnt: Sperrschritte können direkt starten. */
  canStartBlocking: boolean;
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
      ? { entry, action: "new", canStartBlocking: false }
      : { entry, action: "skipped", canStartBlocking: false, reason: "Kein Kunde im Register gefunden und keine BP-ID angegeben" };
    if (used.has(partner.id)) return { entry, action: "skipped", partner, canStartBlocking: false, reason: "Derselbe Kunde steht schon weiter oben in der Liste" };
    used.add(partner.id);
    const known = currentListings(partner).find((listing) => listing.list === list.name);
    const action: ImportAction = !known ? "addList" : known.ets === entry.ets ? "unchanged" : "changeEts";
    return {
      entry, action, partner, previousEts: action === "changeEts" ? known?.ets : undefined,
      canStartBlocking: action !== "unchanged" && RESTARTABLE_DECISIONS.includes(partner.decision),
    };
  });
}

/** Einstufung für einen bekannten Kunden aus dem Listenimport. */
export function classifyFromList(p: BlockedPartner, list: ExternalList, entry: ExternalListEntry, by: string, startBlocking: boolean, now = new Date()) {
  const input: ClassifyInput = { list: list.name, ets: entry.ets, by, source: listSource(list), reference: entry.reference, startBlocking };
  return classify(p, input, now);
}

/** Gängige Sanktionslisten als Vorschlag, damit Listennamen einheitlich bleiben. Freitext bleibt möglich. */
export const KNOWN_SANCTIONS_LISTS: readonly string[] = [
  "EU-Sanktionsliste", "US-SDN-Liste", "UK-Sanktionsliste", "UN-Sanktionsliste", "Schweizer Sanktionsliste (SECO)",
];

/** „ETS 4“ o. Ä. ist eine Kategorie, kein Listenname. */
export function looksLikeEtsCategory(name: string) {
  return /^\s*ets\s*-?\s*\d+\s*$/i.test(name);
}

/** Fehlertext für einen ungeeigneten Listennamen, sonst undefined. */
export function listNameProblem(name: string) {
  return looksLikeEtsCategory(name) ? "Das ist eine ETS-Kategorie, kein Name einer Sanktionsliste. Wähle die Liste, z. B. EU-Sanktionsliste, und die Kategorie getrennt." : undefined;
}

/** Vorschläge: bekannte Listen plus alle Listen, die im Register schon vorkommen. */
export function listSuggestions(partners: BlockedPartner[]) {
  const used = partners.flatMap((p) => currentListings(p).map((listing) => listing.list));
  return [...new Set([...KNOWN_SANCTIONS_LISTS, ...used])]
    .filter((name) => name !== CSV_LIST_PLACEHOLDER && !looksLikeEtsCategory(name))
    .sort((a, b) => a.localeCompare(b, "de"));
}

