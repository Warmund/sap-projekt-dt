"use client";
import { useMemo, useRef, useState } from "react";
import { Button } from "@ui5/webcomponents-react/Button";
import { CheckBox } from "@ui5/webcomponents-react/CheckBox";
import { DynamicPage } from "@ui5/webcomponents-react/DynamicPage";
import { DynamicPageTitle } from "@ui5/webcomponents-react/DynamicPageTitle";
import { Input } from "@ui5/webcomponents-react/Input";
import { Label } from "@ui5/webcomponents-react/Label";
import { Link } from "@ui5/webcomponents-react/Link";
import { MessageStrip } from "@ui5/webcomponents-react/MessageStrip";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { Table } from "@ui5/webcomponents-react/Table";
import { TableCell } from "@ui5/webcomponents-react/TableCell";
import { TableHeaderCell } from "@ui5/webcomponents-react/TableHeaderCell";
import { TableHeaderRow } from "@ui5/webcomponents-react/TableHeaderRow";
import { TableRow } from "@ui5/webcomponents-react/TableRow";
import { Text } from "@ui5/webcomponents-react/Text";
import { Title } from "@ui5/webcomponents-react/Title";
import "@ui5/webcomponents-icons/dist/upload.js";
import "@ui5/webcomponents-icons/dist/excel-attachment.js";
import { downloadXlsx, type Cell } from "../../lib/register/excel";
import { EXTERNAL_LISTS, planListImport, type ExternalList, type ImportAction, type ImportPlanItem } from "../../lib/register/lists";
import { csvRows, parseListRows, TEMPLATE_COLUMNS, TEMPLATE_EXAMPLES, uploadedList, validListName, type ParsedUpload } from "../../lib/register/list-upload";
import { overallStatus } from "../../lib/register/workflow";
import { useLanguage } from "../language";
import { useRegister } from "./store";
import { Section, StatusBadge } from "./ui";

const UPLOAD = "__upload__";

const ACTION_TEXT: Record<ImportAction, string> = {
  new: "Neuer Treffer: kommt „Zur Freigabe“ ins Register",
  addList: "Bekannter Kunde: Liste wird ergänzt",
  changeEts: "Bekannter Kunde: ETS-Kategorie dieser Liste ändert sich",
  unchanged: "Bereits erfasst, keine Änderung",
  skipped: "Wird nicht übernommen",
};

const CHIP_TEXT: Record<ImportAction, string> = {
  new: "{0} neu", addList: "{0} Liste ergänzt", changeEts: "{0} ETS geändert", unchanged: "{0} unverändert", skipped: "{0} nicht übernommen",
};

type Upload = { fileName: string; parsed?: ParsedUpload; error?: string };

/** Abgleich einer weiteren Sanktionsliste mit dem Register, mit Vorschau vor dem Speichern. */
export function RegisterListImport() {
  const { t, date, dateTime } = useLanguage();
  const { partners, importList, importUploadedList, open } = useRegister();
  const [source, setSource] = useState(EXTERNAL_LISTS[0].id);
  const [upload, setUpload] = useState<Upload | null>(null);
  const [listName, setListName] = useState("");
  const [reading, setReading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [previewed, setPreviewed] = useState(false);
  const [startBlocking, setStartBlocking] = useState(new Set<string>());
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ list: string; counts: Record<ImportAction, number>; started: number } | null>(null);

  const isUpload = source === UPLOAD;
  const nameError = isUpload ? validListName(listName) : undefined;
  const list: ExternalList | null = isUpload
    ? (upload?.parsed?.entries.length && !nameError ? uploadedList(listName, upload.fileName, upload.parsed.entries) : null)
    : EXTERNAL_LISTS.find((candidate) => candidate.id === source) ?? EXTERNAL_LISTS[0];
  const plan = useMemo(() => list ? planListImport(list, partners) : [], [list, partners]);
  const counts = countActions(plan);
  const changes = plan.length - counts.unchanged - counts.skipped;
  const history = importHistory(partners);

  const reset = () => { setPreviewed(false); setStartBlocking(new Set()); setDone(null); };
  const toggle = (bpId: string) => setStartBlocking((current) => {
    const next = new Set(current);
    if (next.has(bpId)) next.delete(bpId); else next.add(bpId);
    return next;
  });

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    setReading(true);
    try {
      const rows = /\.csv$/i.test(file.name)
        ? csvRows(new Uint8Array(await file.arrayBuffer()))
        : await excelRows(file);
      setUpload({ fileName: file.name, parsed: parseListRows(rows) });
      if (!listName.trim()) setListName(file.name.replace(/\.(xlsx|csv)$/i, ""));
    } catch (error) {
      setUpload({ fileName: file.name, error: error instanceof Error ? error.message : "Die Datei konnte nicht gelesen werden." });
    } finally {
      setReading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const submit = async () => {
    if (saving || !changes || !list) return;
    setSaving(true);
    const chosen = plan.filter((item) => item.canStartBlocking && item.partner && startBlocking.has(item.partner.bpId)).map((item) => item.partner!.bpId);
    try {
      const ok = isUpload
        ? await importUploadedList(list.name, list.version, list.entries.map(({ name, country, ets, bpId, erpId, region, reference }) => ({ name, country, ets, bpId, erpId, region, reference })), chosen)
        : await importList(list.id, chosen);
      if (ok) {
        setDone({ list: list.name, counts, started: chosen.length });
        setStartBlocking(new Set());
      }
    } finally { setSaving(false); }
  };

  const rowErrors = upload?.parsed?.errors ?? [];

  return <DynamicPage hidePinButton className="app-page"
    titleArea={<DynamicPageTitle heading={<Title level="H1" size="H3">{t("Listenimport")}</Title>}
      subheading={<Text>{t("Weitere Sanktionslisten mit dem Register abgleichen")}</Text>} />}>
    <div className="rg-page rg-narrow">
      {done && <MessageStrip design="Positive" onClose={() => setDone(null)}>
        {t("{0} übernommen: {1} neue Fälle zur Freigabe, {2} Kunden mit ergänzter Liste, {3} geänderte Einstufungen, {4} Sperrabläufe gestartet.",
          t(done.list), done.counts.new, done.counts.addList, done.counts.changeEts, done.started)}
      </MessageStrip>}
      <Section title={t("Sanktionsliste auswählen")}
        sub={isUpload
          ? t("Eigene Liste als Excel- oder CSV-Datei. Pflichtspalten: Name, Land, ETS-Kategorie. Optional: BP-ID, ERP-ID, Region, Referenz. Ohne BP-ID wird nur ein bereits erfasster Kunde über den Namen gefunden.")
          : t("Demo: Die Liste und alle Einträge sind erfunden. In echt liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID, hier ist sie in der Liste hinterlegt.")}>
        <div className="rg-form-grid">
          <div className="rg-field">
            <Label for="rg-import-list">{t("Liste")}</Label>
            <Select id="rg-import-list" accessibleName={t("Liste")} value={source} disabled={saving}
              onChange={(event) => { setSource(event.target.value); reset(); }}>
              {EXTERNAL_LISTS.map((candidate) => <Option key={candidate.id} value={candidate.id}>{t(candidate.name)}</Option>)}
              <Option value={UPLOAD}>{t("Eigene Datei hochladen …")}</Option>
            </Select>
          </div>
          {isUpload && <div className="rg-field">
            <Label for="rg-import-name" required>{t("Name der Liste")}</Label>
            <Input id="rg-import-name" value={listName} maxlength={200} disabled={saving} accessibleName={t("Name der Liste")}
              placeholder={t("z. B. UN-Sanktionsliste Dezember")} onInput={(event) => { setListName(event.target.value); reset(); }} />
          </div>}
        </div>

        {isUpload ? <>
          <div className="rg-actions">
            <Button icon="excel-attachment" disabled={saving} onClick={downloadTemplate}>{t("Vorlage herunterladen")}</Button>
            <Button icon="upload" design={upload?.parsed ? "Default" : "Emphasized"} disabled={saving || reading} onClick={() => fileInput.current?.click()}>
              {reading ? t("Datei wird gelesen …") : t(upload ? "Andere Datei wählen" : "Datei auswählen")}
            </Button>
            <input ref={fileInput} type="file" hidden accept=".xlsx,.csv" aria-label={t("Datei auswählen")}
              onChange={(event) => void readFile(event.target.files?.[0])} />
            {upload && <Text className="rg-muted">{upload.fileName}{upload.parsed ? ` · ${t("{0} gültige Einträge", upload.parsed.entries.length)}` : ""}</Text>}
          </div>
          {upload?.error && <MessageStrip design="Negative" hideCloseButton>{t(upload.error)}</MessageStrip>}
          {rowErrors.length > 0 && <MessageStrip design="Critical" hideCloseButton>
            <Text>{rowErrors.length === 1 ? t("1 Zeile wird nicht übernommen:") : t("{0} Zeilen werden nicht übernommen:", rowErrors.length)}</Text>
            <ul className="rg-plain-list rg-error-list">
              {rowErrors.slice(0, 10).map((error) => <li key={error.row}>{t("Zeile {0}: {1}", error.row, t(error.message))}</li>)}
              {rowErrors.length > 10 && <li>{t("… und {0} weitere", rowErrors.length - 10)}</li>}
            </ul>
          </MessageStrip>}
          {upload?.parsed && nameError && <MessageStrip design="Critical" hideCloseButton>{t(nameError)}</MessageStrip>}
        </> : list && <dl className="rg-facts">
          <dt>{t("Herausgeber")}</dt><dd>{t(list.authority)}</dd>
          <dt>{t("Stand")}</dt><dd>{t(list.version)} ({date(list.publishedAt)})</dd>
          <dt>{t("Einträge")}</dt><dd>{list.entries.length}</dd>
        </dl>}

        <div className="rg-actions">
          <Button design={previewed ? "Default" : "Emphasized"} disabled={saving || !list} onClick={() => { setPreviewed(true); setDone(null); }}>
            {t(previewed ? "Abgleich aktualisieren" : "Liste abgleichen")}
          </Button>
        </div>
      </Section>

      {previewed && list && <Section title={t("Vorschau des Abgleichs")}
        sub={t("Noch nichts gespeichert. Neue Treffer brauchen danach die Vier-Augen-Freigabe durch eine andere Person aus Export Control.")}
        actions={<Button design="Emphasized" disabled={saving || !changes} onClick={submit}>
          {saving ? t("Wird übernommen …") : changes ? t("Import übernehmen ({0} Änderungen)", changes) : t("Keine Änderungen")}
        </Button>}>
        <div className="rg-actions">
          {(["new", "addList", "changeEts", "unchanged", "skipped"] as const).filter((action) => action !== "skipped" || counts.skipped > 0).map((action) =>
            <span key={action} className={`rg-chip rg-chip-${action}`}>{t(CHIP_TEXT[action], counts[action])}</span>)}
        </div>
        <Table accessibleName={t("Vorschau des Abgleichs")} overflowMode="Popin"
          headerRow={<TableHeaderRow>
            <TableHeaderCell importance={6} minWidth="10rem">{t("Eintrag auf der Liste")}</TableHeaderCell>
            <TableHeaderCell importance={2}>{t("Land")}</TableHeaderCell>
            <TableHeaderCell importance={3}>{t("ETS laut Liste")}</TableHeaderCell>
            <TableHeaderCell importance={5} minWidth="12rem">{t("Ergebnis")}</TableHeaderCell>
            <TableHeaderCell importance={4} minWidth="11rem">{t("Sperrschritte")}</TableHeaderCell>
          </TableHeaderRow>}>
          {plan.map((item, index) => <TableRow key={`${index}-${item.entry.bpId ?? item.entry.name}`} rowKey={String(index)}>
            <TableCell><div className="rg-cell-stack">
              <Text className="rg-strong">{item.entry.name}</Text>
              <Text className="rg-muted">{[
                item.entry.bpId ? `${t("BP")} ${item.entry.bpId}` : t("ohne BP-ID"),
                item.entry.reference ? `${t("Referenz")} ${item.entry.reference}` : "",
                item.entry.row ? t("Zeile {0}", item.entry.row) : "",
              ].filter(Boolean).join(" · ")}</Text>
            </div></TableCell>
            <TableCell><Text>{t(item.entry.country)}</Text></TableCell>
            <TableCell><Text>{item.previousEts ? `${item.previousEts} → ${item.entry.ets}` : item.entry.ets}</Text></TableCell>
            <TableCell><div className="rg-cell-stack">
              <Text>{t(ACTION_TEXT[item.action])}{item.reason ? `: ${t(item.reason)}` : ""}</Text>
              {item.partner && <div className="rg-actions">
                <StatusBadge status={overallStatus(item.partner)} />
                <Link accessibleRole="Button" onClick={() => open("rg-detail", item.partner!.id)}>{t("Kunde öffnen")}</Link>
              </div>}
            </div></TableCell>
            <TableCell><RestartCell item={item} checked={!!item.partner && startBlocking.has(item.partner.bpId)} disabled={saving}
              onToggle={() => item.partner && toggle(item.partner.bpId)} /></TableCell>
          </TableRow>)}
        </Table>
      </Section>}

      <Section title={t("Bisherige Listenimporte")}>
        {history.length ? <ul className="rg-plain-list">
          {history.map((entry) => <li key={entry.source}>
            <Text className="rg-strong">{t(entry.source)}</Text>
            <Text className="rg-muted">{t("{0} Kunden betroffen, zuletzt {1} von {2}", entry.partners, dateTime(entry.at), entry.by)}</Text>
          </li>)}
        </ul> : <Text className="rg-muted">{t("Noch keine Liste importiert.")}</Text>}
      </Section>
    </div>
  </DynamicPage>;

  async function downloadTemplate() {
    const header: Cell[] = TEMPLATE_COLUMNS.map((title) => ({ value: t(title), type: String, fontWeight: "bold" as const }));
    const rows: Cell[][] = TEMPLATE_EXAMPLES.map((row) => row.map((value) => value ? { value, type: String } : null));
    await downloadXlsx([{ sheet: t("Sanktionsliste"), data: [header, ...rows], columns: [{ width: 34 }, { width: 16 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 12 }, { width: 18 }], stickyRowsCount: 1 }],
      "Vorlage_Sanktionsliste.xlsx");
  }
}

/** Excel-Datei lesen: erstes Blatt, alle Zellen als Text. Die Bibliothek wird erst beim Hochladen geladen. */
async function excelRows(file: File) {
  if (!/\.xlsx$/i.test(file.name)) throw new Error("Bitte eine .xlsx- oder .csv-Datei auswählen.");
  const { readSheet } = await import("read-excel-file/browser");
  const data = await readSheet(file);
  return data.map((row) => row.map((value) => value === null || value === undefined ? ""
    : value instanceof Date ? value.toISOString().slice(0, 10)
    : String(value)));
}

function RestartCell({ item, checked, disabled, onToggle }: { item: ImportPlanItem; checked: boolean; disabled: boolean; onToggle: () => void }) {
  const { t } = useLanguage();
  if (item.action === "skipped") return <Text className="rg-muted">–</Text>;
  if (item.action === "new") return <Text className="rg-muted">{t("nach der Vier-Augen-Freigabe")}</Text>;
  if (!item.canStartBlocking) return <Text className="rg-muted">{t("keine Änderung am Sperrablauf")}</Text>;
  return <CheckBox text={t("Jetzt sperren: Sperrschritte direkt starten")} checked={checked} disabled={disabled} onChange={onToggle} />;
}

function countActions(plan: ImportPlanItem[]) {
  const counts: Record<ImportAction, number> = { new: 0, addList: 0, changeEts: 0, unchanged: 0, skipped: 0 };
  for (const item of plan) counts[item.action]++;
  return counts;
}

/** Bisherige Importe aus dem Einstufungsverlauf (Quelle „Listenimport: …“). */
function importHistory(partners: ReturnType<typeof useRegister>["partners"]) {
  const bySource = new Map<string, { source: string; at: string; by: string; ids: Set<string> }>();
  for (const p of partners) {
    for (const entry of p.classifications ?? []) {
      if (!entry.source.startsWith("Listenimport: ")) continue;
      const known = bySource.get(entry.source) ?? { source: entry.source, at: entry.at, by: entry.by, ids: new Set<string>() };
      known.ids.add(p.id);
      if (entry.at > known.at) { known.at = entry.at; known.by = entry.by; }
      bySource.set(entry.source, known);
    }
  }
  return [...bySource.values()].sort((a, b) => b.at.localeCompare(a.at)).map(({ ids, ...rest }) => ({ ...rest, partners: ids.size }));
}
