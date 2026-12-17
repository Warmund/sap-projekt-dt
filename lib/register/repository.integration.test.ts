import { AUTO_RESULT, stepStatuses } from "./workflow";
import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { changeRegister, readRegister } from "./repository";
import type { BlockedPartner } from "./types";
import { EXTERNAL_LISTS } from "./lists";

test("persistent lifecycle: two-person review, ordering, stale writes, audit, missing cloud data", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const bpId = `test-${randomUUID()}`;
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const reviewer = { id: "integration-reviewer", name: "Integration Reviewer" };
  const input: BlockedPartner = {
    id: "ignored-client-id", bpId, erpId: "test-erp", name: "Integration fixture", country: "Test", ets: "ETS3",
    gtsBlockedAt: "2026-11-17T12:34:56.000Z", enteredBy: "Untrusted client", sanctionsList: "Test list", decision: "approved",
    cloudCustomer: true, tenants: [], specialCategory: null, comment: "Temporary integration fixture", completed: {}, audit: [],
  };
  try {
    const successRoom = await db.registerTag.findUniqueOrThrow({ where: { name: "SuccessRoom" } });
    await changeRegister({ kind: "createTag", name: "Integration Tag" }, maker);
    const newTag = await db.registerTag.findUniqueOrThrow({ where: { name: "Integration Tag" } });
    await assert.rejects(changeRegister({ kind: "createTag", name: "integration tag" }, maker), /existiert bereits/);
    await changeRegister({ kind: "create", partner: input }, maker);
    let p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    await changeRegister({ kind: "setTags", id: p.id, version: p.version!, tagIds: [successRoom.id, newTag.id] }, maker);
    p = (await readRegister()).partners.find((partner) => partner.id === p.id)!;
    assert.deepEqual(p.tags?.map((tag) => tag.name).sort(), ["Integration Tag", "SuccessRoom"]);
    assert.deepEqual(p.sanctionsLists, ["Test list"]);
    assert.equal(p.decision, "pending"); assert.equal(p.enteredBy, maker.name);
    assert.equal(p.gtsBlockedAt, input.gtsBlockedAt);
    await assert.rejects(changeRegister({ kind: "decide", id: p.id, version: p.version!, decision: "approved", comment: "" }, maker), /Vier-Augen/);
    await assert.rejects(changeRegister({ kind: "decide", id: p.id, version: p.version!, decision: "declined", comment: "" }, reviewer));
    const pendingVersion = p.version!;
    await changeRegister({ kind: "decide", id: p.id, version: pendingVersion, decision: "approved", comment: "Checked" }, reviewer);
    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: pendingVersion, step: "ticketsShn" }, reviewer), /inzwischen geändert/);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.completed.suser, undefined);
    assert.equal(p.completed.ticketsShn?.by, "System");
    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "rcsc" }, reviewer), /noch nicht freigegeben/);
    assert.deepEqual(stepStatuses(p), {
      suser: "running", ticketsShn: "done", rcsc: "done", notify: "done",
      irdp: "running", bcp: "running", scg: "running", cloud: "waiting",
    });
    assert.equal(p.completed.bcp, undefined);
    await db.registerStep.create({ data: { partnerId: p.id, key: "bcp", at: new Date(), by: "System", result: AUTO_RESULT } });
    assert.equal(stepStatuses((await readRegister()).partners.find((partner) => partner.id === p.id)!).bcp, "running");
    await db.registerStep.create({ data: { partnerId: p.id, key: "notify", at: new Date(), by: reviewer.name, result: "SIMULIERT: Test" } });
    assert.equal((await readRegister()).partners.find((p) => p.bpId === bpId)?.completed.notify, undefined);

    const otherBpId = bpId + "-other";
    await changeRegister({ kind: "create", partner: { ...input, bpId: otherBpId } }, maker);
    let other = (await readRegister()).partners.find((partner) => partner.bpId === otherBpId)!;
    await changeRegister({ kind: "decide", id: other.id, version: other.version!, decision: "approved", comment: "" }, reviewer);
    other = (await readRegister()).partners.find((partner) => partner.bpId === otherBpId)!;
    const customers = [p, other].map(({ id, version }) => ({ id, version: version! })).sort((a, b) => a.id.localeCompare(b.id));
    const stale = [customers[0], { ...customers[1], version: customers[1].version - 1 }];
    await assert.rejects(changeRegister({ kind: "confirmNotifications", customers: stale }, reviewer), /inzwischen geändert/);
    assert.equal((await readRegister()).partners.find((partner) => partner.id === customers[0].id)?.completed.notify, undefined);
    await changeRegister({ kind: "confirmNotifications", customers }, reviewer);
    const notified = (await readRegister()).partners.filter((partner) => customers.some(({ id }) => id === partner.id));
    assert.equal(notified.length, 2);
    for (const partner of notified) assert.equal(partner.completed.notify?.result, "E-Mail-Versand bestätigt");
    p = notified.find((partner) => partner.bpId === bpId)!;

    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "scg" }, reviewer), /Ungültiger Sperrschritt/);
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "bcp" }, reviewer);
    p = (await readRegister()).partners.find((partner) => partner.bpId === bpId)!;
    assert.equal(p.completed.bcp?.by, reviewer.name);
    assert.equal(stepStatuses(p).scg, "running");
    assert.equal(stepStatuses(p).cloud, "waiting");
    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "cloud" }, reviewer), /noch nicht freigegeben/);
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "irdp" }, reviewer);
    p = (await readRegister()).partners.find((partner) => partner.bpId === bpId)!;
    assert.equal(p.completed.irdp?.by, reviewer.name);
    assert.equal(stepStatuses(p).scg, "done");
    assert.equal(stepStatuses(p).cloud, "running");
    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "cloud" }, reviewer), /Cloud-Tenants fehlen/);
    assert.equal(p.audit.length, 7);
    assert.equal(p.decision, "approved");
    const tenant = { lob: "Test LoB", product: "Test Product", tenantId: "test-tenant", ticket: "test-ticket" };
    await changeRegister({ kind: "addTenant", id: p.id, version: p.version!, tenant: { ...tenant, tenantId: "wrong-tenant" } }, reviewer);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    await changeRegister({ kind: "removeTenant", id: p.id, version: p.version!, tenantId: "wrong-tenant" }, reviewer);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    await changeRegister({ kind: "addTenant", id: p.id, version: p.version!, tenant }, reviewer);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.deepEqual(p.tenants, [tenant]);
    await assert.rejects(changeRegister({ kind: "addTenant", id: p.id, version: p.version!, tenant }, reviewer), /schon erfasst/);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.ok(p.audit.some((entry) => entry.text === "Cloud-Tenant entfernt: wrong-tenant"));
    assert.ok(p.audit.some((entry) => entry.text === "Cloud-Tenant ergänzt: test-tenant (Test Product, Test LoB)"));
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "cloud" }, reviewer);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.completed.cloud?.by, reviewer.name);
    await assert.rejects(changeRegister({ kind: "removeTenant", id: p.id, version: p.version!, tenantId: "test-tenant" }, reviewer), /schon bestätigt/);
    assert.equal(stepStatuses(p).suser, "running");
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "suser" }, reviewer);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.completed.suser?.by, reviewer.name);

    // Einstufung je Liste nachtragen: ohne Vier-Augen, auch durch die erfassende Person.
    assert.equal(p.audit.at(-1)?.text, "Sperre abgeschlossen: alle Sperrschritte erledigt");
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS3", comment: "" }, maker), /Keine Änderung/);
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS9" as never, comment: "" }, maker), /ETS-Kategorie/);
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "", startBlocking: true }, maker), /nur bei/);
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "Update" }, maker);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.ets, "ETS4");
    assert.deepEqual(p.sanctionsLists, ["Test list", "Second list"]);
    assert.equal(p.decision, "approved");
    assert.equal(p.audit.at(-1)?.text, "Sanktionsliste ergänzt: Second list (ETS4) (Manuell, Update)");
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS5", comment: "" }, maker);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.deepEqual(p.classifications?.map(({ list, ets, previousEts, source }) => [list, ets, previousEts ?? null, source]), [
      ["Test list", "ETS3", null, "GTS (simuliert)"], ["Second list", "ETS4", null, "Manuell"], ["Test list", "ETS5", "ETS3", "Manuell"],
    ]);

    // Sanktioniert ohne Sperre, dann Sperrpflicht nach Umstufung (#62): Sperrschritte starten direkt.
    const noBlockBpId = bpId + "-noblock";
    await changeRegister({ kind: "create", partner: { ...input, bpId: noBlockBpId } }, maker);
    let noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    await changeRegister({ kind: "decide", id: noBlock.id, version: noBlock.version!, decision: "sanctionedNoBlock", comment: "Auflagen" }, reviewer);
    noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    await changeRegister({ kind: "reclassify", id: noBlock.id, version: noBlock.version!, list: "Test list", ets: "ETS4", comment: "", startBlocking: true }, maker);
    noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    assert.equal(noBlock.decision, "approved");
    assert.equal(noBlock.completed.ticketsShn?.by, "System");
    assert.equal(stepStatuses(noBlock).suser, "running");

    // Bestandsfall: ohne Vier-Augen, nur aus „Zur Freigabe“.
    const migratedBpId = bpId + "-migrated";
    await changeRegister({ kind: "create", partner: { ...input, bpId: migratedBpId } }, maker);
    let migrated = (await readRegister()).partners.find((partner) => partner.bpId === migratedBpId)!;
    await changeRegister({ kind: "migrate", id: migrated.id, version: migrated.version!, comment: "Altfall" }, maker);
    migrated = (await readRegister()).partners.find((partner) => partner.bpId === migratedBpId)!;
    assert.equal(migrated.decision, "migrated");
    assert.equal(migrated.decisionComment, "Altfall");
    assert.equal(stepStatuses(migrated).suser, "migrated");
    await assert.rejects(changeRegister({ kind: "migrate", id: migrated.id, version: migrated.version!, comment: "" }, maker), /Nur Datensätze/);
    await assert.rejects(changeRegister({ kind: "complete", id: migrated.id, version: migrated.version!, step: "suser" }, reviewer), /noch nicht freigegeben/);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId: { in: [bpId, bpId + "-other", bpId + "-migrated", bpId + "-noblock"] } } });
    await db.registerTag.deleteMany({ where: { name: "Integration Tag" } });
    await db.$disconnect();
  }
});

test("list import: known customers get the list, new hits wait for approval", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const list = EXTERNAL_LISTS[0];
  const bpIds = list.entries.map((entry) => entry.bpId!);
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const reviewer = { id: "integration-reviewer", name: "Integration Reviewer" };
  if (await db.registerPartner.count({ where: { bpId: { in: bpIds } } })) return; // Demo data already present: keep it untouched.
  try {
    await changeRegister({ kind: "createFromGts", bpId: "1000612", tagIds: [], sanctionsLists: ["EU-Sanktionsliste"] }, maker);
    let known = (await readRegister()).partners.find((partner) => partner.bpId === "1000612")!;
    await changeRegister({ kind: "decide", id: known.id, version: known.version!, decision: "sanctionedNoBlock", comment: "Auflagen" }, reviewer);
    await changeRegister({ kind: "importList", listId: list.id, startBlockingBpIds: ["1000612"] }, maker);
    const partners = (await readRegister()).partners.filter((partner) => bpIds.includes(partner.bpId));
    assert.equal(partners.length, list.entries.length);
    known = partners.find((partner) => partner.bpId === "1000612")!;
    assert.deepEqual(known.sanctionsLists, ["EU-Sanktionsliste", list.name]);
    assert.equal(known.decision, "approved");
    assert.equal(known.classifications?.at(-1)?.source, `Listenimport: ${list.name}, Stand ${list.version}`);
    const fresh = partners.filter((partner) => partner.bpId !== "1000612");
    assert.ok(fresh.every((partner) => partner.decision === "pending" && partner.enteredByUserId === maker.id));
    await assert.rejects(changeRegister({ kind: "importList", listId: list.id, startBlockingBpIds: [] }, maker), /Keine Änderung/);
    await assert.rejects(changeRegister({ kind: "importList", listId: "unknown", startBlockingBpIds: [] }, maker), /nicht verfügbar/);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId: { in: bpIds } } });
    await db.$disconnect();
  }
});

test("uploaded list import validates rows on the server and creates new hits", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const bpId = `upload-${Date.now()}`;
  try {
    await assert.rejects(changeRegister({ kind: "importUploadedList", name: " ", fileName: "x.csv", entries: [{ name: "A", country: "Iran", ets: "ETS4", bpId }], startBlockingBpIds: [] }, maker), /Namen/);
    await assert.rejects(changeRegister({ kind: "importUploadedList", name: "Test-Upload", fileName: "x.csv", entries: [{ name: "A", country: "Iran", ets: "ETS9", bpId }], startBlockingBpIds: [] }, maker), /Zeile 2: Unbekannte ETS-Kategorie/);
    await changeRegister({ kind: "importUploadedList", name: "Test-Upload", fileName: "x.csv", entries: [{ name: "Upload Test GmbH", country: "Iran", ets: "ets 5", bpId, reference: "R-1" }], startBlockingBpIds: [] }, maker);
    const created = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(created.decision, "pending");
    assert.equal(created.ets, "ETS5");
    assert.equal(created.erpId, "");
    assert.deepEqual(created.sanctionsLists, ["Test-Upload"]);
    assert.equal(created.classifications?.[0].source, "Listenimport: Test-Upload, Datei x.csv");
    assert.equal(created.audit[0].text, "Aus Listenimport angelegt: Test-Upload, Datei x.csv; zur Vier-Augen-Prüfung.");
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId } });
    await db.$disconnect();
  }
});

test("removing a customer from a list is stored in the history and survives a reload", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const bpId = `test-${randomUUID()}`;
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const input: BlockedPartner = {
    id: "ignored", bpId, erpId: "test-erp", name: "Delisting fixture", country: "Test", ets: "ETS3",
    gtsBlockedAt: "2026-11-17T12:34:56.000Z", enteredBy: "Untrusted client", sanctionsList: "Test list", decision: "approved",
    cloudCustomer: false, tenants: [], specialCategory: null, comment: "Temporary integration fixture", completed: {}, audit: [],
  };
  const load = async () => (await readRegister()).partners.find((p) => p.bpId === bpId)!;
  try {
    await changeRegister({ kind: "create", partner: input }, maker);
    let p = await load();
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "" }, maker);
    p = await load();
    assert.deepEqual(p.sanctionsLists, ["Test list", "Second list"]);
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Second list", comment: " " }, maker), /Textangabe/);
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Unknown", comment: "x" }, maker), /nicht auf dieser Liste/);
    await changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Second list", comment: "Delisting" }, maker);
    p = await load();
    assert.deepEqual(p.sanctionsLists, ["Test list"]);
    assert.equal(p.ets, "ETS3");
    const last = p.classifications!.at(-1)!;
    assert.deepEqual([last.list, last.ets, last.removed, last.source, last.comment], ["Second list", "ETS4", true, "Manuell", "Delisting"]);
    assert.ok(p.audit.some((entry) => entry.text === "Von Sanktionsliste entfernt: Second list (ETS4) (Delisting)"));
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Test list", comment: "x" }, maker), /mindestens einer Liste/);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId } });
    await db.$disconnect();
  }
});
