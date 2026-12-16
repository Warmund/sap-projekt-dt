// Weitere Sanktionslisten für den Listenimport. Alle Einträge sind frei erfunden (Demo).
// In echt liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID; die Demo-Liste
// enthält sie deshalb schon (simulierter Abgleich).
import type { BlockedPartner, EtsCategory } from "./types";
import { classify, currentListings, RESTARTABLE_DECISIONS, type ClassifyInput } from "./workflow";

export type ExternalListEntry = {
  bpId: string; erpId: string; name: string; country: string; region: string; ets: EtsCategory; reference: string;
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

export function listSource(list: ExternalList) {
  return `Listenimport: ${list.name}, Stand ${list.version}`;
}

/** Name ohne Satzzeichen und Groß-/Kleinschreibung für den Abgleich. */
export function normalizeName(name: string) {
  return name.toLocaleLowerCase("de").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

export type ImportAction = "new" | "addList" | "changeEts" | "unchanged";

export type ImportPlanItem = {
  entry: ExternalListEntry;
  action: ImportAction;
  partner?: BlockedPartner;
  /** ETS-Kategorie dieser Liste vor dem Import (nur bei changeEts). */
  previousEts?: EtsCategory;
  /** Kunde ist „Sanktioniert ohne Sperre“ oder abgelehnt: Sperrschritte können direkt starten. */
  canStartBlocking: boolean;
};

/** Abgleich der Liste mit dem Register: zuerst über die BP-ID, sonst über den Namen. */
export function planListImport(list: ExternalList, partners: BlockedPartner[]): ImportPlanItem[] {
  const byBp = new Map(partners.map((p) => [p.bpId, p]));
  const byName = new Map(partners.map((p) => [normalizeName(p.name), p]));
  return list.entries.map((entry) => {
    const partner = byBp.get(entry.bpId) ?? byName.get(normalizeName(entry.name));
    if (!partner) return { entry, action: "new", canStartBlocking: false };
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
