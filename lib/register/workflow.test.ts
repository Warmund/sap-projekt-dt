import assert from "node:assert/strict";
import { test } from "node:test";
import { MOCK_PARTNERS } from "./mock-data";
import { approvalRecipients, completionMail, completionRecipients, embargoMail, mailtoHref, EMBARGO_TEAM_EMAIL } from "./mail";
import { AUTO_RESULT, classify, classificationHistory, completeStep, completedAt, COMPLETED_TEXT, CSV_LIST_PLACEHOLDER, currentListings, decide, etsCategories, migrate, notificationPending, overallStatus, removeListing, isManualStep, REVIEW_AGAIN_TEXT, SCG_STEPS, STEP_ORDER, stepStatuses } from "./workflow";
import { EXTERNAL_LISTS, classifyFromList, listLabel, listNameProblem, looksLikeEtsCategory, normalizeSanctionList, planListImport, SAP_EXAMPLE_LISTS } from "./lists";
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

test("one ETS category per customer; lists record why, and the history shows every change", () => {
  const blocked = decide(base, "approved", "Reviewer", "", now);
  assert.deepEqual(currentListings(blocked).map(({ list }) => list), ["EU-Sanktionsliste"]);
  // Adding a list does not change the customer's category.
  const added = classify(blocked, { list: " US-SDN-Liste ", ets: "ETS3", by: "EC", source: "Manuell", comment: "Listenupdate" }, now);
  assert.equal(added.ets, "ETS3");
  assert.deepEqual(added.sanctionsLists, ["EU-Sanktionsliste", "US-SDN-Liste"]);
  assert.deepEqual(etsCategories(added), ["ETS3"]);
  assert.equal(added.decision, "approved");
  assert.deepEqual(added.completed, blocked.completed);
  assert.equal(added.audit.at(-1)!.text, "Sanktionsliste ergänzt: US-SDN-Liste (Manuell, Listenupdate)");
  assert.deepEqual(classificationHistory(added).map(({ list, ets, previousEts }) => [list, ets, previousEts]), [["EU-Sanktionsliste", "ETS3", undefined], ["US-SDN-Liste", "ETS3", undefined]]);
  // Same list, same category: nothing to do.
  assert.equal(classify(added, { list: "US-SDN-Liste", ets: "ETS3", by: "EC", source: "Manuell" }, now), added);
  // Reclassification because of a list: one category for the whole customer.
  const later = new Date("2026-12-12T10:00:00.000Z");
  const changed = classify(added, { list: "EU-Sanktionsliste", ets: "ETS5", by: "EC", source: "Manuell" }, later);
  assert.equal(changed.ets, "ETS5");
  assert.deepEqual(etsCategories(changed), ["ETS5"]);
  assert.equal(changed.audit.at(-1)!.text, "Einstufung geändert: ETS ETS3 → ETS5 wegen EU-Sanktionsliste (Manuell)");
  assert.equal(changed.decision, "approved", "a running block stays; the change is only recorded");
  assert.equal(classificationHistory(changed).at(-1)!.previousEts, "ETS3");
  const eu = currentListings(changed).find((listing) => listing.list === "EU-Sanktionsliste")!;
  assert.equal(eu.since, base.gtsBlockedAt);
  // New list and new category in one step.
  const both = classify(changed, { list: "UN-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, later);
  assert.equal(both.audit.at(-1)!.text, "Sanktionsliste ergänzt: UN-Liste, ETS ETS5 → ETS4 (Manuell)");
  const csv = { ...base, sanctionsList: CSV_LIST_PLACEHOLDER, sanctionsLists: [CSV_LIST_PLACEHOLDER] };
  assert.deepEqual(classify(csv, { list: "UN-Liste", ets: "ETS3", by: "EC", source: "Manuell" }, now).sanctionsLists, ["UN-Liste"]);
  assert.deepEqual(classify(csv, { list: CSV_LIST_PLACEHOLDER, ets: "ETS4", by: "EC", source: "Manuell" }, now).sanctionsLists, [CSV_LIST_PLACEHOLDER]);
});

test("a customer can be removed from a list; the category stays and at least one list remains", () => {
  const blocked = decide(base, "approved", "Reviewer", "", now);
  const added = classify(blocked, { list: "US-SDN-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now);
  const later = new Date("2026-12-13T10:00:00.000Z");
  const removed = removeListing(added, { list: "US-SDN-Liste", by: "EC", comment: "Delisting", source: "Manuell" }, later);
  assert.deepEqual(removed.sanctionsLists, ["EU-Sanktionsliste"]);
  assert.equal(removed.ets, "ETS4", "delisting does not reclassify");
  assert.deepEqual(removed.completed, added.completed);
  assert.equal(removed.decision, "approved");
  const entry = classificationHistory(removed).at(-1)!;
  assert.equal(entry.removed, true); assert.equal(entry.ets, "ETS4"); assert.equal(entry.comment, "Delisting");
  assert.equal(removed.audit.at(-1)!.text, "Von Sanktionsliste entfernt: US-SDN-Liste (Delisting)");
  assert.equal(removeListing(removed, { list: "EU-Sanktionsliste", by: "EC", comment: "x", source: "Manuell" }, later), removed);
  assert.equal(removeListing(removed, { list: "UN-Liste", by: "EC", comment: "x", source: "Manuell" }, later), removed);
  const again = classify(removed, { list: "US-SDN-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, new Date("2026-12-14T10:00:00.000Z"));
  const us = currentListings(again).find((listing) => listing.list === "US-SDN-Liste")!;
  assert.equal(us.since, "2026-12-14T10:00:00.000Z"); assert.equal(classificationHistory(again).at(-1)!.previousEts, undefined);
});

test("a reclassification sends sanctioned-without-block and declined cases back to the four-eyes review", () => {
  const noBlock = decide(base, "sanctionedNoBlock", "Reviewer", "nur Auflagen", now);
  // Only adding a list is no reclassification.
  const listOnly = classify(noBlock, { list: "UK-Liste", ets: "ETS3", by: "EC", source: "Manuell" }, now);
  assert.equal(listOnly.decision, "sanctionedNoBlock");
  const reclassified = classify(noBlock, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now);
  assert.equal(reclassified.decision, "pending");
  assert.equal(reclassified.decidedBy, undefined);
  assert.equal(reclassified.decisionComment, undefined);
  assert.equal(overallStatus(reclassified, now), "Zur Freigabe");
  assert.equal(stepStatuses(reclassified, now).suser, "pendingApproval");
  assert.ok(reclassified.audit.some((entry) => entry.text.startsWith("Bestätigt als sanktioniert ohne Sperre")), "earlier decision stays in the audit trail");
  assert.equal(reclassified.audit.at(-1)!.text, `${REVIEW_AGAIN_TEXT}, bisher „Sanktioniert ohne Sperre“: ETS ETS3 → ETS4 wegen UK-Liste`);
  // The new review then starts the blocking steps as usual.
  const approved = decide(reclassified, "approved", "Reviewer 2", "", now);
  assert.equal(overallStatus(approved, now), "Sperrschritte laufen");
  const declined = decide(base, "declined", "Reviewer", "kein Treffer", now);
  assert.equal(classify(declined, { list: "EU-Sanktionsliste", ets: "ETS5", by: "EC", source: "Manuell" }, now).decision, "pending");
  // Pending and approved cases keep their state.
  assert.equal(classify(base, { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now).decision, "pending");
  assert.equal(classify(decide(base, "approved", "R", "", now), { list: "UK-Liste", ets: "ETS4", by: "EC", source: "Manuell" }, now).decision, "approved");
});

test("the I7P Control Table is a manual SCG task in step 7, next to IRDP and BCP", () => {
  assert.deepEqual([...SCG_STEPS], ["irdp", "bcp", "rcsc"]);
  assert.ok(!STEP_ORDER.includes("rcsc"), "no longer a step of its own");
  assert.equal(isManualStep("rcsc"), true);
  let p = decide({ ...base, cloudCustomer: true }, "approved", "Reviewer", "", now);
  assert.equal(p.completed.rcsc, undefined, "no automatic completion after approval");
  assert.equal(stepStatuses(p, now).rcsc, "running");
  for (const step of ["irdp", "bcp"] as const) p = completeStep(p, step, "SCG", undefined, now);
  assert.equal(stepStatuses(p, now).scg, "running", "SCG waits for I7P as well");
  assert.equal(stepStatuses(p, now).cloud, "waiting");
  p = completeStep(p, "rcsc", "SCG", undefined, now);
  assert.equal(p.completed.rcsc?.result, "I7P Control Table Board gepflegt");
  assert.equal(stepStatuses(p, now).scg, "done");
  assert.equal(stepStatuses(p, now).cloud, "running");
  // Ältere Fälle: automatischer Abschluss aus der Zeit vor dem 18.12. bleibt gültig.
  const legacy = { ...decide(base, "approved", "Reviewer", "", now), completed: { rcsc: { at: now.toISOString(), by: "System", result: AUTO_RESULT } } };
  assert.equal(stepStatuses(legacy, now).rcsc, "done");
});

test("the last completed step closes the block and records it (BL-034)", () => {
  let p = decide({ ...base, cloudCustomer: false }, "approved", "Reviewer", "", now);
  for (const step of ["suser", "irdp", "bcp", "notify"] as const) p = completeStep(p, step, "Team", undefined, now);
  // I7P gehört seit 18.12.2026 zur SCG und wird von Hand bestätigt; vorher bleibt die Sperre offen.
  assert.equal(overallStatus(p, now), "Sperrschritte laufen");
  assert.equal(stepStatuses(p, now).scg, "running");
  p = completeStep(p, "rcsc", "Team", undefined, now);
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

test("list import plan matches by BP ID or name and flags a new review for reclassified sanctioned-without-block cases", () => {
  const list = EXTERNAL_LISTS[0];
  const [first, second] = list.entries;
  const known = { ...base, id: "k1", bpId: first.bpId!, decision: "approved" as const };
  const noBlock = decide({ ...base, id: "k2", bpId: "other-id", name: second.name.toUpperCase().replace(",", "") }, "sanctionedNoBlock", "Reviewer", "x", now);
  const plan = planListImport(list, [known, noBlock]);
  assert.equal(plan[0].action, "addList");
  assert.equal(plan[0].previousEts, "ETS3");
  assert.equal(plan[0].reviewAgain, false, "approved cases are already blocked");
  assert.equal(plan[1].action, "addList");
  assert.equal(plan[1].partner?.id, "k2");
  assert.equal(plan[1].reviewAgain, true);
  assert.ok(plan.slice(2).every((item) => item.action === "new"));
  const imported = classifyFromList(known, list, first, "EC", now);
  assert.equal(imported.ets, first.ets);
  assert.equal(imported.classifications!.at(-1)!.reference, first.reference);
  assert.equal(planListImport(list, [imported])[0].action, "unchanged");
  const again = planListImport(list, [{ ...imported, ets: "ETS3" }])[0];
  assert.equal(again.action, "changeEts");
  assert.equal(again.previousEts, "ETS3");
  assert.equal(classifyFromList(noBlock, list, second, "EC", now).decision, "pending");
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

test("sanction list master data: code, name and regulator are required, ETS categories are no list names", () => {
  for (const name of ["ETS 4", "ets4", " ETS-8 "]) assert.equal(looksLikeEtsCategory(name), true);
  for (const name of ["EU-Sanktionsliste", "ETS-Liste Dezember", "UN 2026"]) assert.equal(looksLikeEtsCategory(name), false);
  assert.ok(listNameProblem("ETS 8"));
  assert.equal(listNameProblem("US-SDN-Liste"), undefined);
  assert.deepEqual(normalizeSanctionList({ code: " CMIC ", name: " Chinese Military Industrial Complex ", regulator: "US", description: "" }),
    { value: { code: "CMIC", name: "Chinese Military Industrial Complex", regulator: "US", description: "" } });
  assert.match((normalizeSanctionList({ code: "", name: "x", regulator: "US", description: "" }) as { error: string }).error, /Kürzel/);
  assert.match((normalizeSanctionList({ code: "ETS 4", name: "x", regulator: "US", description: "" }) as { error: string }).error, /ETS-Kategorie/);
  assert.match((normalizeSanctionList({ code: "CTL", name: "Canada List", regulator: " ", description: "" }) as { error: string }).error, /Regulator/);
  assert.match((normalizeSanctionList({ code: CSV_LIST_PLACEHOLDER, name: "x", regulator: "x", description: "" }) as { error: string }).error, /reserviert/);
  assert.ok("error" in normalizeSanctionList({ code: 4, name: "x", regulator: "x", description: "" }));
  const lists = SAP_EXAMPLE_LISTS.map((list, index) => ({ id: String(index), ...list }));
  assert.equal(listLabel("CMIC", lists), "CMIC – Chinese Military Industrial Complex");
  assert.equal(listLabel("Unbekannt", lists), "Unbekannt");
  assert.equal(new Set(SAP_EXAMPLE_LISTS.map((list) => list.code)).size, SAP_EXAMPLE_LISTS.length);
});
