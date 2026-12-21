import { findGtsPartner } from "./gts";
import { db } from "../db";
import { Prisma } from "../generated/prisma/client";
import { classify, completeStep, currentListings, removeListing, decide, migrate, notificationPending, stepStatuses, AUTO_RESULT, ETS_ORDER, PERSISTED_STEPS, STEP_DEFS, type ReviewDecision } from "./workflow";
import { classifyFromList, findExternalList, listSource, normalizeSanctionList, planListImport, UPLOADED_LIST_ID, type ExternalList } from "./lists";
import { parseListRows, TEMPLATE_COLUMNS, uploadedList, validListName, MAX_UPLOAD_ROWS } from "./list-upload";
import type { BlockedPartner, CountryContact, EtsCategory, SanctionList, StepKey, Tenant } from "./types";

export class RegisterError extends Error {}

const attachmentFields = { id: true, step: true, fileName: true, size: true, uploadedBy: true, uploadedAt: true } as const;
const include = {
  tags: true, tenants: true, steps: true, audit: { orderBy: { at: "asc" as const } },
  classifications: { orderBy: [{ at: "asc" as const }, { id: "asc" as const }] },
  attachments: { select: attachmentFields, orderBy: { uploadedAt: "asc" as const } },
};
type PartnerRow = Prisma.RegisterPartnerGetPayload<{ include: typeof include }>;
function partnerView(p: PartnerRow): BlockedPartner {
  return {
    id: p.id, bpId: p.bpId, erpId: p.erpId, name: p.name, country: p.country, region: p.region,
    ets: p.ets, sanctionsList: p.sanctionsList, sanctionsLists: p.sanctionsLists.length ? p.sanctionsLists : [p.sanctionsList].filter(Boolean), tags: p.tags, listReference: p.listReference ?? undefined,
    gtsBlockedAt: p.gtsBlockedAt.toISOString(), gtsDateOnly: p.gtsDateOnly, blockingStartsOn: p.blockingStartsOn?.toISOString().slice(0, 10),
    enteredBy: p.enteredBy, enteredByUserId: p.enteredByUserId ?? undefined,
    decidedBy: p.decidedBy ?? undefined, decidedAt: p.decidedAt?.toISOString(), decision: p.decision,
    decisionComment: p.decisionComment ?? undefined, cloudCustomer: p.cloudCustomer,
    tenants: p.tenants.map(({ lob, product, tenantId, ticket }) => ({ lob, product, tenantId, ticket })),
    specialCategory: p.specialCategory, specialComment: p.specialComment ?? undefined, comment: p.comment,
    completed: Object.fromEntries(p.steps.flatMap(({ key, at, by, result }) => {
      if (key === "tickets" || key === "remote" || key === "serviceNow" || key === "scg") return [];
      if ((key === "irdp" || key === "bcp") && (result === AUTO_RESULT || result.startsWith("SIMULIERT: "))) return [];
      // I7P lief bis 18.12.2026 automatisch; diese Rückmeldungen bleiben gültig, neue Fälle bestätigt die SCG von Hand.
      if (key === "notify" && result.startsWith("SIMULIERT: ")) return [];
      return [[key, { at: at.toISOString(), by, result }]];
    })),
    audit: p.audit.map(({ at, by, text }) => ({ at: at.toISOString(), by, text })),
    classifications: p.classifications.map((c) => ({
      at: c.at.toISOString(), by: c.by, list: c.list, ets: c.ets, previousEts: c.previousEts ?? undefined,
      ...decodeSource(c.source), reference: c.reference ?? undefined, comment: c.comment ?? undefined,
    })),
    attachments: p.attachments.map((a) => ({ id: a.id, step: a.step as StepKey, fileName: a.fileName, size: a.size, uploadedBy: a.uploadedBy, uploadedAt: a.uploadedAt.toISOString() })),
    spl: p.spl, ruItConsultancyBan: p.ruItConsultancyBan, ukraineCrisis: p.ukraineCrisis, version: p.version,
  };
}

export async function readRegister() {
  const [partners, contacts, tags, lists] = await Promise.all([
    db.registerPartner.findMany({ include, orderBy: [{ gtsBlockedAt: "desc" }, { bpId: "asc" }] }),
    db.registerContact.findMany({ orderBy: { region: "asc" } }),
    db.registerTag.findMany({ orderBy: { name: "asc" } }),
    db.registerSanctionList.findMany({ orderBy: { code: "asc" } }),
  ]);
  const sanctionLists: SanctionList[] = lists.map(({ id, code, name, regulator, description }) => ({ id, code, name, regulator, description }));
  return { tags, sanctionLists, partners: partners.map(partnerView), contacts: contacts.map((c) => ({ ...c, lastChecked: c.lastChecked?.toISOString() ?? null })) };
}
export type RegisterData = Awaited<ReturnType<typeof readRegister>>;
export type RegisterCommand =
  | { kind: "create"; partner: BlockedPartner }
  | { kind: "createFromGts"; bpId: string; tagIds: string[]; sanctionsLists: string[]; blockingStartsOn?: string }
  | { kind: "createTag"; name: string }
  | { kind: "setTags"; id: string; version: number; tagIds: string[] }
  | { kind: "decide"; id: string; version: number; decision: ReviewDecision; comment: string }
  | { kind: "migrate"; id: string; version: number; comment: string }
  | { kind: "reclassify"; id: string; version: number; list: string; ets: EtsCategory; comment: string }
  | { kind: "removeListing"; id: string; version: number; list: string; comment: string }
  | { kind: "importList"; listId: string }
  | { kind: "importUploadedList"; name: string; fileName: string; entries: UploadedEntryInput[] }
  | { kind: "saveSanctionList"; id?: string; code: string; name: string; regulator: string; description: string }
  | { kind: "deleteSanctionList"; id: string }
  | { kind: "removeAttachment"; attachmentId: string }
  | { kind: "complete"; id: string; version: number; step: StepKey; result?: string }
  | { kind: "addTenant"; id: string; version: number; tenant: Tenant }
  | { kind: "removeTenant"; id: string; version: number; tenantId: string }
  | { kind: "confirmNotifications"; customers: { id: string; version: number }[] }
  | { kind: "contact"; contact: CountryContact };

const ETS_VALUES = ETS_ORDER;

/** Delisting ohne Schemaänderung: In der Datenbank trägt die Quelle das Präfix „Entfernt: “. */
const REMOVED_PREFIX = "Entfernt: ";
function decodeSource(source: string): { source: string; removed?: true } {
  return source.startsWith(REMOVED_PREFIX) ? { source: source.slice(REMOVED_PREFIX.length), removed: true } : { source };
}
function encodeSource(c: { source: string; removed?: boolean }) {
  return c.removed ? `${REMOVED_PREFIX}${c.source}` : c.source;
}

function text(value: unknown, max = 500, required = true): string {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw new RegisterError("Ungültige oder fehlende Textangabe.");
  return value.trim();
}
function validateTagIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100) throw new RegisterError("Ungültige Tag-Auswahl.");
  const ids = value.map((id) => text(id, 100));
  if (new Set(ids).size !== ids.length) throw new RegisterError("Ungültige Tag-Auswahl.");
  return ids;
}

function parseBlockingStart(value: unknown): Date | undefined {
  if (value === undefined || value === "") return undefined;
  const message = "Gib ein gültiges Datum für den Beginn der Sperrschritte ein.";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) throw new RegisterError(message);
  const day = new Date(value);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) throw new RegisterError(message);
  return day;
}

/** Neue Zuordnungen nur zu Listen aus den Stammdaten (Administration → Sanktionslisten). */
async function requireKnownLists(tx: Prisma.TransactionClient | typeof db, codes: string[]) {
  const found = await tx.registerSanctionList.findMany({ where: { code: { in: codes } }, select: { code: true } });
  const missing = codes.find((code) => !found.some((list) => list.code === code));
  if (missing) throw new RegisterError(`Die Sanktionsliste „${missing}“ fehlt in den Stammdaten. Lege sie unter Administration → Sanktionslisten an.`);
}

/** Wird die Liste (Kürzel) bei einem Kunden verwendet, auch im Verlauf? */
async function listInUse(tx: Prisma.TransactionClient, code: string) {
  const [partners, history] = await Promise.all([
    tx.registerPartner.count({ where: { OR: [{ sanctionsLists: { has: code } }, { sanctionsList: code }] } }),
    tx.registerClassification.count({ where: { list: code } }),
  ]);
  return partners + history > 0;
}

async function saveSanctionList(command: Extract<RegisterCommand, { kind: "saveSanctionList" }>) {
  const normalized = normalizeSanctionList(command);
  if ("error" in normalized) throw new RegisterError(normalized.error);
  const { value } = normalized;
  try {
    await db.$transaction(async (tx) => {
      if (!command.id) { await tx.registerSanctionList.create({ data: value }); return; }
      const current = await tx.registerSanctionList.findUnique({ where: { id: text(command.id, 100) } });
      if (!current) throw new RegisterError("Diese Sanktionsliste gibt es nicht mehr. Bitte neu laden.");
      if (current.code !== value.code && await listInUse(tx, current.code)) {
        throw new RegisterError("Das Kürzel lässt sich nicht ändern, weil Kunden diese Liste haben. Bezeichnung, Regulator und Beschreibung sind änderbar.");
      }
      await tx.registerSanctionList.update({ where: { id: current.id }, data: value });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new RegisterError("Eine Liste mit diesem Kürzel gibt es schon.");
    throw error;
  }
}

async function deleteSanctionList(id: string) {
  await db.$transaction(async (tx) => {
    const current = await tx.registerSanctionList.findUnique({ where: { id } });
    if (!current) throw new RegisterError("Diese Sanktionsliste gibt es nicht mehr. Bitte neu laden.");
    if (await listInUse(tx, current.code)) throw new RegisterError("Die Liste ist bei Kunden zugeordnet und kann nicht gelöscht werden.");
    await tx.registerSanctionList.delete({ where: { id } });
  });
}

export async function lookupGtsPartner(value: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 100) {
    throw new RegisterError("Gib eine Business Partner ID ein.");
  }
  const partner = findGtsPartner(value.trim());
  if (!partner) throw new RegisterError("Für diese Business Partner ID sind keine Demo-Daten verfügbar.");
  if (await db.registerPartner.findUnique({ where: { bpId: partner.bpId }, select: { id: true } })) {
    throw new RegisterError("Diese Business Partner ID ist bereits im Register.");
  }
  return partner;
}

export async function changeRegister(command: RegisterCommand, actor: { id: string; name: string }) {
  if (!command || typeof command !== "object") throw new RegisterError("Ungültige Registeraktion.");
  if (command.kind === "createTag") {
    const name = text(command.name, 100);
    try { await db.registerTag.create({ data: { name } }); }
    catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new RegisterError("Dieses Tag existiert bereits.");
      throw error;
    }
    return;
  }
  if (command.kind === "setTags") {
    const id = text(command.id);
    const tagIds = validateTagIds(command.tagIds);
    await db.$transaction(async (tx) => {
      if (await tx.registerTag.count({ where: { id: { in: tagIds } } }) !== tagIds.length) throw new RegisterError("Ein ausgewähltes Tag existiert nicht mehr.");
      const changed = await tx.registerPartner.updateMany({ where: { id, version: command.version }, data: { version: { increment: 1 } } });
      if (changed.count !== 1) throw new RegisterError("Datensatz wurde inzwischen geändert. Bitte neu laden.");
      await tx.registerPartner.update({ where: { id }, data: { tags: { set: tagIds.map((id) => ({ id })) }, audit: { create: { by: actor.name, text: "Tags aktualisiert" } } } });
    });
    return;
  }
  if (command.kind === "saveSanctionList") { await saveSanctionList(command); return; }
  if (command.kind === "deleteSanctionList") { await deleteSanctionList(text(command.id, 100)); return; }
  if (command.kind === "removeAttachment") { await removeAttachment(text(command.attachmentId, 100), actor); return; }
  if (command.kind === "contact") {
    const c = command.contact;
    if (!c || !Array.isArray(c.countries) || c.countries.length > 250) throw new RegisterError("Ungültige Länderliste.");
    await db.registerContact.update({ where: { id: text(c.id) }, data: {
      generalDirector: text(c.generalDirector, 200, false), legalHead: text(c.legalHead, 200, false),
      commercialDirector: text(c.commercialDirector, 200, false), countries: c.countries.map((v) => text(v, 100)), lastChecked: new Date(),
    } });
    return;
  }
  if (command.kind === "create" || command.kind === "createFromGts") {
    const p = command.kind === "createFromGts" ? await lookupGtsPartner(command.bpId) : command.partner;
    if (!p || !["ETS1", "ETR1", "ETS2", "ETS3", "ETS4", "ETS5", "ETS6"].includes(p.ets) ||
        ![null, "SR", "Sonstige"].includes(p.specialCategory) || typeof p.cloudCustomer !== "boolean" ||
        !Array.isArray(p.tenants) || p.tenants.length > 100) throw new RegisterError("Ungültiger Geschäftspartner.");
    const tagIds = command.kind === "createFromGts" ? validateTagIds(command.tagIds) : [];
    if (await db.registerTag.count({ where: { id: { in: tagIds } } }) !== tagIds.length) throw new RegisterError("Ein ausgewähltes Tag existiert nicht mehr.");
    const sourceLists = p.sanctionsLists?.length ? p.sanctionsLists : [p.sanctionsList];
    const requestedLists = command.kind === "createFromGts" ? command.sanctionsLists : sourceLists;
    if (!Array.isArray(requestedLists) || !requestedLists.length || requestedLists.length > 100) {
      throw new RegisterError("Gib mindestens eine Sanktionsliste an.");
    }
    const sanctionsLists = [...new Set(requestedLists.map((value) => text(value, 300)))];
    if (command.kind === "createFromGts") await requireKnownLists(db, sanctionsLists);
    const listReference = command.kind === "create" || sanctionsLists[0] === p.sanctionsList ? p.listReference : undefined;
    const blockedAt = new Date(p.gtsBlockedAt);
    if (!Number.isFinite(blockedAt.getTime())) throw new RegisterError("Ungültiges Sperrdatum.");
    const blockingStartsOn = parseBlockingStart(command.kind === "createFromGts" ? command.blockingStartsOn : command.partner.blockingStartsOn);
    const bpId = text(p.bpId, 100);
    try {
      await db.registerPartner.create({ data: {
        bpId, erpId: text(p.erpId, 100), name: text(p.name, 300), country: text(p.country, 100), ets: p.ets,
        sanctionsList: sanctionsLists[0], sanctionsLists, listReference: text(listReference ?? "", 1000, false),
        tags: { connect: tagIds.map((id) => ({ id })) },
        region: text(p.region ?? "", 100, false), gtsBlockedAt: blockedAt, gtsDateOnly: p.gtsDateOnly, blockingStartsOn,
        spl: p.spl, ruItConsultancyBan: p.ruItConsultancyBan, ukraineCrisis: p.ukraineCrisis,
        comment: text(p.comment, 10_000, false), specialCategory: p.specialCategory,
        specialComment: text(p.specialComment ?? "", 2000, false), cloudCustomer: p.cloudCustomer,
        enteredBy: actor.name, enteredByUserId: actor.id,
        tenants: { create: p.tenants.map((t) => ({ lob: text(t.lob, 200), product: text(t.product, 200), tenantId: text(t.tenantId, 200), ticket: text(t.ticket, 500, false) })) },
        audit: { create: { by: actor.name, text: "Datensatz angelegt (simulierter GTS-Eingang); zur Vier-Augen-Prüfung." } },
        classifications: { create: sanctionsLists.map((list, index) => ({
          at: blockedAt, by: actor.name, list, ets: p.ets, source: "GTS (simuliert)",
          reference: index === 0 ? text(listReference ?? "", 1000, false) || null : null,
        })) },
      } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new RegisterError("Diese Business Partner ID ist bereits im Register.");
      }
      throw error;
    }
    return;
  }
  if (command.kind === "addTenant" || command.kind === "removeTenant") {
    await changeTenants(command, actor);
    return;
  }
  if (command.kind === "confirmNotifications") {
    if (!Array.isArray(command.customers) || !command.customers.length) throw new RegisterError("Wähle mindestens einen Kunden aus.");
    const customers = command.customers.map((customer) => ({ id: text(customer?.id), version: customer?.version }));
    if (new Set(customers.map(({ id }) => id)).size !== customers.length) throw new RegisterError("Ungültige Registeraktion.");
    // Lock customers in the same order for overlapping batches.
    customers.sort((a, b) => a.id.localeCompare(b.id));
    await db.$transaction(async (tx) => {
      for (const customer of customers) await changePartner(tx, { kind: "complete", ...customer, step: "notify" }, actor);
    }, { timeout: 30_000 });
    return;
  }
  if (command.kind === "importList") {
    const list = findExternalList(text(command.listId, 100));
    if (!list) throw new RegisterError("Diese Sanktionsliste ist nicht verfügbar.");
    await importExternalList(list, actor);
    return;
  }
  if (command.kind === "importUploadedList") {
    await importExternalList(uploadedListFromCommand(command), actor);
    return;
  }
  if (!["decide", "complete", "migrate", "reclassify", "removeListing"].includes(command.kind)) throw new RegisterError("Unbekannte Registeraktion.");
  if (command.kind === "complete" && command.step === "notify") throw new RegisterError("Bestätige den Versand unter „Benachrichtigungen“.");
  await db.$transaction((tx) => changePartner(tx, command, actor));
}

/** Cloud-Tenants je Kunde pflegen, solange die Cloud-Sperre nicht bestätigt ist. */
async function changeTenants(command: Extract<RegisterCommand, { kind: "addTenant" | "removeTenant" }>, actor: { id: string; name: string }) {
  const id = text(command.id);
  if (!Number.isSafeInteger(command.version) || command.version < 0) throw new RegisterError("Ungültige Datensatzversion.");
  const tenant = command.kind === "addTenant" ? {
    lob: text(command.tenant?.lob, 200), product: text(command.tenant?.product, 200),
    tenantId: text(command.tenant?.tenantId, 200), ticket: text(command.tenant?.ticket ?? "", 500, false),
  } : null;
  const tenantId = tenant ? tenant.tenantId : text(command.kind === "removeTenant" ? command.tenantId : "", 200);
  try {
    await db.$transaction(async (tx) => {
      const row = await tx.registerPartner.findUniqueOrThrow({ where: { id }, include });
      const p = partnerView(row);
      if (!p.cloudCustomer) throw new RegisterError("Tenants gibt es nur bei Cloud-Kunden.");
      if (p.completed.cloud) throw new RegisterError("Die Cloud-Sperre ist schon bestätigt. Tenants lassen sich nicht mehr ändern.");
      if (!tenant && !p.tenants.some((t) => t.tenantId === tenantId)) throw new RegisterError("Diesen Tenant gibt es bei diesem Kunden nicht.");
      const changed = await tx.registerPartner.updateMany({ where: { id, version: command.version }, data: { version: { increment: 1 } } });
      if (changed.count !== 1) throw new RegisterError("Datensatz wurde inzwischen geändert. Bitte neu laden.");
      if (tenant) await tx.registerTenant.create({ data: { partnerId: id, ...tenant } });
      else await tx.registerTenant.delete({ where: { partnerId_tenantId: { partnerId: id, tenantId } } });
      const entry = tenant ? `Cloud-Tenant ergänzt: ${tenant.tenantId} (${tenant.product}, ${tenant.lob})` : `Cloud-Tenant entfernt: ${tenantId}`;
      await tx.registerAudit.create({ data: { partnerId: id, by: actor.name, text: entry } });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new RegisterError("Diese Tenant-ID ist bei diesem Kunden schon erfasst.");
    throw error;
  }
}

type PartnerCommand = Extract<RegisterCommand, { kind: "decide" | "complete" | "migrate" | "reclassify" | "removeListing" }>;

async function changePartner(tx: Prisma.TransactionClient, command: PartnerCommand, actor: { id: string; name: string }) {
  const id = text(command.id);
  if (!Number.isSafeInteger(command.version) || command.version < 0) throw new RegisterError("Ungültige Datensatzversion.");
  const row = await tx.registerPartner.findUniqueOrThrow({ where: { id }, include });
  if (row.version !== command.version) throw new RegisterError("Datensatz wurde inzwischen geändert. Bitte neu laden.");
  const p = partnerView(row);
  let next: BlockedPartner;
  if (command.kind === "decide") {
    if (!["approved", "sanctionedNoBlock", "declined"].includes(command.decision)) throw new RegisterError("Ungültige Entscheidung.");
    const comment = text(command.comment, 2000, command.decision !== "approved");
    if (row.enteredByUserId === actor.id) throw new RegisterError("Vier-Augen-Prinzip: Eine andere Person muss entscheiden.");
    if (p.decision !== "pending") throw new RegisterError("Dieser Datensatz wurde bereits entschieden.");
    next = decide(p, command.decision, actor.name, comment);
  } else if (command.kind === "migrate") {
    // Bestandsfall: bewusst ohne Vier-Augen-Prüfung (mit SAP abgestimmt), nur aus „Zur Freigabe“.
    if (p.decision !== "pending") throw new RegisterError("Nur Datensätze „Zur Freigabe“ können als Bestandsfall übernommen werden.");
    next = migrate(p, actor.name, text(command.comment ?? "", 2000, false));
  } else if (command.kind === "reclassify") {
    if (!ETS_VALUES.includes(command.ets)) throw new RegisterError("Ungültige ETS-Kategorie.");
    const list = text(command.list, 300, false);
    if (!list) throw new RegisterError("Gib eine Sanktionsliste an.");
    // Bestehende Zuordnungen bleiben nutzbar, neue Listen nur aus den Stammdaten.
    const known = currentListings(p).some((listing) => listing.list === list);
    if (!known) await requireKnownLists(tx, [list]);
    next = classify(p, { list, ets: command.ets, by: actor.name, comment: text(command.comment ?? "", 2000, false), source: "Manuell" });
    if (next === p) throw new RegisterError("Keine Änderung: Der Kunde steht schon auf dieser Liste und hat bereits diese ETS-Kategorie.");
  } else if (command.kind === "removeListing") {
    const list = text(command.list, 300);
    const comment = text(command.comment, 2000);
    const listings = currentListings(p);
    if (!listings.some((listing) => listing.list === list)) throw new RegisterError("Der Kunde steht nicht auf dieser Liste.");
    if (listings.length < 2) throw new RegisterError("Der Kunde muss auf mindestens einer Liste bleiben. Die Aufhebung einer Sperre ist im Prototyp nicht abgebildet.");
    next = removeListing(p, { list, by: actor.name, comment, source: "Manuell" });
  } else {
    if (!PERSISTED_STEPS.some((step) => step === command.step)) throw new RegisterError("Ungültiger Sperrschritt.");
    const now = new Date();
    if (command.step === "notify" ? !notificationPending(p, now) : stepStatuses(p, now)[command.step] !== "running") throw new RegisterError("Dieser Schritt ist noch nicht freigegeben oder bereits erledigt.");
    if (command.step === "cloud" && !p.tenants.length) throw new RegisterError("Cloud-Tenants fehlen. Cloud-Sperre kann nicht als erledigt bestätigt werden.");
    const result = text(command.result ?? STEP_DEFS[command.step].doneText, 2000);
    next = completeStep(p, command.step, actor.name, result, now);
  }
  const changed = await tx.registerPartner.updateMany({ where: { id, version: command.version }, data: {
    version: { increment: 1 }, ...decisionData(next),
    ets: next.ets, sanctionsList: next.sanctionsList, sanctionsLists: next.sanctionsLists,
  } });
  if (changed.count !== 1) throw new RegisterError("Datensatz wurde inzwischen geändert. Bitte neu laden.");
  await persistChanges(tx, row, p, next);
}

/** Entscheidungsfelder; null setzt sie zurück, wenn ein Fall nach einer Umstufung erneut zur Freigabe geht. */
function decisionData(next: BlockedPartner) {
  return {
    decision: next.decision, decidedBy: next.decidedBy ?? null,
    decidedAt: next.decidedAt ? new Date(next.decidedAt) : null, decisionComment: next.decisionComment ?? null,
  };
}

/** Neue Rückmeldungen, Audit-Einträge und Einträge im Einstufungsverlauf speichern. */
async function persistChanges(tx: Prisma.TransactionClient, row: PartnerRow, p: BlockedPartner, next: BlockedPartner) {
  const partnerId = row.id;
  for (const key of PERSISTED_STEPS) {
    const step = next.completed[key];
    if (!step || p.completed[key]) continue;
    const data = { at: new Date(step.at), by: step.by, result: step.result };
    await tx.registerStep.upsert({
      where: { partnerId_key: { partnerId, key } },
      create: { partnerId, key, ...data },
      update: data,
    });
  }
  await tx.registerAudit.createMany({ data: next.audit.slice(p.audit.length).map((entry) => ({ partnerId, at: new Date(entry.at), by: entry.by, text: entry.text })) });
  // Ohne gespeicherten Verlauf wird der abgeleitete Ausgangsstand mitgeschrieben.
  const entries = (next.classifications ?? []).slice(row.classifications.length);
  if (entries.length) await tx.registerClassification.createMany({ data: entries.map((c) => ({
    partnerId, at: new Date(c.at), by: c.by, list: c.list, ets: c.ets, previousEts: c.previousEts ?? null,
    source: encodeSource(c), reference: c.reference ?? null, comment: c.comment ?? null,
  })) });
}

/**
 * Listenimport: bekannte Kunden erhalten die Liste mit ihrer ETS-Kategorie, neue Treffer kommen „Zur Freigabe“ ins Register.
 * Der Abgleich läuft auf dem aktuellen Datenbankstand, nicht auf der Vorschau im Browser.
 */
async function importExternalList(list: ExternalList, actor: { id: string; name: string }) {
  await db.$transaction(async (tx) => {
    // Hochgeladene Listen gehören zu einer Liste aus den Stammdaten; die Demo-Liste legt ihren Eintrag selbst an.
    if (list.id === UPLOADED_LIST_ID) await requireKnownLists(tx, [list.name]);
    else await tx.registerSanctionList.upsert({ where: { code: list.name }, update: {}, create: { code: list.name, name: list.name, regulator: list.authority } });
    const rows = await tx.registerPartner.findMany({ include });
    const plan = planListImport(list, rows.map(partnerView));
    if (!plan.some((item) => item.action !== "unchanged" && item.action !== "skipped")) throw new RegisterError("Keine Änderung: Alle Einträge dieser Liste sind bereits im Register erfasst.");
    const now = new Date();
    const source = listSource(list);
    for (const item of plan) {
      const { entry } = item;
      if (item.action === "unchanged" || item.action === "skipped") continue;
      if (item.action === "new") {
        await tx.registerPartner.create({ data: {
          bpId: entry.bpId!, erpId: entry.erpId ?? "", name: entry.name, country: entry.country, region: entry.region ?? "", ets: entry.ets,
          sanctionsList: list.name, sanctionsLists: [list.name], listReference: entry.reference,
          gtsBlockedAt: now, cloudCustomer: false, specialCategory: null,
          enteredBy: actor.name, enteredByUserId: actor.id, sourceFile: source,
          audit: { create: { at: now, by: actor.name, text: `Aus Listenimport angelegt: ${source.replace(/^Listenimport: /, "")}; zur Vier-Augen-Prüfung.` } },
          classifications: { create: { at: now, by: actor.name, list: list.name, ets: entry.ets, source, reference: entry.reference } },
        } });
        continue;
      }
      const row = rows.find((candidate) => candidate.id === item.partner!.id)!;
      const p = partnerView(row);
      const next = classifyFromList(p, list, entry, actor.name, now);
      const changed = await tx.registerPartner.updateMany({ where: { id: p.id, version: row.version }, data: {
        version: { increment: 1 }, ets: next.ets, sanctionsList: next.sanctionsList, sanctionsLists: next.sanctionsLists,
        ...decisionData(next),
      } });
      if (changed.count !== 1) throw new RegisterError("Datensatz wurde inzwischen geändert. Bitte neu laden.");
      await persistChanges(tx, row, p, next);
    }
  }, { timeout: 30_000 });
}

/** Höchstgröße eines Nachweises. Vercel nimmt höchstens 4,5 MB je Anfrage an. */
export const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
/** Erlaubte Dateien: Dokumente, Bilder, E-Mails. Heruntergeladen wird immer als Datei, nie im Browser geöffnet. */
export const ATTACHMENT_EXTENSIONS = ["pdf", "png", "jpg", "jpeg", "msg", "eml", "txt", "docx", "xlsx", "csv"] as const;
/** Schritte, zu denen ein Nachweis hochgeladen werden kann. */
export const ATTACHMENT_STEPS: readonly StepKey[] = ["cloud"];

/** Nachweis zu einem Sperrschritt speichern (z. B. Ticket der LoB zur Cloud-Sperre). Möglich, sobald der Schritt läuft. */
export async function addAttachment(input: { partnerId: string; step: string; fileName: string; mimeType: string; data: Uint8Array }, actor: { id: string; name: string }) {
  const step = ATTACHMENT_STEPS.find((candidate) => candidate === input.step);
  if (!step) throw new RegisterError("Zu diesem Schritt kann kein Nachweis hochgeladen werden.");
  const fileName = text(input.fileName.replace(/[\\/\u0000-\u001f]/g, "_"), 200);
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (!ATTACHMENT_EXTENSIONS.some((allowed) => allowed === extension)) throw new RegisterError("Dieser Dateityp ist nicht erlaubt. Erlaubt sind PDF, Bilder, E-Mails, Text, Word und Excel.");
  if (!input.data.length) throw new RegisterError("Die Datei ist leer.");
  if (input.data.length > MAX_ATTACHMENT_BYTES) throw new RegisterError("Die Datei ist zu groß (höchstens 3 MB).");
  const partnerId = text(input.partnerId, 100);
  await db.$transaction(async (tx) => {
    const row = await tx.registerPartner.findUnique({ where: { id: partnerId }, include });
    if (!row) throw new RegisterError("Diesen Kunden gibt es nicht mehr. Bitte neu laden.");
    const status = stepStatuses(partnerView(row))[step];
    if (status !== "running" && status !== "done") throw new RegisterError("Ein Nachweis ist erst möglich, wenn dieser Sperrschritt läuft.");
    await tx.registerAttachment.create({ data: {
      partnerId, step, fileName, mimeType: text(input.mimeType || "application/octet-stream", 200), size: input.data.length,
      data: Buffer.from(input.data), uploadedBy: actor.name,
    } });
    await tx.registerAudit.create({ data: { partnerId, by: actor.name, text: `Nachweis hochgeladen (${STEP_DEFS[step].label}): ${fileName}` } });
  });
}

/** Nachweis entfernen, solange der Schritt nicht bestätigt ist. */
async function removeAttachment(id: string, actor: { id: string; name: string }) {
  await db.$transaction(async (tx) => {
    const attachment = await tx.registerAttachment.findUnique({ where: { id }, select: { id: true, partnerId: true, step: true, fileName: true } });
    if (!attachment) throw new RegisterError("Diesen Nachweis gibt es nicht mehr. Bitte neu laden.");
    if (await tx.registerStep.findUnique({ where: { partnerId_key: { partnerId: attachment.partnerId, key: attachment.step } } })) {
      throw new RegisterError("Der Schritt ist schon bestätigt. Der Nachweis bleibt erhalten.");
    }
    await tx.registerAttachment.delete({ where: { id } });
    const label = STEP_DEFS[attachment.step as StepKey]?.label ?? attachment.step;
    await tx.registerAudit.create({ data: { partnerId: attachment.partnerId, by: actor.name, text: `Nachweis entfernt (${label}): ${attachment.fileName}` } });
  });
}

/** Datei eines Nachweises zum Herunterladen. */
export async function readAttachment(id: string) {
  if (typeof id !== "string" || !id || id.length > 100) return null;
  return db.registerAttachment.findUnique({ where: { id }, select: { fileName: true, data: true } });
}

export type UploadedEntryInput = { name: string; country: string; ets: string; bpId?: string; erpId?: string; region?: string; reference?: string };

/** Hochgeladene Liste auf dem Server erneut mit denselben Regeln wie im Browser prüfen. */
function uploadedListFromCommand(command: Extract<RegisterCommand, { kind: "importUploadedList" }>) {
  const nameError = validListName(typeof command.name === "string" ? command.name : "");
  if (nameError) throw new RegisterError(nameError);
  if (!Array.isArray(command.entries) || !command.entries.length || command.entries.length > MAX_UPLOAD_ROWS) throw new RegisterError("Die Liste enthält keine gültigen Einträge.");
  const field = (value: unknown) => (typeof value === "string" ? value : "").slice(0, 301);
  const rows = [[...TEMPLATE_COLUMNS], ...command.entries.map((e) => [e?.name, e?.country, e?.ets, e?.bpId, e?.erpId, e?.region, e?.reference].map(field))];
  let parsed;
  try { parsed = parseListRows(rows); } catch (error) { throw new RegisterError(error instanceof Error ? error.message : "Ungültige Liste."); }
  if (parsed.errors.length) throw new RegisterError(`Zeile ${parsed.errors[0].row}: ${parsed.errors[0].message}`);
  return uploadedList(command.name, text(command.fileName ?? "", 200, false) || "Datei", parsed.entries);
}
