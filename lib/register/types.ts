// Fachliche Typen des Sanktionsregisters.

/** Sperrschritte nach der Vier-Augen-Freigabe. */
export type StepKey = "suser" | "ticketsShn" | "rcsc" | "notify" | "irdp" | "bcp" | "scg" | "cloud";

export type StepStatus = "done" | "running" | "waiting" | "pendingApproval" | "windDown" | "skipped" | "notApplicable" | "migrated";

/** Ergebnis der Vier-Augen-Prüfung durch EC Member 2. „migrated“: Bestandsfall, vor Einführung des Tools gesperrt. */
export type Decision = "pending" | "approved" | "sanctionedNoBlock" | "declined" | "migrated";

export type EtsCategory = "ETS1" | "ETR1" | "ETS2" | "ETS3" | "ETS4" | "ETS5" | "ETS6";

export type SpecialCategory = "SR" | "Sonstige";

export type Tenant = { lob: string; product: string; tenantId: string; ticket: string };

export type AuditEntry = { at: string; text: string; by: string };

/** Ein Eintrag im Einstufungsverlauf: Kunde kam auf eine Liste oder die ETS-Kategorie für diese Liste hat sich geändert. */
export type Classification = {
  at: string; by: string; list: string; ets: EtsCategory; previousEts?: EtsCategory;
  /** Herkunft, z. B. „GTS (simuliert)“, „Manuell“, „Listenimport: …“, „CSV-Import“. */
  source: string; reference?: string; comment?: string;
  /** Kunde wurde von dieser Liste entfernt (Delisting); ets ist die Kategorie, die er dort zuletzt hatte. */
  removed?: boolean;
};

/** Aktueller Stand je Sanktionsliste, abgeleitet aus dem Einstufungsverlauf. */
export type Listing = { list: string; ets: EtsCategory; since: string; changedAt: string; source: string; reference?: string };

export type BlockedPartner = {
  id: string;
  bpId: string;
  erpId: string;
  name: string;
  country: string;
  region?: string;
  spl?: boolean | null;
  ruItConsultancyBan?: boolean | null;
  ukraineCrisis?: boolean | null;
  version?: number;
  ets: EtsCategory;
  sanctionsList: string;
  sanctionsLists?: string[];
  tags?: { id: string; name: string }[];
  listReference?: string;
  /** Zeitpunkt der Sperre in SAP GTS (ISO). */
  gtsBlockedAt: string;
  gtsDateOnly?: boolean;
  /** Erster Tag des Sperrablaufs in Europe/Berlin (YYYY-MM-DD). */
  blockingStartsOn?: string;
  /** EC Member 1, sperrt in GTS. */
  enteredBy: string;
  /** Login von EC Member 1, falls im Tool erfasst. */
  enteredByUserId?: string;
  /** EC Member 2, entscheidet im Register. */
  decidedBy?: string;
  decidedAt?: string;
  decision: Decision;
  decisionComment?: string;
  cloudCustomer: boolean;
  tenants: Tenant[];
  specialCategory: SpecialCategory | null;
  specialComment?: string;
  comment: string;
  /** Erledigte Sperrschritte mit Rückmeldung. */
  completed: Partial<Record<StepKey, { at: string; by: string; result: string }>>;
  audit: AuditEntry[];
  /** Einstufungsverlauf, älteste zuerst. Fehlt er, gilt ets je Eintrag in sanctionsLists. */
  classifications?: Classification[];
};

export type CountryContact = {
  id: string;
  region: string;
  countries: string[];
  generalDirector: string;
  legalHead: string;
  commercialDirector: string;
  /** Zuletzt geprüft (ISO). */
  lastChecked: string | null;
};

export type OverallStatus = "Zur Freigabe" | "Wind-down-Periode" | "Sperrschritte laufen" | "Abgeschlossen" | "Sanktioniert ohne Sperre" | "Abgelehnt" | "Migriert";
