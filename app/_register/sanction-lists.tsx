"use client";
import { useMemo, useState } from "react";
import { Button } from "@ui5/webcomponents-react/Button";
import { Dialog } from "@ui5/webcomponents-react/Dialog";
import { Input } from "@ui5/webcomponents-react/Input";
import { Label } from "@ui5/webcomponents-react/Label";
import { Link } from "@ui5/webcomponents-react/Link";
import { Table } from "@ui5/webcomponents-react/Table";
import { TableCell } from "@ui5/webcomponents-react/TableCell";
import { TableHeaderCell } from "@ui5/webcomponents-react/TableHeaderCell";
import { TableHeaderRow } from "@ui5/webcomponents-react/TableHeaderRow";
import { TableRow } from "@ui5/webcomponents-react/TableRow";
import { Text } from "@ui5/webcomponents-react/Text";
import "@ui5/webcomponents-icons/dist/edit.js";
import "@ui5/webcomponents-icons/dist/delete.js";
import "@ui5/webcomponents-icons/dist/add.js";
import { currentListings } from "../../lib/register/workflow";
import { normalizeSanctionList } from "../../lib/register/lists";
import { listMembersSheet, partnersOnList, partnersSheet, sanctionListsSheet, tenantsSheet } from "../../lib/register/excel";
import type { SanctionList } from "../../lib/register/types";
import { useLanguage } from "../language";
import { useRegister } from "./store";
import { ExcelButton } from "./excel-button";
import { presetListFilter } from "./register-list";
import { Section } from "./ui";

type Draft = Omit<SanctionList, "id"> & { id?: string };
const EMPTY: Draft = { code: "", name: "", regulator: "", description: "" };

/** Stammdaten der Sanktionslisten. Bei SAP gut 80 Listen, Änderungen selten (etwa einmal im Quartal). */
export function RegisterSanctionLists({ canEdit }: { canEdit: boolean }) {
  const { t } = useLanguage();
  const { sanctionLists, partners, saveSanctionList, deleteSanctionList, openRegister } = useRegister();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  // Kunden je Liste: aktuelle Zuordnung. Gelöscht werden kann nur, was nie zugeordnet war (Server prüft auch den Verlauf).
  const customers = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of partners) for (const listing of currentListings(p)) counts.set(listing.list, (counts.get(listing.list) ?? 0) + 1);
    return counts;
  }, [partners]);
  const usedEver = useMemo(() => new Set(partners.flatMap((p) => [...(p.sanctionsLists ?? []), p.sanctionsList, ...(p.classifications ?? []).map((c) => c.list)])), [partners]);

  const q = query.trim().toLowerCase();
  const rows = sanctionLists.filter((list) => !q || [list.code, list.name, list.regulator, list.description].some((v) => v.toLowerCase().includes(q)));
  const problem = draft ? normalizeSanctionList(draft) : null;
  const error = problem && "error" in problem ? problem.error : "";
  const codeLocked = !!draft?.id && usedEver.has(sanctionLists.find((list) => list.id === draft.id)?.code ?? "");

  const save = async () => {
    if (!draft || error || saving) return;
    setSaving(true);
    try { if (await saveSanctionList(draft)) setDraft(null); } finally { setSaving(false); }
  };
  const showCustomers = (code: string) => { presetListFilter(code); openRegister("all"); };
  const field = (key: keyof Omit<Draft, "id">) => (event: { target: { value: string } }) => setDraft((d) => d && ({ ...d, [key]: event.target.value }));

  return <div className="rg-page">
    <Section title={t("Sanktionslisten ({0})", sanctionLists.length)}
      sub={t("Listen, gegen die Export Control screent. Beim Kunden wird die Liste über das Kürzel ausgewählt. Neue Listen kommen selten dazu und werden hier von Hand angelegt. Ein Klick auf die Kundenzahl öffnet die gefilterte Kundenübersicht.")}
      actions={<div className="rg-actions">
        <ExcelButton fileBase={t("Sanktionslisten")} disabled={!rows.length}
          build={() => [sanctionListsSheet(rows, partners, t), listMembersSheet(rows, partners, t)]} />
        {canEdit && <Button design="Emphasized" icon="add" onClick={() => setDraft({ ...EMPTY })}>{t("Liste anlegen")}</Button>}
      </div>}>
      <Input className="rg-list-search" type="Search" value={query} placeholder={t("Kürzel, Bezeichnung oder Regulator")} accessibleName={t("Sanktionslisten durchsuchen")}
        onInput={(event) => setQuery(event.target.value)} />
      <Table accessibleName={t("Sanktionslisten")} overflowMode="Popin" noDataText={q ? t("Keine Treffer. Ändere den Suchbegriff.") : t("Noch keine Sanktionslisten angelegt.")}
        headerRow={<TableHeaderRow sticky>
          <TableHeaderCell importance={5} width="9rem">{t("Kürzel")}</TableHeaderCell>
          <TableHeaderCell importance={4} minWidth="12rem">{t("Bezeichnung")}</TableHeaderCell>
          <TableHeaderCell importance={3}>{t("Regulator")}</TableHeaderCell>
          <TableHeaderCell importance={1}>{t("Beschreibung")}</TableHeaderCell>
          <TableHeaderCell importance={2} width="6rem">{t("Kunden")}</TableHeaderCell>
          <TableHeaderCell width={canEdit ? "9rem" : "3.5rem"}><span className="rg-sr-only">{t("Aktionen")}</span></TableHeaderCell>
        </TableHeaderRow>}>
        {rows.map((list) => <TableRow key={list.id} rowKey={list.id}>
          <TableCell><Text className="rg-strong">{list.code}</Text></TableCell>
          <TableCell><Text>{list.name}</Text></TableCell>
          <TableCell><Text>{list.regulator || t("[nicht gepflegt]")}</Text></TableCell>
          <TableCell><Text>{list.description || "–"}</Text></TableCell>
          <TableCell>{customers.get(list.code)
            ? <Link accessibleRole="Button" accessibleName={t("Kunden auf {0} anzeigen", list.code)} onClick={() => showCustomers(list.code)}>{customers.get(list.code)}</Link>
            : <Text>0</Text>}</TableCell>
          <TableCell><div className="rg-actions">
            <ExcelButton compact={t("Kunden auf {0} als Excel exportieren", list.code)} fileBase={`${t("Sanktionsliste")}_${list.code}`} disabled={!customers.get(list.code)}
              build={() => { const members = partnersOnList(list.code, partners); return [listMembersSheet([list], members, t), partnersSheet(members, t), tenantsSheet(members, t)]; }} />
            {canEdit && <Button design="Transparent" icon="edit" tooltip={t("Bearbeiten")} accessibleName={t("{0} bearbeiten", list.code)} onClick={() => setDraft({ ...list })} />}
            {canEdit && !usedEver.has(list.code) && <Button design="Transparent" icon="delete" disabled={saving} tooltip={t("Löschen")} accessibleName={t("{0} löschen", list.code)}
              onClick={() => deleteSanctionList(list.id)} />}
          </div></TableCell>
        </TableRow>)}
      </Table>
    </Section>

    <Dialog open={!!draft} headerText={draft?.id ? t("Sanktionsliste bearbeiten") : t("Sanktionsliste anlegen")} onClose={() => !saving && setDraft(null)}
      footer={<div className="rg-dialog-footer">
        <Button design="Emphasized" disabled={!!error || saving} onClick={save}>{t("Speichern")}</Button>
        <Button design="Transparent" disabled={saving} onClick={() => setDraft(null)}>{t("Abbrechen")}</Button>
      </div>}>
      {draft && <div className="rg-dialog-form">
        <div className="rg-field"><Label for="rg-list-code" required>{t("Kürzel")}</Label>
          <Input id="rg-list-code" value={draft.code} maxlength={100} disabled={saving || codeLocked} placeholder="CMIC" onInput={field("code")} />
          {codeLocked && <Text className="rg-muted">{t("Kunden haben diese Liste, das Kürzel bleibt deshalb fest.")}</Text>}</div>
        <div className="rg-field"><Label for="rg-list-name" required>{t("Bezeichnung")}</Label>
          <Input id="rg-list-name" value={draft.name} maxlength={300} disabled={saving} placeholder="Chinese Military Industrial Complex" onInput={field("name")} /></div>
        <div className="rg-field"><Label for="rg-list-regulator" required>{t("Regulator")}</Label>
          <Input id="rg-list-regulator" value={draft.regulator} maxlength={200} disabled={saving} placeholder={t("z. B. US, EU, UN")} onInput={field("regulator")} /></div>
        <div className="rg-field"><Label for="rg-list-description">{t("Beschreibung")}</Label>
          <Input id="rg-list-description" value={draft.description} maxlength={2000} disabled={saving} placeholder={t("optional")} onInput={field("description")} /></div>
        {error && (draft.code || draft.name || draft.regulator) && <Text className="rg-muted">{t(error)}</Text>}
      </div>}
    </Dialog>
  </div>;
}
