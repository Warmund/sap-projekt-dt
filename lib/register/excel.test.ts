import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import writeXlsxFile from "write-excel-file/universal";
import { contactsSheet, exportFileName, listMembersSheet, partnersOnList, partnersSheet, sanctionListsSheet, tenantsSheet } from "./excel";
import type { BlockedPartner, SanctionList } from "./types";

const t = (message: string) => message;
const partner: BlockedPartner = {
  id: "1", bpId: "0002", erpId: "0001", name: "Test, GmbH", country: "Austria", region: "EMEA", spl: true, ruItConsultancyBan: null, ukraineCrisis: false,
  ets: "ETS3", sanctionsList: "EU", sanctionsLists: ["EU", "OFAC"], tags: [{ id: "t", name: "Wichtig" }], gtsBlockedAt: "2024-02-29T00:00:00.000Z", gtsDateOnly: true,
  enteredBy: "x", decision: "pending", cloudCustomer: true, tenants: [{ lob: "LoB", product: "Prod", tenantId: "T1", ticket: "" }],
  specialCategory: "SR", comment: "=HYPERLINK(\"http://example.com\")", completed: {}, audit: [],
};

async function read(sheets: Parameters<typeof writeXlsxFile>[0]) {
  const files = unzipSync(new Uint8Array(await (await writeXlsxFile(sheets).toBlob()).arrayBuffer()));
  return Object.fromEntries(Object.entries(files).map(([name, bytes]) => [name, strFromU8(bytes)]));
}

test("master data keeps leading zeros and text that looks like a formula as text", async () => {
  const files = await read([partnersSheet([partner], t), tenantsSheet([partner], t)!]);
  const strings = files["xl/sharedStrings.xml"] ?? Object.values(files).join("");
  assert.match(strings, />0002</); assert.match(strings, />0001</); assert.match(strings, /Test, GmbH/); assert.match(strings, /EU, OFAC/);
  assert.doesNotMatch(files["xl/worksheets/sheet1.xml"], /<f>/, "no cell may become a formula");
  assert.match(files["xl/workbook.xml"], /name="Stammdaten"/); assert.match(files["xl/workbook.xml"], /name="Cloud-Tenants"/);
});

test("blocking date is the calendar day, 29.02.2024 = Excel serial 45351", async () => {
  const files = await read([partnersSheet([partner], t)]);
  assert.match(files["xl/worksheets/sheet1.xml"], /<v>45351<\/v>/);
});

test("tenants sheet is omitted when nobody has tenants, empty contacts still produce a sheet", () => {
  assert.equal(tenantsSheet([{ ...partner, tenants: [] }], t), null);
  assert.equal(contactsSheet([], t).data.length, 1);
});

test("file names carry the Berlin date and no unsafe characters", () => {
  assert.equal(exportFileName("Stammdaten_0002", new Date("2026-11-20T23:30:00Z")), "Stammdaten_0002_2026-11-21.xlsx");
  assert.equal(exportFileName("a/b: c"), exportFileName("a_b_c"));
});

const lists: SanctionList[] = [
  { id: "l1", code: "EU", name: "EU-Sanktionsliste", regulator: "EU", description: "" },
  { id: "l2", code: "OFAC", name: "SDN List", regulator: "US", description: "" },
  { id: "l3", code: "CMIC", name: "Chinese Military Industrial Complex", regulator: "US", description: "" },
];
const other: BlockedPartner = { ...partner, id: "2", bpId: "0003", name: "Nur EU AG", sanctionsList: "EU", sanctionsLists: ["EU"] };

test("export by list: one row per list and customer currently on it, counts match", () => {
  assert.deepEqual(partnersOnList("EU", [partner, other]).map((p) => p.id), ["1", "2"]);
  assert.deepEqual(partnersOnList("OFAC", [partner, other]).map((p) => p.id), ["1"]);
  assert.deepEqual(partnersOnList("CMIC", [partner, other]), []);

  const members = listMembersSheet(lists, [partner, other], t);
  const pairs = members.data.slice(1).map((row) => `${row[0]?.value}:${row[4]?.value}`);
  assert.deepEqual(pairs, ["EU:0002", "EU:0003", "OFAC:0002"], "CMIC has no customers, so no rows");

  const overview = sanctionListsSheet(lists, [partner, other], t);
  assert.deepEqual(overview.data.slice(1).map((row) => row[4]?.value), [2, 1, 0]);
});

test("a customer removed from a list no longer appears in that list's export", () => {
  const removed: BlockedPartner = { ...partner, sanctionsList: "EU", sanctionsLists: ["EU"] };
  assert.deepEqual(partnersOnList("OFAC", [removed]), []);
  assert.equal(listMembersSheet(lists.slice(1, 2), [removed], t).data.length, 1, "header only");
});
