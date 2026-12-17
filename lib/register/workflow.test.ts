import assert from "node:assert/strict";
import { test } from "node:test";
import { MOCK_PARTNERS } from "./mock-data";
import { approvalRecipients, completionMail, completionRecipients, embargoMail, mailtoHref, EMBARGO_TEAM_EMAIL } from "./mail";
import { classify, classificationHistory, completeStep, completedAt, COMPLETED_TEXT, CSV_LIST_PLACEHOLDER, currentListings, decide, etsCategories, migrate, notificationPending, overallStatus, removeListing, RESTART_TEXT, stepStatuses } from "./workflow";
import { EXTERNAL_LISTS, classifyFromList, listNameProblem, listSuggestions, looksLikeEtsCategory, planListImport } from "./lists";
import { dashboardSummary, matchesRegisterFilter } from "./dashboard";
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

test("wind-down cases can be approved immediately and enter the team queue on the Berlin start date", () => {
  const pending = { ...base, blockingStartsOn: "2026-12-11" };
  const minuteBefore = new Date("2026-12-10T22:59:00Z");
  const start = new Date("2026-12-10T23:00:00Z");
  assert.equal(overallStatus(pending, start), "Zur Freigabe");
  assert.equal(stepStatuses(pending, start).irdp, "pendingApproval");

  const approved = decide(pending, "approved", "Reviewer", "", now);
  assert.equal(approved.decidedAt, now.toISOString());
  assert.deepEqual(approved.completed, {});
  assert.match(approved.audit.at(-1)!.text, /Wind-down-Periode läuft/);
  assert.equal(overallStatus(approved, minuteBefore), "Wind-down-Periode");
  assert.ok(Object.values(stepStatuses(approved, minuteBefore)).every((status) => status === "windDown"));
  assert.equal(notificationPending(approved, minuteBefore), false);
  assert.equal(completeStep(approved, "irdp", "Team", undefined, minuteBefore), approved);
  assert.equal(matchesRegisterFilter(approved, "open", minuteBefore), false);
  assert.deepEqual(dashboardSummary([approved], [], minuteBefore).runningSteps, []);

  assert.equal(overallStatus(approved, start), "Sperrschritte laufen");
  assert.equal(stepStatuses(approved, start).irdp, "running");
  assert.equal(stepStatuses(approved, start).cloud, "waiting");
  assert.equal(notificationPending(approved, start), true);
  assert.equal(completeStep(approved, "irdp", "Team", undefined, start).completed.irdp?.by, "Team");
});

test("each sanctions list keeps its own ETS category and the history shows every change", () => {
  const blocked = decide(base, "approved", "Reviewer", "", now);
  assert.deepEqual(currentListings(blocked).map(({ list, ets }) => ({ list, ets })), [{ list: "EU-Sanktionsliste", ets: "ETS3" }]);
  const added = classify(blocked, { list: " US-SDN-Liste ", ets: "ETS4", by: "EC", source: "Manuell", comment: "Listenupdate" }, now);
  assert.equal(added.ets, "ETS4");
  assert.deepEqual(added.sanctionsLists, ["EU-Sanktionsliste", "US-SDN-Liste"]);
  assert.deepEqual(etsCategories(added), ["ETS3", "ETS4"]);
  assert.equal(added.decision, "approved");
  assert.deepEqual(added.completed, blocked.completed);
  assert.equal(added.audit.at(-1)!.text, "Sanktionsliste ergänzt: US-SDN-Liste (ETS4) (Manuell, Listenupdate)");
  // Derived starting point plus the new entry.
  assert.deepEqual(classificationHistory(added).map(({ list, ets, previousEts }) => [list, ets, previousEts]), [["EU-Sanktionsliste", "ETS3", undefined], ["US-SDN-Liste", "ETS4", undefined]]);
  assert.equal(classify(added, { list: "US-SDN-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now), added);
  const later = new Date("2026-12-12T10:00:00.000Z");
  const changed = classify(added, { list: "EU-Sanktionsliste", ets: "ETS5", by: "EC", source: "Manuell" }, later);
  assert.equal(changed.ets, "ETS5");
  assert.deepEqual(etsCategories(changed), ["ETS4", "ETS5"]);
  assert.equal(changed.audit.at(-1)!.text, "Einstufung geändert: EU-Sanktionsliste: ETS3 → ETS5 (Manuell)");
  const eu = currentListings(changed).find((listing) => listing.list === "EU-Sanktionsliste")!;
  assert.equal(eu.since, base.gtsBlockedAt);
  assert.equal(eu.changedAt, later.toISOString());
  assert.equal(classificationHistory(changed).at(-1)!.previousEts, "ETS3");
  const csv = { ...base, sanctionsList: CSV_LIST_PLACEHOLDER, sanctionsLists: [CSV_LIST_PLACEHOLDER] };
  assert.deepEqual(classify(csv, { list: "UN-Liste", ets: "ETS3", by: "EC", source: "Manuell" }, now).sanctionsLists, ["UN-Liste"]);
  assert.deepEqual(classify(csv, { list: CSV_LIST_PLACEHOLDER, ets: "ETS4", by: "EC", source: "Manuell" }, now).sanctionsLists, [CSV_LIST_PLACEHOLDER]);
});

test("a customer can be removed from a list; the history keeps the entry and at least one list remains", () => {
  const blocked = decide(base, "approved", "Reviewer", "", now);
  const added = classify(blocked, { list: "US-SDN-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now);
  const later = new Date("2026-12-13T10:00:00.000Z");
  const removed = removeListing(added, { list: "US-SDN-Liste", by: "EC", comment: "Delisting", source: "Manuell" }, later);
  assert.deepEqual(removed.sanctionsLists, ["EU-Sanktionsliste"]);
  assert.equal(removed.ets, "ETS3");
  assert.deepEqual(etsCategories(removed), ["ETS3"]);
  assert.deepEqual(removed.completed, added.completed);
  assert.equal(removed.decision, "approved");
  const entry = classificationHistory(removed).at(-1)!;
  assert.equal(entry.removed, true); assert.equal(entry.ets, "ETS4"); assert.equal(entry.comment, "Delisting");
  assert.equal(removed.audit.at(-1)!.text, "Von Sanktionsliste entfernt: US-SDN-Liste (ETS4) (Delisting)");
  // The last remaining list and unknown lists cannot be removed.
  assert.equal(removeListing(removed, { list: "EU-Sanktionsliste", by: "EC", comment: "x", source: "Manuell" }, later), removed);
  assert.equal(removeListing(removed, { list: "UN-Liste", by: "EC", comment: "x", source: "Manuell" }, later), removed);
  // Back on the list later: counts as a new listing with a new start date.
  const again = classify(removed, { list: "US-SDN-Liste", ets: "ETS2", by: "EC", source: "Manuell" }, new Date("2026-12-14T10:00:00.000Z"));
  const us = currentListings(again).find((listing) => listing.list === "US-SDN-Liste")!;
  assert.equal(us.since, "2026-12-14T10:00:00.000Z"); assert.equal(classificationHistory(again).at(-1)!.previousEts, undefined);
});

test("reclassification can start the blocking steps directly for sanctioned-without-block cases (#62)", () => {
  const noBlock = decide(base, "sanctionedNoBlock", "Reviewer", "nur Auflagen", now);
  const plain = classify(noBlock, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now);
  assert.equal(plain.decision, "sanctionedNoBlock");
  const restarted = classify(noBlock, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell", startBlocking: true }, now);
  assert.equal(restarted.decision, "approved");
  assert.equal(overallStatus(restarted, now), "Sperrschritte laufen");
  assert.equal(stepStatuses(restarted, now).suser, "running");
  assert.equal(restarted.completed.ticketsShn?.by, "System");
  assert.ok(restarted.audit.some((entry) => entry.text.startsWith("Bestätigt als sanktioniert ohne Sperre")));
  assert.ok(restarted.audit.some((entry) => entry.text === `${RESTART_TEXT}: UK-Liste (ETS4)`));
  // Approved and pending cases are not restarted.
  const approved = decide(base, "approved", "Reviewer", "", now);
  assert.equal(classify(approved, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell", startBlocking: true }, now).decision, "approved");
  assert.equal(classify(base, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell", startBlocking: true }, now).decision, "pending");
});

test("the last completed step closes the block and records it (BL-034)", () => {
  let p = decide({ ...base, cloudCustomer: false }, "approved", "Reviewer", "", now);
  for (const step of ["suser", "irdp", "bcp", "notify"] as const) p = completeStep(p, step, "Team", undefined, now);
  assert.equal(overallStatus(p, now), "Abgeschlossen");
  assert.equal(p.audit.at(-1)!.text, COMPLETED_TEXT);
  assert.equal(p.audit.filter((entry) => entry.text === COMPLETED_TEXT).length, 1);
  assert.equal(completedAt(p, now), now.toISOString());
  const users = [
    { id: "ec", name: "EC", email: "ec@example.com", role: "export-control" },
    { id: "viewer", name: "Viewer", email: "viewer@example.com", role: "display-only" },
    { id: "scg", name: "SCG", email: "scg@example.com", role: "scg" },
  ];
  assert.deepEqual(completionRecipients(users).map((user) => user.id), ["ec", "scg"]);
  const mail = completionMail(p, completionRecipients(users), "EC", "https://example.test", t);
  assert.ok(mailtoHref(mail).startsWith("mailto:ec@example.com,scg@example.com?subject="));
  assert.ok(mail.body.includes("alle Sperrschritte sind erledigt"));
});

test("list import plan matches by BP ID or name and offers a restart only for sanctioned-without-block cases", () => {
  const list = EXTERNAL_LISTS[0];
  const [first, second] = list.entries;
  const known = { ...base, id: "k1", bpId: first.bpId!, decision: "approved" as const };
  const noBlock = decide({ ...base, id: "k2", bpId: "other-id", name: second.name.toUpperCase().replace(",", "") }, "sanctionedNoBlock", "Reviewer", "x", now);
  const plan = planListImport(list, [known, noBlock]);
  assert.equal(plan[0].action, "addList");
  assert.equal(plan[0].canStartBlocking, false);
  assert.equal(plan[1].action, "addList");
  assert.equal(plan[1].partner?.id, "k2");
  assert.equal(plan[1].canStartBlocking, true);
  assert.ok(plan.slice(2).every((item) => item.action === "new"));
  const imported = classifyFromList(known, list, first, "EC", false, now);
  assert.equal(imported.classifications!.at(-1)!.reference, first.reference);
  assert.equal(planListImport(list, [imported])[0].action, "unchanged");
  const changed = { ...imported, classifications: imported.classifications!.map((entry) => entry.list === list.name ? { ...entry, ets: "ETS3" as const } : entry) };
  const again = planListImport(list, [changed])[0];
  assert.equal(again.action, "changeEts");
  assert.equal(again.previousEts, "ETS3");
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

test("list names: known lists are suggested, ETS categories are rejected as list names", () => {
  for (const name of ["ETS 4", "ets4", " ETS-8 "]) assert.equal(looksLikeEtsCategory(name), true);
  for (const name of ["EU-Sanktionsliste", "ETS-Liste Dezember", "UN 2026"]) assert.equal(looksLikeEtsCategory(name), false);
  assert.ok(listNameProblem("ETS 8"));
  assert.equal(listNameProblem("US-SDN-Liste"), undefined);
  const withOddList = classify(decide(base, "approved", "Reviewer", "", now), { list: "ETS 4", ets: "ETS4", by: "EC", source: "Manuell" }, now);
  const suggestions = listSuggestions([withOddList, { ...base, sanctionsList: CSV_LIST_PLACEHOLDER, sanctionsLists: [CSV_LIST_PLACEHOLDER] }]);
  assert.ok(suggestions.includes("EU-Sanktionsliste") && suggestions.includes("UK-Sanktionsliste"));
  assert.ok(!suggestions.includes("ETS 4") && !suggestions.includes(CSV_LIST_PLACEHOLDER));
  assert.equal(new Set(suggestions).size, suggestions.length);
});

