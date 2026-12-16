"use client";
import { useMemo, useState } from "react";
import { Button } from "@ui5/webcomponents-react/Button";
import { CheckBox } from "@ui5/webcomponents-react/CheckBox";
import { DynamicPage } from "@ui5/webcomponents-react/DynamicPage";
import { DynamicPageTitle } from "@ui5/webcomponents-react/DynamicPageTitle";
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
import { EXTERNAL_LISTS, planListImport, type ImportAction, type ImportPlanItem } from "../../lib/register/lists";
import { overallStatus } from "../../lib/register/workflow";
import { useLanguage } from "../language";
import { useRegister } from "./store";
import { Section, StatusBadge } from "./ui";

const ACTION_TEXT: Record<ImportAction, string> = {
  new: "Neuer Treffer: kommt „Zur Freigabe“ ins Register",
  addList: "Bekannter Kunde: Liste wird ergänzt",
  changeEts: "Bekannter Kunde: ETS-Kategorie dieser Liste ändert sich",
  unchanged: "Bereits erfasst, keine Änderung",
};

/** Abgleich einer weiteren Sanktionsliste mit dem Register, mit Vorschau vor dem Speichern. */
export function RegisterListImport() {
  const { t, date, dateTime } = useLanguage();
  const { partners, importList, open } = useRegister();
  const [listId, setListId] = useState(EXTERNAL_LISTS[0].id);
  const [previewed, setPreviewed] = useState(false);
  const [startBlocking, setStartBlocking] = useState(new Set<string>());
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<{ list: string; counts: Record<ImportAction, number>; started: number } | null>(null);
  const list = EXTERNAL_LISTS.find((candidate) => candidate.id === listId) ?? EXTERNAL_LISTS[0];
  const plan = useMemo(() => planListImport(list, partners), [list, partners]);
  const counts = countActions(plan);
  const changes = plan.length - counts.unchanged;
  const history = importHistory(partners);

  const toggle = (bpId: string) => setStartBlocking((current) => {
    const next = new Set(current);
    if (next.has(bpId)) next.delete(bpId); else next.add(bpId);
    return next;
  });

  const submit = async () => {
    if (saving || !changes) return;
    setSaving(true);
    const chosen = plan.filter((item) => item.canStartBlocking && startBlocking.has(item.entry.bpId)).map((item) => item.entry.bpId);
    try {
      if (await importList(list.id, chosen)) {
        setDone({ list: list.name, counts, started: chosen.length });
        setStartBlocking(new Set());
      }
    } finally { setSaving(false); }
  };

  return <DynamicPage hidePinButton className="app-page"
    titleArea={<DynamicPageTitle heading={<Title level="H1" size="H3">{t("Listenimport")}</Title>}
      subheading={<Text>{t("Weitere Sanktionslisten mit dem Register abgleichen")}</Text>} />}>
    <div className="rg-page rg-narrow">
      {done && <MessageStrip design="Positive" onClose={() => setDone(null)}>
        {t("{0} übernommen: {1} neue Fälle zur Freigabe, {2} Kunden mit ergänzter Liste, {3} geänderte Einstufungen, {4} Sperrabläufe gestartet.",
          t(done.list), done.counts.new, done.counts.addList, done.counts.changeEts, done.started)}
      </MessageStrip>}
      <Section title={t("Sanktionsliste auswählen")}
        sub={t("Demo: Die Liste und alle Einträge sind erfunden. In echt liefert das Screening in SAP GTS die Zuordnung zur Business Partner ID, hier ist sie in der Liste hinterlegt.")}>
        <div className="rg-form-grid">
          <div className="rg-field">
            <Label for="rg-import-list">{t("Liste")}</Label>
            <Select id="rg-import-list" accessibleName={t("Liste")} value={list.id} disabled={saving}
              onChange={(event) => { setListId(event.target.value); setPreviewed(false); setStartBlocking(new Set()); }}>
              {EXTERNAL_LISTS.map((candidate) => <Option key={candidate.id} value={candidate.id}>{t(candidate.name)}</Option>)}
            </Select>
          </div>
        </div>
        <dl className="rg-facts">
          <dt>{t("Herausgeber")}</dt><dd>{t(list.authority)}</dd>
          <dt>{t("Stand")}</dt><dd>{t(list.version)} ({date(list.publishedAt)})</dd>
          <dt>{t("Einträge")}</dt><dd>{list.entries.length}</dd>
        </dl>
        <div className="rg-actions">
          <Button design={previewed ? "Default" : "Emphasized"} disabled={saving} onClick={() => { setPreviewed(true); setDone(null); }}>
            {t(previewed ? "Abgleich aktualisieren" : "Liste abgleichen")}
          </Button>
        </div>
      </Section>

      {previewed && <Section title={t("Vorschau des Abgleichs")}
        sub={t("Noch nichts gespeichert. Neue Treffer brauchen danach die Vier-Augen-Freigabe durch eine andere Person aus Export Control.")}
        actions={<Button design="Emphasized" disabled={saving || !changes} onClick={submit}>
          {saving ? t("Wird übernommen …") : changes ? t("Import übernehmen ({0} Änderungen)", changes) : t("Keine Änderungen")}
        </Button>}>
        <div className="rg-actions">
          {(["new", "addList", "changeEts", "unchanged"] as const).map((action) =>
            <span key={action} className={`rg-chip rg-chip-${action}`}>{t({ new: "{0} neu", addList: "{0} Liste ergänzt", changeEts: "{0} ETS geändert", unchanged: "{0} unverändert" }[action], counts[action])}</span>)}
        </div>
        <Table accessibleName={t("Vorschau des Abgleichs")} overflowMode="Popin"
          headerRow={<TableHeaderRow>
            <TableHeaderCell importance={6} minWidth="10rem">{t("Eintrag auf der Liste")}</TableHeaderCell>
            <TableHeaderCell importance={2}>{t("Land")}</TableHeaderCell>
            <TableHeaderCell importance={3}>{t("ETS laut Liste")}</TableHeaderCell>
            <TableHeaderCell importance={5} minWidth="12rem">{t("Ergebnis")}</TableHeaderCell>
            <TableHeaderCell importance={4} minWidth="11rem">{t("Sperrschritte")}</TableHeaderCell>
          </TableHeaderRow>}>
          {plan.map((item) => <TableRow key={item.entry.bpId} rowKey={item.entry.bpId}>
            <TableCell><div className="rg-cell-stack">
              <Text className="rg-strong">{item.entry.name}</Text>
              <Text className="rg-muted">{t("BP")} {item.entry.bpId} · {t("Referenz")} {item.entry.reference}</Text>
            </div></TableCell>
            <TableCell><Text>{t(item.entry.country)}</Text></TableCell>
            <TableCell><Text>{item.previousEts ? `${item.previousEts} → ${item.entry.ets}` : item.entry.ets}</Text></TableCell>
            <TableCell><div className="rg-cell-stack">
              <Text>{t(ACTION_TEXT[item.action])}</Text>
              {item.partner && <div className="rg-actions">
                <StatusBadge status={overallStatus(item.partner)} />
                <Link accessibleRole="Button" onClick={() => open("rg-detail", item.partner!.id)}>{t("Kunde öffnen")}</Link>
              </div>}
            </div></TableCell>
            <TableCell><RestartCell item={item} checked={startBlocking.has(item.entry.bpId)} disabled={saving} onToggle={() => toggle(item.entry.bpId)} /></TableCell>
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
}

function RestartCell({ item, checked, disabled, onToggle }: { item: ImportPlanItem; checked: boolean; disabled: boolean; onToggle: () => void }) {
  const { t } = useLanguage();
  if (item.action === "new") return <Text className="rg-muted">{t("nach der Vier-Augen-Freigabe")}</Text>;
  if (!item.canStartBlocking) return <Text className="rg-muted">{t("keine Änderung am Sperrablauf")}</Text>;
  return <CheckBox text={t("Jetzt sperren: Sperrschritte direkt starten")} checked={checked} disabled={disabled} onChange={onToggle} />;
}

function countActions(plan: ImportPlanItem[]) {
  const counts: Record<ImportAction, number> = { new: 0, addList: 0, changeEts: 0, unchanged: 0 };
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
