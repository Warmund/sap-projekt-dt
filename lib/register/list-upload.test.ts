import assert from "node:assert/strict";
import test from "node:test";
import { csvRows, parseEts, parseListRows, TEMPLATE_COLUMNS, TEMPLATE_EXAMPLES, uploadedList, validListName } from "./list-upload";
import { planListImport } from "./lists";
import { decide } from "./workflow";
import type { BlockedPartner } from "./types";

const encode = (text: string) => new TextEncoder().encode(text);

test("template columns and examples parse without errors", () => {
  const { entries, errors } = parseListRows([[...TEMPLATE_COLUMNS], ...TEMPLATE_EXAMPLES.map((row) => [...row])]);
  assert.deepEqual(errors, []);
  assert.equal(entries.length, 2);
  assert.deepEqual(entries[0], { name: "Beispiel Handels GmbH", country: "Russland", ets: "ETS4", row: 2, bpId: "1000801", erpId: "6001-RU", region: "EMEA", reference: "LISTE-0001" });
  assert.equal(entries[1].bpId, undefined);
});

test("headers are matched loosely, ETS values are normalized, bad rows are reported", () => {
  const rows = csvRows(encode("\uFEFFCustomer Name;Country;ETS Category;CRM\r\nAlpha AG;Iran;ets 5;111\r\nBeta;;ETS4;222\r\nGamma;Syrien;ETS9;333\r\nDelta;Kuba;ETS-3;111\r\n;;;\r\n"));
  const { entries, errors } = parseListRows(rows);
  assert.deepEqual(entries.map((e) => [e.name, e.ets, e.bpId]), [["Alpha AG", "ETS5", "111"]]);
  assert.deepEqual(errors, [
    { row: 3, message: "Land fehlt." },
    { row: 4, message: "Unbekannte ETS-Kategorie „ETS9“." },
    { row: 5, message: "BP-ID 111 kommt mehrfach vor." },
  ]);
  assert.equal(parseEts("ETR 1"), "ETR1");
  assert.throws(() => parseListRows([["Name", "Land"], ["x", "y"]]), /Pflichtspalten fehlen: ETS-Kategorie/);
  assert.throws(() => parseListRows([[...TEMPLATE_COLUMNS]]), /keine Einträge/);
  assert.equal(csvRows(encode("Name,Land,ETS\n\"Komma, GmbH\",Iran,ETS4\n"))[1][0], "Komma, GmbH");
});

test("list name rules", () => {
  assert.equal(validListName("  "), "Wähle die Sanktionsliste aus den Stammdaten.");
  assert.equal(validListName("Nicht angegeben (CSV)"), "Dieser Name ist für importierte Bestandsdaten reserviert.");
  assert.equal(validListName("UN-Liste"), undefined);
});

test("uploaded entries without BP ID only match known customers; duplicates are skipped", () => {
  const known = { id: "k", bpId: "900", erpId: "1", name: "Alpha AG", country: "Iran", ets: "ETS3", sanctionsList: "EU", sanctionsLists: ["EU"],
    gtsBlockedAt: "2026-01-01T00:00:00.000Z", cloudCustomer: false, tenants: [], enteredBy: "EC", decision: "pending", completed: {}, audit: [], tags: [] } as unknown as BlockedPartner;
  const noBlock = decide(known, "sanctionedNoBlock", "R", "", new Date("2026-02-01T00:00:00.000Z"));
  const { entries } = parseListRows([["Name", "Land", "ETS-Kategorie", "BP-ID"], ["alpha ag", "Iran", "ETS4", ""], ["Alpha AG", "Iran", "ETS5", ""], ["Neu Ltd", "Iran", "ETS4", ""], ["Neu Zwei", "Iran", "ETS4", "901"]]);
  const plan = planListImport(uploadedList("UN-Liste", "un.xlsx", entries), [noBlock]);
  assert.deepEqual(plan.map((item) => item.action), ["addList", "skipped", "skipped", "new"]);
  assert.equal(plan[0].reviewAgain, true);
  assert.match(plan[1].reason!, /weiter oben/);
  assert.match(plan[2].reason!, /keine BP-ID/);
});
