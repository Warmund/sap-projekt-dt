// Excel-Export der Stammdaten, unabhängig von React. Die Bausteine liefern Tabellenblätter, der Browser-Teil lädt sie herunter.
import type { BlockedPartner, CountryContact, SanctionList } from "./types";
import { classificationHistory, currentListings, etsCategories, formatDate, formatDateTime, overallStatus } from "./workflow";

type Translator = (message: string, ...args: (string | number | undefined)[]) => string;
export type Cell = { value: string | number | boolean | Date; type?: StringConstructor | NumberConstructor | BooleanConstructor | DateConstructor; fontWeight?: "bold"; format?: string; wrap?: boolean; align?: "left" } | null;
export type Sheet = { sheet: string; data: Cell[][]; columns: { width: number }[]; stickyRowsCount: number };

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** IDs bleiben Text, damit führende Nullen erhalten bleiben. */
const text = (value: string | undefined | null): Cell => value ? { value, type: String } : null;
const header = (label: string): Cell => ({ value: label, type: String, fontWeight: "bold" });
const yesNo = (value: boolean | null | undefined, t: Translator): Cell => ({ value: value == null ? t("Nicht angegeben") : value ? t("Ja") : t("Nein"), type: String });

/** Kalendertag wie in der Oberfläche (Europe/Berlin) als Excel-Datum, ohne Zeitzonenverschiebung. */
function calendarDate(iso: string): Cell {
  const [day, month, year] = formatDate(iso, "de").split(".").map(Number);
  return { value: new Date(Date.UTC(year, month - 1, day)), type: Date, format: "dd.mm.yyyy" };
}

function sheet(name: string, headers: string[], rows: Cell[][], widths: number[]): Sheet {
  return { sheet: name, data: [headers.map(header), ...rows], columns: widths.map((width) => ({ width })), stickyRowsCount: 1 };
}

/** Blatt "Stammdaten": eine Zeile je Geschäftspartner, Spalten wie auf dem Detailbildschirm. */
export function partnersSheet(partners: BlockedPartner[], t: Translator): Sheet {
  const headers = [
    t("Geschäftspartner"), t("BP-ID (GTS)"), t("ERP-ID"), t("Land"), t("Region"), t("ETS-Kategorien"), t("Sanktionsliste"),
    t("Referenz auf Listeneintrag"), "SPL", "RU IT Consultancy Ban", t("Ukraine Crisis"), t("Cloud-Kunde"), t("Tenants"),
    t("Sonderkategorie"), "Tags", t("GTS-Sperre"), t("Status"), t("Kommentar"),
  ];
  const rows = partners.map((p): Cell[] => [
    text(p.name), text(p.bpId), text(p.erpId), text(t(p.country)), text(p.region), text(etsCategories(p).join(", ")),
    text((p.sanctionsLists ?? [p.sanctionsList]).map((value) => t(value)).join(", ")), text(p.listReference),
    yesNo(p.spl, t), yesNo(p.ruItConsultancyBan, t), yesNo(p.ukraineCrisis, t), yesNo(p.cloudCustomer, t), { value: p.tenants.length, type: Number },
    text(p.specialCategory ? t(p.specialCategory) : ""), text(p.tags?.map((tag) => tag.name).join(", ")),
    calendarDate(p.gtsBlockedAt), text(t(overallStatus(p))), text(p.comment === "Keine Anmerkungen." ? t(p.comment) : p.comment),
  ]);
  return sheet(t("Stammdaten"), headers, rows, [32, 12, 12, 18, 12, 10, 24, 24, 8, 20, 14, 12, 9, 16, 20, 13, 24, 50]);
}

/** Blatt "Cloud-Tenants": eine Zeile je Tenant, nur wenn mindestens ein Kunde Tenants hat. */
export function tenantsSheet(partners: BlockedPartner[], t: Translator): Sheet | null {
  const rows = partners.flatMap((p) => p.tenants.map((tenant): Cell[] => [
    text(p.name), text(p.bpId), text(tenant.lob), text(tenant.product), text(tenant.tenantId), text(tenant.ticket ? t(tenant.ticket) : ""),
  ]));
  if (!rows.length) return null;
  return sheet(t("Cloud-Tenants"), [t("Geschäftspartner"), t("BP-ID (GTS)"), "Line of Business", t("Produkt"), t("Tenant-ID"), t("LoB-Ticket")], rows, [32, 12, 22, 28, 22, 20]);
}

/** Blatt "Einstufungsverlauf": eine Zeile je Listenaufnahme oder Änderung der ETS-Kategorie. */
export function classificationsSheet(partners: BlockedPartner[], t: Translator): Sheet {
  const rows = partners.flatMap((p) => classificationHistory(p).map((c): Cell[] => [
    text(p.name), text(p.bpId), text(formatDateTime(c.at)), text(t(c.list)), text(c.removed ? c.ets : c.previousEts ?? ""), text(c.removed ? t("von der Liste entfernt") : c.ets),
    text(t(c.source)), text(c.reference), text(t(c.by)), text(c.comment),
  ]));
  return sheet(t("Einstufungsverlauf"), [t("Geschäftspartner"), t("BP-ID (GTS)"), t("Zeitpunkt"), t("Sanktionsliste"), t("ETS vorher"), t("ETS neu"), t("Quelle"), t("Referenz"), t("Erfasst von"), t("Kommentar")],
    rows, [32, 12, 17, 26, 10, 10, 30, 16, 22, 40]);
}

/** Blatt "Sanktionslisten": Stammdaten der Listen mit der Zahl der Kunden, die aktuell darauf stehen. */
export function sanctionListsSheet(lists: SanctionList[], partners: BlockedPartner[], t: Translator): Sheet {
  const rows = lists.map((list): Cell[] => [
    text(list.code), text(list.name), text(list.regulator), text(list.description),
    { value: partnersOnList(list.code, partners).length, type: Number },
  ]);
  return sheet(t("Sanktionslisten"), [t("Kürzel"), t("Bezeichnung"), t("Regulator"), t("Beschreibung"), t("Kunden")], rows, [14, 40, 16, 50, 9]);
}

/** Blatt "Kunden je Liste": eine Zeile je Liste und Kunde, der aktuell auf dieser Liste steht. ETS und Referenz gelten für diese Liste. */
export function listMembersSheet(lists: SanctionList[], partners: BlockedPartner[], t: Translator): Sheet {
  const rows = lists.flatMap((list) => partners.flatMap((p) => currentListings(p).filter((listing) => listing.list === list.code).map((listing): Cell[] => [
    text(list.code), text(list.name), text(list.regulator), text(p.name), text(p.bpId), text(p.erpId), text(t(p.country)),
    text(listing.ets), text(listing.reference), calendarDate(listing.since), calendarDate(p.gtsBlockedAt), text(t(overallStatus(p))),
  ])));
  return sheet(t("Kunden je Liste"), [
    t("Kürzel"), t("Bezeichnung"), t("Regulator"), t("Geschäftspartner"), t("BP-ID (GTS)"), t("ERP-ID"), t("Land"),
    "ETS", t("Referenz auf Listeneintrag"), t("Auf der Liste seit"), t("GTS-Sperre"), t("Status"),
  ], rows, [14, 34, 14, 32, 12, 12, 18, 8, 24, 16, 13, 24]);
}

/** Kunden, die aktuell auf der Liste mit diesem Kürzel stehen. */
export function partnersOnList(code: string, partners: BlockedPartner[]) {
  return partners.filter((p) => currentListings(p).some((listing) => listing.list === code));
}

/** Blatt "Länder-Kontakte". */
export function contactsSheet(contacts: CountryContact[], t: Translator): Sheet {
  const rows = contacts.map((c): Cell[] => [
    text(c.region), text(c.countries.map((country) => t(country)).join(", ")), text(c.generalDirector), text(c.legalHead), text(c.commercialDirector),
    c.lastChecked ? calendarDate(c.lastChecked) : null,
  ]);
  return sheet(t("Länder-Kontakte"), [t("Region"), t("Länder"), "General Director", "Legal Head", "Commercial Director", t("Geprüft am")], rows, [16, 40, 26, 26, 26, 14]);
}

/** Dateiname mit Datum, z. B. Stammdaten_2026-11-20.xlsx. */
export function exportFileName(base: string, now = new Date()) {
  const day = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(now);
  return `${base.replace(/[^\p{L}\p{N}_-]+/gu, "_")}_${day}.xlsx`;
}

/** Erzeugt die .xlsx-Datei im Browser und startet den Download. Die Bibliothek wird erst beim Klick geladen. */
export async function downloadXlsx(sheets: (Sheet | null)[], fileName: string) {
  const { default: writeXlsxFile } = await import("write-excel-file/universal");
  const blob = await writeXlsxFile(sheets.filter((s): s is Sheet => s !== null)).toBlob();
  const url = URL.createObjectURL(new Blob([blob], { type: XLSX_MIME }));
  const link = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
