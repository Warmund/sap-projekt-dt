import { AUTO_RESULT, stepStatuses } from "./workflow";
import "dotenv/config";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { db } from "../db";
import { addAttachment, changeRegister, readAttachment, readRegister, MAX_ATTACHMENT_BYTES } from "./repository";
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
    // I7P ist seit 18.12.2026 eine Aufgabe der SCG und wird nach der Freigabe nicht mehr automatisch erledigt.
    assert.equal(p.completed.rcsc, undefined);
    assert.deepEqual(stepStatuses(p), {
      suser: "running", ticketsShn: "done", notify: "done",
      irdp: "running", bcp: "running", rcsc: "running", scg: "running", cloud: "waiting",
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
    assert.equal(stepStatuses(p).scg, "running", "SCG waits for the I7P Control Table");
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "rcsc" }, reviewer);
    p = (await readRegister()).partners.find((partner) => partner.bpId === bpId)!;
    assert.equal(p.completed.rcsc?.by, reviewer.name);
    assert.equal(stepStatuses(p).scg, "done");
    assert.equal(stepStatuses(p).cloud, "running");
    await assert.rejects(changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "cloud" }, reviewer), /Cloud-Tenants fehlen/);
    assert.equal(p.audit.length, 8);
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

    // Laufende Sperre: Liste ergänzen und umstufen wird nur festgehalten, eine ETS-Kategorie je Kunde.
    assert.equal(p.audit.at(-1)?.text, "Sperre abgeschlossen: alle Sperrschritte erledigt");
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS3", comment: "" }, maker), /Keine Änderung/);
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS9" as never, comment: "" }, maker), /ETS-Kategorie/);
    await assert.rejects(changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "" }, maker), /fehlt in den Stammdaten/);
    await changeRegister({ kind: "saveSanctionList", code: "Second list", name: "Second list", regulator: "Test", description: "" }, maker);
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "Update" }, maker);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.ets, "ETS4");
    assert.deepEqual(p.sanctionsLists, ["Test list", "Second list"]);
    assert.equal(p.decision, "approved");
    assert.equal(p.audit.at(-1)?.text, "Sanktionsliste ergänzt: Second list, ETS ETS3 → ETS4 (Manuell, Update)");
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Test list", ets: "ETS5", comment: "" }, maker);
    p = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(p.decision, "approved");
    assert.deepEqual(p.classifications?.map(({ list, ets, previousEts, source }) => [list, ets, previousEts ?? null, source]), [
      ["Test list", "ETS3", null, "GTS (simuliert)"], ["Second list", "ETS4", "ETS3", "Manuell"], ["Test list", "ETS5", "ETS4", "Manuell"],
    ]);

    // Sanktioniert ohne Sperre, dann Umstufung: erneut zur Vier-Augen-Freigabe (SAP, 18.12.2026).
    const noBlockBpId = bpId + "-noblock";
    await changeRegister({ kind: "create", partner: { ...input, bpId: noBlockBpId } }, maker);
    let noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    await changeRegister({ kind: "decide", id: noBlock.id, version: noBlock.version!, decision: "sanctionedNoBlock", comment: "Auflagen" }, reviewer);
    noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    await changeRegister({ kind: "reclassify", id: noBlock.id, version: noBlock.version!, list: "Test list", ets: "ETS4", comment: "" }, maker);
    noBlock = (await readRegister()).partners.find((partner) => partner.bpId === noBlockBpId)!;
    assert.equal(noBlock.decision, "pending");
    assert.equal(noBlock.decidedBy, undefined);
    assert.equal(noBlock.decidedAt, undefined);
    assert.equal(noBlock.decisionComment, undefined);
    assert.equal(stepStatuses(noBlock).suser, "pendingApproval");
    await assert.rejects(changeRegister({ kind: "decide", id: noBlock.id, version: noBlock.version!, decision: "approved", comment: "" }, maker), /Vier-Augen/);
    await changeRegister({ kind: "decide", id: noBlock.id, version: noBlock.version!, decision: "approved", comment: "" }, reviewer);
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
    await db.registerSanctionList.deleteMany({ where: { code: "Second list" } });
    await db.$disconnect();
  }
});

test("list import: known customers get the list, new hits wait for approval", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const list = EXTERNAL_LISTS[0];
  const bpIds = list.entries.map((entry) => entry.bpId!);
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const reviewer = { id: "integration-reviewer", name: "Integration Reviewer" };
  if (await db.registerPartner.count({ where: { bpId: { in: bpIds } } })) return; // Demo data already present: keep it untouched.
  const created = await ensureLists(["EU-Sanktionsliste"]);
  const demoListExisted = !!await db.registerSanctionList.findUnique({ where: { code: list.name } });
  try {
    await assert.rejects(changeRegister({ kind: "createFromGts", bpId: "1000612", tagIds: [], sanctionsLists: ["Unbekannte Liste"] }, maker), /fehlt in den Stammdaten/);
    await changeRegister({ kind: "createFromGts", bpId: "1000612", tagIds: [], sanctionsLists: ["EU-Sanktionsliste"] }, maker);
    let known = (await readRegister()).partners.find((partner) => partner.bpId === "1000612")!;
    await changeRegister({ kind: "decide", id: known.id, version: known.version!, decision: "sanctionedNoBlock", comment: "Auflagen" }, reviewer);
    await changeRegister({ kind: "importList", listId: list.id }, maker);
    const partners = (await readRegister()).partners.filter((partner) => bpIds.includes(partner.bpId));
    assert.equal(partners.length, list.entries.length);
    known = partners.find((partner) => partner.bpId === "1000612")!;
    assert.deepEqual(known.sanctionsLists, ["EU-Sanktionsliste", list.name]);
    // GTS: ETS3, Liste: ETS4 → Umstufung, „Sanktioniert ohne Sperre“ geht erneut zur Freigabe.
    assert.equal(known.ets, "ETS4");
    assert.equal(known.decision, "pending");
    assert.ok((await readRegister()).sanctionLists.some((entry) => entry.code === list.name), "demo list gets a master data entry");
    assert.equal(known.classifications?.at(-1)?.source, `Listenimport: ${list.name}, Stand ${list.version}`);
    const fresh = partners.filter((partner) => partner.bpId !== "1000612");
    assert.ok(fresh.every((partner) => partner.decision === "pending" && partner.enteredByUserId === maker.id));
    await assert.rejects(changeRegister({ kind: "importList", listId: list.id }, maker), /Keine Änderung/);
    await assert.rejects(changeRegister({ kind: "importList", listId: "unknown" }, maker), /nicht verfügbar/);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId: { in: bpIds } } });
    await db.registerSanctionList.deleteMany({ where: { code: { in: [...created, ...(demoListExisted ? [] : [list.name])] } } });
    await db.$disconnect();
  }
});

test("uploaded list import validates rows on the server and creates new hits", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const bpId = `upload-${Date.now()}`;
  try {
    await assert.rejects(changeRegister({ kind: "importUploadedList", name: " ", fileName: "x.csv", entries: [{ name: "A", country: "Iran", ets: "ETS4", bpId }] }, maker), /Stammdaten/);
    await assert.rejects(changeRegister({ kind: "importUploadedList", name: "Test-Upload", fileName: "x.csv", entries: [{ name: "A", country: "Iran", ets: "ETS9", bpId }] }, maker), /Zeile 2: Unbekannte ETS-Kategorie/);
    await assert.rejects(changeRegister({ kind: "importUploadedList", name: "Test-Upload", fileName: "x.csv", entries: [{ name: "A", country: "Iran", ets: "ETS4", bpId }] }, maker), /fehlt in den Stammdaten/);
    await ensureLists(["Test-Upload"]);
    await changeRegister({ kind: "importUploadedList", name: "Test-Upload", fileName: "x.csv", entries: [{ name: "Upload Test GmbH", country: "Iran", ets: "ets 5", bpId, reference: "R-1" }] }, maker);
    const created = (await readRegister()).partners.find((p) => p.bpId === bpId)!;
    assert.equal(created.decision, "pending");
    assert.equal(created.ets, "ETS5");
    assert.equal(created.erpId, "");
    assert.deepEqual(created.sanctionsLists, ["Test-Upload"]);
    assert.equal(created.classifications?.[0].source, "Listenimport: Test-Upload, Datei x.csv");
    assert.equal(created.audit[0].text, "Aus Listenimport angelegt: Test-Upload, Datei x.csv; zur Vier-Augen-Prüfung.");
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId } });
    await db.registerSanctionList.deleteMany({ where: { code: "Test-Upload" } });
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
    await ensureLists(["Second list"]);
    let p = await load();
    await changeRegister({ kind: "reclassify", id: p.id, version: p.version!, list: "Second list", ets: "ETS4", comment: "" }, maker);
    p = await load();
    assert.deepEqual(p.sanctionsLists, ["Test list", "Second list"]);
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Second list", comment: " " }, maker), /Textangabe/);
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Unknown", comment: "x" }, maker), /nicht auf dieser Liste/);
    await changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Second list", comment: "Delisting" }, maker);
    p = await load();
    assert.deepEqual(p.sanctionsLists, ["Test list"]);
    assert.equal(p.ets, "ETS4", "delisting keeps the customer's category");
    const last = p.classifications!.at(-1)!;
    assert.deepEqual([last.list, last.ets, last.removed, last.source, last.comment], ["Second list", "ETS4", true, "Manuell", "Delisting"]);
    assert.ok(p.audit.some((entry) => entry.text === "Von Sanktionsliste entfernt: Second list (Delisting)"));
    await assert.rejects(changeRegister({ kind: "removeListing", id: p.id, version: p.version!, list: "Test list", comment: "x" }, maker), /mindestens einer Liste/);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId } });
    await db.registerSanctionList.deleteMany({ where: { code: "Second list" } });
    await db.$disconnect();
  }
});

/** Listen für den Test anlegen, falls sie fehlen. Gibt die neu angelegten Kürzel zurück (zum Aufräumen). */
async function ensureLists(codes: string[]) {
  const created: string[] = [];
  for (const code of codes) {
    if (await db.registerSanctionList.findUnique({ where: { code } })) continue;
    await db.registerSanctionList.create({ data: { code, name: code, regulator: "Test" } });
    created.push(code);
  }
  return created;
}

test("sanction list master data and evidence files for the cloud step", { skip: process.env.RUN_REGISTER_INTEGRATION !== "1" }, async () => {
  const bpId = `test-${randomUUID()}`;
  const code = `IT-${randomUUID().slice(0, 8)}`;
  const maker = { id: "integration-maker", name: "Integration Maker" };
  const reviewer = { id: "integration-reviewer", name: "Integration Reviewer" };
  const load = async () => (await readRegister()).partners.find((p) => p.bpId === bpId)!;
  const file = (fileName: string, data = new Uint8Array([37, 80, 68, 70])) => ({ step: "cloud", fileName, mimeType: "application/pdf", data });
  try {
    // Beispiel-Listen aus der Abstimmung mit SAP kommen aus der Migration.
    assert.equal((await readRegister()).sanctionLists.find((list) => list.code === "CMIC")?.regulator, "US");
    await assert.rejects(changeRegister({ kind: "saveSanctionList", code: " ", name: "x", regulator: "US", description: "" }, maker), /Kürzel/);
    await changeRegister({ kind: "saveSanctionList", code, name: "Integration List", regulator: "US", description: "" }, maker);
    await assert.rejects(changeRegister({ kind: "saveSanctionList", code, name: "Doppelt", regulator: "US", description: "" }, maker), /gibt es schon/);
    let list = (await readRegister()).sanctionLists.find((entry) => entry.code === code)!;
    // Kürzel änderbar, solange kein Kunde die Liste hat.
    await changeRegister({ kind: "saveSanctionList", id: list.id, code: `${code}-X`, name: "Integration List", regulator: "EU", description: "Test" }, maker);
    list = (await readRegister()).sanctionLists.find((entry) => entry.id === list.id)!;
    assert.deepEqual([list.code, list.regulator, list.description], [`${code}-X`, "EU", "Test"]);
    await changeRegister({ kind: "create", partner: {
      id: "ignored", bpId, erpId: "test-erp", name: "Attachment fixture", country: "Test", ets: "ETS4",
      gtsBlockedAt: "2026-11-17T12:34:56.000Z", enteredBy: "Untrusted client", sanctionsList: list.code, decision: "approved",
      cloudCustomer: true, tenants: [{ lob: "SuccessFactors", product: "Employee Central", tenantId: "T-1", ticket: "" }],
      specialCategory: null, comment: "Temporary integration fixture", completed: {}, audit: [],
    } }, maker);
    await assert.rejects(changeRegister({ kind: "saveSanctionList", id: list.id, code: "Anders", name: "x", regulator: "EU", description: "" }, maker), /Kürzel lässt sich nicht ändern/);
    await changeRegister({ kind: "saveSanctionList", id: list.id, code: list.code, name: "Umbenannt", regulator: "EU", description: "" }, maker);
    await assert.rejects(changeRegister({ kind: "deleteSanctionList", id: list.id }, maker), /zugeordnet/);

    let p = await load();
    await assert.rejects(addAttachment({ partnerId: p.id, ...file("ticket.pdf") }, maker), /erst möglich/);
    await changeRegister({ kind: "decide", id: p.id, version: p.version!, decision: "approved", comment: "" }, reviewer);
    p = await load();
    for (const step of ["irdp", "bcp", "rcsc"] as const) { await changeRegister({ kind: "complete", id: p.id, version: p.version!, step }, reviewer); p = await load(); }
    assert.equal(stepStatuses(p).cloud, "running");
    await assert.rejects(addAttachment({ partnerId: p.id, ...file("ticket.pdf"), step: "suser" }, maker), /kein Nachweis/);
    await assert.rejects(addAttachment({ partnerId: p.id, ...file("tool.exe") }, maker), /Dateityp/);
    await assert.rejects(addAttachment({ partnerId: p.id, ...file("big.pdf", new Uint8Array(MAX_ATTACHMENT_BYTES + 1)) }, maker), /zu groß/);
    await assert.rejects(addAttachment({ partnerId: p.id, ...file("empty.pdf", new Uint8Array()) }, maker), /leer/);
    await addAttachment({ partnerId: p.id, ...file("Ticket LoB SF.pdf") }, maker);
    await addAttachment({ partnerId: p.id, ...file("falsch.png") }, maker);
    p = await load();
    assert.deepEqual(p.attachments?.map((a) => [a.fileName, a.step, a.size, a.uploadedBy]), [["Ticket LoB SF.pdf", "cloud", 4, maker.name], ["falsch.png", "cloud", 4, maker.name]]);
    assert.equal(p.audit.at(-1)?.text, "Nachweis hochgeladen (Cloud-Sperre je LoB): falsch.png");
    assert.deepEqual([...(await readAttachment(p.attachments![0].id))!.data], [37, 80, 68, 70]);
    await changeRegister({ kind: "removeAttachment", attachmentId: p.attachments![1].id }, maker);
    p = await load();
    assert.equal(p.attachments?.length, 1);
    await changeRegister({ kind: "complete", id: p.id, version: p.version!, step: "cloud" }, maker);
    await assert.rejects(changeRegister({ kind: "removeAttachment", attachmentId: p.attachments![0].id }, maker), /schon bestätigt/);
    assert.equal(await readAttachment("unknown"), null);
  } finally {
    await db.registerPartner.deleteMany({ where: { bpId } });
    await db.registerSanctionList.deleteMany({ where: { code: { in: [code, `${code}-X`] } } });
    await db.$disconnect();
  }
});
