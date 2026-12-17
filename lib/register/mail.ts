// E-Mail-Entwürfe des Registers. Im Prototyp öffnet ein mailto-Link das E-Mail-Programm;
// es wird nichts automatisch versendet.
import { workspaceRole } from "../roles";
import type { BlockedPartner } from "./types";
import { STEP_DEFS, STEP_ORDER, etsCategories, isApplicable } from "./workflow";

/** Platzhalter, bis SAP (Liza) die echte Adresse des Embargo-Teams nennt. */
export const EMBARGO_TEAM_EMAIL = "embargo-team@example.com";

type Translator = (message: string, ...args: (string | number | undefined)[]) => string;
export type MailDraft = { to: string[]; subject: string; body: string };
export type WorkspaceUser = { id: string; name: string; email: string; role?: string | null };

export function mailtoHref({ to, subject, body }: MailDraft) {
  return `mailto:${to.join(",")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function partnerLine(p: BlockedPartner, t: Translator) {
  return `- ${p.name} (BP ${p.bpId}, ERP ${p.erpId}, ${t(p.country)}, ${etsCategories(p).join(", ")})`;
}

/** Link auf die Detailseite des Datensatzes, z. B. https://…/?view=rg-detail&case=… */
export function detailLink(origin: string, p: BlockedPartner) {
  return `${origin}/?view=rg-detail&case=${encodeURIComponent(p.id)}`;
}

/** Vier-Augen-Prinzip: alle Export-Control-Nutzer außer der Person, die den Datensatz erfasst hat. */
export function approvalRecipients(users: WorkspaceUser[], p: BlockedPartner) {
  return users.filter((user) => workspaceRole(user.role) === "export-control" && user.id !== p.enteredByUserId && user.email);
}

export function approvalRequestMail(p: BlockedPartner, recipients: WorkspaceUser[], sender: string, link: string, t: Translator): MailDraft {
  return {
    to: recipients.map((user) => user.email),
    subject: t("Vier-Augen-Freigabe angefragt: {0}", p.name),
    body: t("Hallo zusammen,\n\nich habe folgenden Geschäftspartner im Sanktionsregister erfasst und bitte um die Vier-Augen-Freigabe:\n\n{0}\n\nDatensatz im Register: {1}\n\nDie Freigabe muss eine andere Person aus Export Control erteilen.\n\nViele Grüße\n{2}",
      partnerLine(p, t), link, sender),
  };
}

export function embargoMail(p: BlockedPartner, sender: string, t: Translator): MailDraft {
  return {
    to: [EMBARGO_TEAM_EMAIL],
    subject: t("S-User-Sperre: {0}", p.name),
    body: t("Hallo Embargo-Team,\n\nbitte sperrt den S-User für folgenden Geschäftspartner:\n\n{0}\n\nDie Sperre ist im Sanktionsregister freigegeben (Vier-Augen-Prinzip). Bitte gebt uns kurz Bescheid, sobald die Sperre umgesetzt ist.\n\nViele Grüße\n{1}",
      partnerLine(p, t), sender),
  };
}

/** BL-034: Alle, die am Sperrablauf beteiligt waren (Export Control und Partner Teams), außer Display-only. */
export function completionRecipients(users: WorkspaceUser[]) {
  return users.filter((user) => workspaceRole(user.role) !== "display-only" && user.email);
}

export function completionMail(p: BlockedPartner, recipients: WorkspaceUser[], sender: string, link: string, t: Translator): MailDraft {
  const steps = STEP_ORDER.filter((step) => isApplicable(p, step))
    .map((step) => `- ${t(STEP_DEFS[step].label)}: ${p.completed[step] ? `${p.completed[step]!.by}` : t("erledigt")}`).join("\n");
  return {
    to: recipients.map((user) => user.email),
    subject: t("Sperre abgeschlossen: {0}", p.name),
    body: t("Hallo zusammen,\n\ndie Sperre für folgenden Geschäftspartner ist abgeschlossen, alle Sperrschritte sind erledigt:\n\n{0}\n\nRückmeldungen:\n{1}\n\nDatensatz im Register: {2}\n\nVielen Dank an alle Beteiligten.\n\nViele Grüße\n{3}",
      partnerLine(p, t), steps, link, sender),
  };
}
