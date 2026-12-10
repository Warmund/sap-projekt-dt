// Workflow-Logik des Sanktionsregisters, unabhängig von React und Next.js.
import type { BlockedPartner, Decision, EtsCategory, OverallStatus, StepKey, StepStatus } from "./types";

export const STEP_DEFS: Record<StepKey, { label: string; system: string; team: string; doneText: string; runningText: string; note?: string }> = {
  suser: { label: "S-User sperren", system: "W7", team: "Embargo-Team", doneText: "S-User-Sperre durch Embargo-Team bestätigt", runningText: "E-Mail an das Embargo-Team senden, danach Sperre bestätigen", note: "Läuft parallel zu den anderen Sperrschritten." },
  ticketsShn: { label: "Offene Support-Tickets in ServiceNow schließen", system: "ServiceNow", team: "Support", doneText: "Ticketprüfung abgeschlossen und SHN aktiviert", runningText: "Offene Support-Tickets in ServiceNow schließen, danach SHN aktivieren", note: "SHN auch aktivieren, wenn keine Tickets offen sind." },
  rcsc: { label: "I7P Control Table Board", system: "RCSC", team: "Remote-Support", doneText: "I7P Control Table Board bearbeitet", runningText: "I7P Control Table Board bearbeiten" },
  scg: { label: "SCG", system: "Partner Teams", team: "Partner Teams", doneText: "SCG bestätigt", runningText: "SCG manuell bearbeiten" },
  cloud: { label: "Cloud-Sperre je LoB", system: "Ticket je Line of Business", team: "Partner Teams", doneText: "Alle Tenants gesperrt", runningText: "Tenants werden von den LoBs gesperrt" },
  notify: { label: "Benachrichtigung", system: "E-Mail", team: "Export Control", doneText: "E-Mail-Versand bestätigt", runningText: "E-Mail unter „Benachrichtigungen“ vorbereiten" },
  irdp: { label: "IRDP-Flag setzen", system: "Launchpad", team: "Partner Teams", doneText: "IRDP-Flag gesetzt", runningText: "IRDP-Flag im Launchpad setzen" },
  bcp: { label: "BCP-Ticket", system: "BCP", team: "Partner Teams", doneText: "BCP-Ticket bestätigt", runningText: "BCP-Ticket bearbeiten" },
};

export const STEP_ORDER: readonly StepKey[] = ["suser", "ticketsShn", "rcsc", "notify", "scg", "cloud"];

export const SCG_STEPS = ["irdp", "bcp"] as const;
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

export function decide(p: BlockedPartner, decision: ReviewDecision, by: string, comment: string, now = new Date()): BlockedPartner {
  if (p.decision !== "pending") return p;
  const at = now.toISOString();
  const deferred = decision === "approved" && windDownActive(p, now);
  const automatic = decision === "approved" && !deferred;
  const decisionText = deferred ? "Freigegeben (Vier-Augen), Wind-down-Periode läuft" : DECISION_TEXT[decision];
  const completed = { ...p.completed };
  if (automatic) {
    for (const step of STEP_ORDER) {
      if (step !== "notify" && !isManualStep(step) && !completed[step]) {
        completed[step] = { at, by: "System", result: AUTO_RESULT };
      }
    }
  }
  return {
    ...p, decision, decidedBy: by, decidedAt: at, decisionComment: comment || undefined,
    completed,
    audit: [...p.audit, { at, by: `${by} (EC Member 2)`, text: decisionText + (comment ? `: ${comment}` : "") },
      ...(automatic ? [{ at, by: "System", text: AUTO_RESULT }] : [])],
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

/**
 * Neue ETS-Kategorie und/oder weitere Sanktionslisten nachtragen (z. B. ETS3 → ETS4).
 * Keine Vier-Augen-Freigabe, keine neuen Sperrschritte; die Änderung steht im Audit-Trail.
 */
export function reclassify(p: BlockedPartner, ets: EtsCategory, addLists: string[], by: string, comment: string, now = new Date()): BlockedPartner {
  const current = p.sanctionsLists?.length ? p.sanctionsLists : [p.sanctionsList].filter(Boolean);
  const added = [...new Set(addLists.map((list) => list.trim()).filter(Boolean))].filter((list) => !current.includes(list));
  if (ets === p.ets && !added.length) return p;
  const kept = added.length ? current.filter((list) => list !== CSV_LIST_PLACEHOLDER) : current;
  const sanctionsLists = [...kept, ...added];
  const changes = [
    ...(ets !== p.ets ? [`${p.ets} → ${ets}`] : []),
    ...(added.length ? [`Sanktionsliste ergänzt: ${added.join(", ")}`] : []),
  ];
  const at = now.toISOString();
  return {
    ...p, ets, sanctionsLists, sanctionsList: sanctionsLists[0],
    audit: [...p.audit, { at, by, text: `Einstufung geändert: ${changes.join("; ")}${comment ? ` (${comment})` : ""}` }],
  };
}

/** Rückmeldung eines Schritts. Nur Schritte im Status „läuft“ können erledigt werden. */
export function completeStep(p: BlockedPartner, step: StepKey, by: string, result?: string, now = new Date()): BlockedPartner {
  if (step === "scg") return p;
  if (step === "notify" ? !notificationPending(p, now) : stepStatuses(p, now)[step] !== "running") return p;
  const at = now.toISOString();
  const text = result || defaultResult(p, step);
  return {
    ...p,
    completed: { ...p.completed, [step]: { at, by, result: text } },
    audit: [...p.audit, { at, by, text: `${STEP_DEFS[step].label}: ${text}` }],
  };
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
