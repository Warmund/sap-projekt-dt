// Workflow-Logik des Sanktionsregisters, unabhängig von React und Next.js.
import type { BlockedPartner, Classification, Decision, EtsCategory, Listing, OverallStatus, StepKey, StepStatus } from "./types";

export const STEP_DEFS: Record<StepKey, { label: string; system: string; team: string; doneText: string; runningText: string; note?: string }> = {
  suser: { label: "S-User sperren", system: "W7", team: "Embargo-Team", doneText: "S-User-Sperre durch Embargo-Team bestätigt", runningText: "E-Mail an das Embargo-Team senden, danach Sperre bestätigen", note: "Läuft parallel zu den anderen Sperrschritten." },
  ticketsShn: { label: "Offene Support-Tickets in ServiceNow schließen", system: "ServiceNow", team: "Support", doneText: "Ticketprüfung abgeschlossen und SHN aktiviert", runningText: "Offene Support-Tickets in ServiceNow schließen, danach SHN aktivieren", note: "SHN auch aktivieren, wenn keine Tickets offen sind." },
  rcsc: { label: "I7P Control Table Board", system: "RCSC", team: "Partner Teams", doneText: "I7P Control Table Board gepflegt", runningText: "I7P Control Table Board in RCSC von Hand pflegen" },
  scg: { label: "SCG", system: "Partner Teams", team: "Partner Teams", doneText: "SCG bestätigt", runningText: "SCG manuell bearbeiten" },
  cloud: { label: "Cloud-Sperre je LoB", system: "Ticket je Line of Business", team: "Partner Teams", doneText: "Alle Tenants gesperrt", runningText: "Tenants werden von den LoBs gesperrt" },
  notify: { label: "Benachrichtigung", system: "E-Mail", team: "Export Control", doneText: "E-Mail-Versand bestätigt", runningText: "E-Mail unter „Benachrichtigungen“ vorbereiten" },
  irdp: { label: "IRDP-Flag setzen", system: "Launchpad", team: "Partner Teams", doneText: "IRDP-Flag gesetzt", runningText: "IRDP-Flag im Launchpad setzen" },
  bcp: { label: "BCP-Ticket", system: "BCP", team: "Partner Teams", doneText: "BCP-Ticket bestätigt", runningText: "BCP-Ticket bearbeiten" },
};

export const STEP_ORDER: readonly StepKey[] = ["suser", "ticketsShn", "notify", "scg", "cloud"];

/**
 * Aufgaben der SCG, parallel und je einzeln zu bestätigen. Die I7P Control Table wird laut Abstimmung mit SAP
 * am 18.12.2026 in der Realität ebenfalls von Hand gepflegt und gehört deshalb hierher (vorher eigener, automatischer Schritt).
 */
export const SCG_STEPS = ["irdp", "bcp", "rcsc"] as const;
/** Manuelle Schritte der Partner Teams (Aufgabenansicht). */
export const MANUAL_STEPS = ["scg", "cloud"] as const;
/** Manuelle Schritte, die Export Control selbst bestätigt (nach E-Mail an das zuständige Team). */
export const EC_MANUAL_STEPS = ["suser"] as const;
/** Manuelle Schritte, die nicht auf vorherige Schritte warten und keine späteren blockieren. */
export const PARALLEL_STEPS = ["suser"] as const;
export const PERSISTED_STEPS = STEP_ORDER.flatMap((step) => step === "scg" ? [...SCG_STEPS] : [step]);
export const AUTO_RESULT = "Nach Freigabe automatisch abgeschlossen (Demo)";

export function isManualStep(step: StepKey) {
  return MANUAL_STEPS.some((manual) => manual === step) || SCG_STEPS.some((child) => child === step)
    || EC_MANUAL_STEPS.some((manual) => manual === step);
}

const berlinCalendarDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" });

export function windDownActive(p: BlockedPartner, now = new Date()) {
  return !!p.blockingStartsOn && berlinCalendarDate.format(now) < p.blockingStartsOn;
}

export function notificationPending(p: BlockedPartner, now = new Date()) {
  return p.decision === "approved" && !p.completed.notify && !windDownActive(p, now);
}

export function isApplicable(p: BlockedPartner, step: StepKey) {
  return step !== "cloud" || p.cloudCustomer;
}

/** Status je Sperrschritt in Prozessreihenfolge. */
export function stepStatuses(p: BlockedPartner, now = new Date()): Record<StepKey, StepStatus> {
  const result = {} as Record<StepKey, StepStatus>;
  let blocked = false;
  const windDown = p.decision === "approved" && windDownActive(p, now);
  for (const step of STEP_ORDER) {
    if (!isApplicable(p, step)) { result[step] = "notApplicable"; continue; }
    if (p.decision === "pending") { result[step] = "pendingApproval"; continue; }
    if (p.decision === "migrated") { result[step] = "migrated"; continue; }
    if (p.decision !== "approved") { result[step] = "skipped"; continue; }
    if (windDown) { result[step] = "windDown"; continue; }
    if (step === "scg") {
      for (const child of SCG_STEPS) result[child] = p.completed[child] ? "done" : "running";
      result.scg = SCG_STEPS.every((child) => result[child] === "done") ? "done" : "running";
      blocked = result.scg !== "done";
      continue;
    }
    // Older approvals predate the automatic demo completion record.
    if (p.completed[step] || !isManualStep(step)) { result[step] = "done"; continue; }
    if (PARALLEL_STEPS.some((parallel) => parallel === step)) { result[step] = "running"; continue; }
    result[step] = blocked ? "waiting" : "running";
    blocked = true;
  }
  if (p.decision !== "approved" || windDown) {
    for (const child of SCG_STEPS) result[child] = result.scg;
  }
  return result;
}

export function progress(p: BlockedPartner, now = new Date()) {
  const statusesByStep = stepStatuses(p, now);
  const statuses = STEP_ORDER.map((step) => statusesByStep[step]).filter((s) => s !== "notApplicable");
  return { done: statuses.filter((s) => s === "done").length, total: statuses.length };
}

export function overallStatus(p: BlockedPartner, now = new Date()): OverallStatus {
  if (p.decision === "pending") return "Zur Freigabe";
  if (p.decision === "sanctionedNoBlock") return "Sanktioniert ohne Sperre";
  if (p.decision === "declined") return "Abgelehnt";
  if (p.decision === "migrated") return "Migriert";
  if (windDownActive(p, now)) return "Wind-down-Periode";
  const { done, total } = progress(p, now);
  return done === total ? "Abgeschlossen" : "Sperrschritte laufen";
}

export type ReviewDecision = Exclude<Decision, "pending" | "migrated">;

const DECISION_TEXT: Record<ReviewDecision, string> = {
  approved: "Freigegeben (Vier-Augen), Sperrschritte gestartet",
  sanctionedNoBlock: "Bestätigt als sanktioniert ohne Sperre",
  declined: "Abgelehnt, keine Sperrschritte",
};

export const MIGRATED_TEXT = "Als Bestandsfall übernommen (Migriert), Sperrschritte vor Einführung des Tools erledigt";

/** Automatische Demo-Schritte nach dem Start der Sperrschritte als erledigt markieren. */
function autoCompleted(p: BlockedPartner, at: string) {
  const completed = { ...p.completed };
  for (const step of STEP_ORDER) {
    if (step !== "notify" && !isManualStep(step) && !completed[step]) {
      completed[step] = { at, by: "System", result: AUTO_RESULT };
    }
  }
  return completed;
}

export function decide(p: BlockedPartner, decision: ReviewDecision, by: string, comment: string, now = new Date()): BlockedPartner {
  if (p.decision !== "pending") return p;
  const at = now.toISOString();
  const deferred = decision === "approved" && windDownActive(p, now);
  const automatic = decision === "approved" && !deferred;
  const decisionText = deferred ? "Freigegeben (Vier-Augen), Wind-down-Periode läuft" : DECISION_TEXT[decision];
  return {
    ...p, decision, decidedBy: by, decidedAt: at, decisionComment: comment || undefined,
    completed: automatic ? autoCompleted(p, at) : { ...p.completed },
    audit: [...p.audit, { at, by: `${by} (EC Member 2)`, text: decisionText + (comment ? `: ${comment}` : "") },
      ...(automatic ? [{ at, by: "System", text: AUTO_RESULT }] : [])],
  };
}

/**
 * Entscheidungen, nach denen eine Umstufung (neue ETS-Kategorie) den Fall erneut zur Vier-Augen-Freigabe schickt.
 * Laut Abstimmung mit SAP am 18.12.2026 gilt das bei jeder Umstufung, unabhängig vom Grund. Bei laufender oder
 * abgeschlossener Sperre wird die Umstufung nur festgehalten, eine Aufhebung der Sperre ist nicht abgebildet.
 */
export const RESTARTABLE_DECISIONS: readonly Decision[] = ["sanctionedNoBlock", "declined"];
/** Früher (bis 17.12.2026): Sperrschritte starteten nach Umstufung ohne Freigabe. Nur noch für ältere Audit-Einträge. */
export const RESTART_TEXT = "Sperrpflicht nach Umstufung, Sperrschritte ohne erneute Vier-Augen-Freigabe gestartet";
export const REVIEW_AGAIN_TEXT = "Nach Umstufung erneut zur Vier-Augen-Freigabe";

/** Ältere Fälle: Sperrschritte wurden nach einer Umstufung ohne erneute Vier-Augen-Freigabe gestartet. */
export function restartedAfterReclassification(p: BlockedPartner) {
  return p.decision === "approved" && p.audit.some((entry) => entry.text.startsWith(RESTART_TEXT));
}

/** Nach einer Umstufung braucht dieser Fall eine neue Vier-Augen-Entscheidung. */
export function needsReviewAfterReclassification(p: BlockedPartner) {
  return RESTARTABLE_DECISIONS.includes(p.decision);
}

const DECISION_LABEL: Record<Decision, string> = {
  pending: "Zur Freigabe", approved: "Freigegeben", sanctionedNoBlock: "Sanktioniert ohne Sperre", declined: "Abgelehnt", migrated: "Migriert",
};

/** Fall zurück auf „Zur Freigabe“; die frühere Entscheidung bleibt im Audit-Trail. */
function backToReview(p: BlockedPartner, by: string, reason: string, at: string): BlockedPartner {
  if (!needsReviewAfterReclassification(p)) return p;
  return {
    ...p, decision: "pending", decidedBy: undefined, decidedAt: undefined, decisionComment: undefined,
    audit: [...p.audit, { at, by, text: `${REVIEW_AGAIN_TEXT}, bisher „${DECISION_LABEL[p.decision]}“${reason ? `: ${reason}` : ""}` }],
  };
}

/** Bestandsfall übernehmen: keine Vier-Augen-Freigabe, keine Sperrschritte. */
export function migrate(p: BlockedPartner, by: string, comment: string, now = new Date()): BlockedPartner {
  if (p.decision !== "pending") return p;
  const at = now.toISOString();
  return {
    ...p, decision: "migrated", decidedBy: by, decidedAt: at, decisionComment: comment || undefined,
    audit: [...p.audit, { at, by, text: MIGRATED_TEXT + (comment ? `: ${comment}` : "") }],
  };
}

/** Platzhalter aus dem CSV-Import; wird durch die erste echte Liste ersetzt. */
export const CSV_LIST_PLACEHOLDER = "Nicht angegeben (CSV)";

export const ETS_ORDER: readonly EtsCategory[] = ["ETS1", "ETR1", "ETS2", "ETS3", "ETS4", "ETS5", "ETS6"];

/** Einstufungsverlauf; ältere Datensätze ohne Verlauf gelten mit ihrer ETS-Kategorie für jede Liste. */
export function classificationHistory(p: BlockedPartner): Classification[] {
  if (p.classifications?.length) return p.classifications;
  const lists = p.sanctionsLists?.length ? p.sanctionsLists : [p.sanctionsList].filter(Boolean);
  return lists.map((list) => ({ at: p.gtsBlockedAt, by: p.enteredBy, list, ets: p.ets, source: "Bestand",
    reference: list === p.sanctionsList ? p.listReference : undefined }));
}

/** Aktueller Stand je Sanktionsliste (jüngster Eintrag je Liste), in der Reihenfolge, in der die Listen dazukamen. */
export function currentListings(p: BlockedPartner): Listing[] {
  const byList = new Map<string, Listing>();
  for (const entry of classificationHistory(p)) {
    if (entry.removed) { byList.delete(entry.list); continue; }
    const known = byList.get(entry.list);
    byList.set(entry.list, {
      list: entry.list, ets: entry.ets, since: known?.since ?? entry.at, changedAt: entry.at,
      source: known?.source ?? entry.source, reference: entry.reference ?? known?.reference,
    });
  }
  const listings = [...byList.values()];
  // Der CSV-Platzhalter verschwindet, sobald eine echte Liste bekannt ist.
  return listings.length > 1 ? listings.filter((listing) => listing.list !== CSV_LIST_PLACEHOLDER) : listings;
}

/** ETS-Kategorie des Kunden. Eine je Kunde (aus GTS); als Liste, damit Anzeige, Filter und Export einheitlich bleiben. */
export function etsCategories(p: BlockedPartner): EtsCategory[] {
  return [p.ets];
}

export type ClassifyInput = {
  /** Liste, die ergänzt wird, oder Liste, wegen der umgestuft wird. */
  list: string; ets: EtsCategory; by: string; comment?: string; source: string; reference?: string;
};

/**
 * Kunde kommt auf eine weitere Sanktionsliste und/oder seine ETS-Kategorie ändert sich (wegen dieser Liste).
 * Eine Umstufung schickt „Sanktioniert ohne Sperre“ und „Abgelehnt“ erneut zur Vier-Augen-Freigabe.
 */
export function classify(p: BlockedPartner, input: ClassifyInput, now = new Date()): BlockedPartner {
  const list = input.list.trim();
  if (!list) return p;
  const current = currentListings(p);
  const known = current.find((listing) => listing.list === list);
  const etsChanged = input.ets !== p.ets;
  if (known && !etsChanged) return p;
  const at = now.toISOString();
  const comment = input.comment?.trim() || undefined;
  const entry: Classification = {
    at, by: input.by, list, ets: input.ets, previousEts: etsChanged ? p.ets : undefined, source: input.source,
    reference: input.reference?.trim() || undefined, comment,
  };
  const lists = current.map((listing) => listing.list);
  const sanctionsLists = known ? lists : [...lists.filter((value) => value !== CSV_LIST_PLACEHOLDER), list];
  const etsText = `ETS ${p.ets} → ${input.ets}`;
  const text = known ? `Einstufung geändert: ${etsText} wegen ${list}`
    : etsChanged ? `Sanktionsliste ergänzt: ${list}, ${etsText}` : `Sanktionsliste ergänzt: ${list}`;
  const suffix = [input.source, comment].filter(Boolean).join(", ");
  const next: BlockedPartner = {
    ...p, ets: input.ets, sanctionsLists, sanctionsList: sanctionsLists[0],
    classifications: [...classificationHistory(p), entry],
    audit: [...p.audit, { at, by: input.by, text: `${text}${suffix ? ` (${suffix})` : ""}` }],
  };
  return etsChanged ? backToReview(next, input.by, `${etsText} wegen ${list}`, at) : next;
}

export type RemoveListingInput = { list: string; by: string; comment: string; source: string };

/**
 * Kunde wird von einer Sanktionsliste genommen (Delisting). Der Verlauf bleibt vollständig, die Liste zählt nicht mehr.
 * Mindestens eine Liste bleibt; die Aufhebung einer ganzen Sperre ist nicht Teil des Prototyps.
 * Die ETS-Kategorie des Kunden bleibt; sie ändert sich nur über eine Umstufung.
 */
export function removeListing(p: BlockedPartner, input: RemoveListingInput, now = new Date()): BlockedPartner {
  const current = currentListings(p);
  const known = current.find((listing) => listing.list === input.list);
  const rest = current.filter((listing) => listing !== known);
  if (!known || !rest.length) return p;
  const at = now.toISOString();
  const comment = input.comment.trim() || undefined;
  const entry: Classification = { at, by: input.by, list: known.list, ets: p.ets, source: input.source, comment, removed: true };
  const sanctionsLists = rest.map((listing) => listing.list);
  return {
    ...p, sanctionsLists, sanctionsList: sanctionsLists[0],
    classifications: [...classificationHistory(p), entry],
    audit: [...p.audit, { at, by: input.by, text: `Von Sanktionsliste entfernt: ${known.list}${comment ? ` (${comment})` : ""}` }],
  };
}

/** Rückmeldung eines Schritts. Nur Schritte im Status „läuft“ können erledigt werden. */
export function completeStep(p: BlockedPartner, step: StepKey, by: string, result?: string, now = new Date()): BlockedPartner {
  if (step === "scg") return p;
  if (step === "notify" ? !notificationPending(p, now) : stepStatuses(p, now)[step] !== "running") return p;
  const at = now.toISOString();
  const text = result || defaultResult(p, step);
  const next = {
    ...p,
    completed: { ...p.completed, [step]: { at, by, result: text } },
    audit: [...p.audit, { at, by, text: `${STEP_DEFS[step].label}: ${text}` }],
  };
  // BL-034: Sobald alle Schritte erledigt sind, ist die Sperre abgeschlossen; das steht im Verlauf.
  const closed = (c: BlockedPartner) => overallStatus(c, now) === "Abgeschlossen" && !notificationPending(c, now);
  return closed(next) && !closed(p)
    ? { ...next, audit: [...next.audit, { at, by: "System", text: COMPLETED_TEXT }] }
    : next;
}

export const COMPLETED_TEXT = "Sperre abgeschlossen: alle Sperrschritte erledigt";

/** Zeitpunkt des Abschlusses (letzte Rückmeldung), falls die Sperre abgeschlossen ist. */
export function completedAt(p: BlockedPartner, now = new Date()) {
  if (overallStatus(p, now) !== "Abgeschlossen") return undefined;
  return Object.values(p.completed).map((entry) => entry?.at ?? "").sort().at(-1) || p.decidedAt;
}

function defaultResult(p: BlockedPartner, step: StepKey) {
  if (step === "cloud") return `${p.tenants.length} von ${p.tenants.length} Tenants gesperrt`;
  return STEP_DEFS[step].doneText;
}

export function daysSince(iso: string, now = new Date()) {
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}

/** Prüfintervall der Länder-Kontakte in Tagen (wöchentlich, mit SAP bestätigen). */
export const CONTACT_CHECK_INTERVAL_DAYS = 7;

const dateOptions = { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" } as const;
const formats = {
  de: [new Intl.DateTimeFormat("de-DE", dateOptions), new Intl.DateTimeFormat("de-DE", { ...dateOptions, hour: "2-digit", minute: "2-digit" })],
  en: [new Intl.DateTimeFormat("en-GB", dateOptions), new Intl.DateTimeFormat("en-GB", { ...dateOptions, hour: "2-digit", minute: "2-digit" })],
};
export const formatDate = (iso: string, language: "de" | "en" = "de") => formats[language][0].format(new Date(iso));
export const formatDateTime = (iso: string, language: "de" | "en" = "de") => formats[language][1].format(new Date(iso));
