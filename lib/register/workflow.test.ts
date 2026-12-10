import assert from "node:assert/strict";
import { test } from "node:test";
import { MOCK_PARTNERS } from "./mock-data";
import { approvalRecipients, embargoMail, mailtoHref, EMBARGO_TEAM_EMAIL } from "./mail";
import { completeStep, CSV_LIST_PLACEHOLDER, decide, migrate, overallStatus, reclassify, stepStatuses } from "./workflow";
import type { BlockedPartner } from "./types";

const t = (message: string, ...args: (string | number | undefined)[]) => message.replace(/\{(\d+)\}/g, (_, i: string) => String(args[Number(i)] ?? ""));
const base: BlockedPartner = {
  ...MOCK_PARTNERS[0], id: "p1", decision: "pending", decidedBy: undefined, decidedAt: undefined, decisionComment: undefined,
  cloudCustomer: true, tenants: [], completed: {}, audit: [], ets: "ETS3",
  sanctionsList: "EU-Sanktionsliste", sanctionsLists: ["EU-Sanktionsliste"], enteredByUserId: "maker",
};
const now = new Date("2026-12-10T10:00:00.000Z");

test("S-User block is a manual step for Export Control that runs in parallel", () => {
  const approved = decide(base, "approved", "Reviewer", "", now);
  assert.equal(approved.completed.suser, undefined);
  const statuses = stepStatuses(approved);
  assert.equal(statuses.suser, "running");
  assert.equal(statuses.scg, "running");
  assert.equal(statuses.cloud, "waiting");
  assert.equal(overallStatus(approved), "Sperrschritte laufen");
  const done = completeStep(approved, "suser", "EC", undefined, now);
  assert.equal(done.completed.suser?.result, "S-User-Sperre durch Embargo-Team bestätigt");
  assert.equal(stepStatuses(done).suser, "done");
  // Older approvals with the automatic demo record stay completed.
  assert.equal(stepStatuses({ ...approved, completed: { suser: { at: now.toISOString(), by: "System", result: "x" } } }).suser, "done");
});

test("migrated customers skip review and blocking steps", () => {
  const migrated = migrate(base, "EC", "Altfall 2023", now);
  assert.equal(migrated.decision, "migrated");
  assert.equal(overallStatus(migrated), "Migriert");
  assert.ok(Object.values(stepStatuses(migrated)).every((status) => status === "migrated" || status === "notApplicable"));
  assert.match(migrated.audit.at(-1)!.text, /Bestandsfall.*: Altfall 2023$/);
  assert.equal(migrate(migrated, "EC", "", now), migrated);
  assert.equal(completeStep(migrated, "suser", "EC", undefined, now), migrated);
});

test("reclassification records new ETS category and additional lists in the audit trail", () => {
  const blocked = decide(base, "approved", "Reviewer", "", now);
  const next = reclassify(blocked, "ETS4", [" US-SDN-Liste ", "EU-Sanktionsliste", ""], "EC", "Listenupdate", now);
  assert.equal(next.ets, "ETS4");
  assert.deepEqual(next.sanctionsLists, ["EU-Sanktionsliste", "US-SDN-Liste"]);
  assert.equal(next.decision, "approved");
  assert.deepEqual(next.completed, blocked.completed);
  assert.equal(next.audit.at(-1)!.text, "Einstufung geändert: ETS3 → ETS4; Sanktionsliste ergänzt: US-SDN-Liste (Listenupdate)");
  assert.equal(reclassify(next, "ETS4", ["US-SDN-Liste"], "EC", "", now), next);
  const csv = { ...base, sanctionsList: CSV_LIST_PLACEHOLDER, sanctionsLists: [CSV_LIST_PLACEHOLDER] };
  assert.deepEqual(reclassify(csv, "ETS3", ["UN-Liste"], "EC", "", now).sanctionsLists, ["UN-Liste"]);
  assert.deepEqual(reclassify(csv, "ETS4", [], "EC", "", now).sanctionsLists, [CSV_LIST_PLACEHOLDER]);
});

test("mail drafts: approval goes to other Export Control users, S-User mail to the embargo team", () => {
  const users = [
    { id: "maker", name: "Maker", email: "maker@example.com", role: "export-control" },
    { id: "reviewer", name: "Reviewer", email: "reviewer@example.com", role: "export-control" },
    { id: "admin", name: "Admin", email: "admin@example.com", role: "admin" },
    { id: "viewer", name: "Viewer", email: "viewer@example.com", role: "display-only" },
    { id: "scg", name: "SCG", email: "scg@example.com", role: "scg" },
  ];
  assert.deepEqual(approvalRecipients(users, base).map((user) => user.id), ["reviewer", "admin"]);
  const href = mailtoHref(embargoMail(base, "EC", t));
  assert.ok(href.startsWith(`mailto:${EMBARGO_TEAM_EMAIL}?subject=`));
  assert.ok(decodeURIComponent(href).includes(`BP ${base.bpId}`));
});
