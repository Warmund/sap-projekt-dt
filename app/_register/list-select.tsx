"use client";
import { Option } from "@ui5/webcomponents-react/Option";
import { Select } from "@ui5/webcomponents-react/Select";
import { listLabel } from "../../lib/register/lists";
import { useLanguage } from "../language";
import { useRegister } from "./store";

/**
 * Auswahl einer Sanktionsliste aus den Stammdaten (Administration → Sanktionslisten).
 * value ist das Kürzel; leer heißt „noch keine Liste gewählt“.
 */
export function SanctionListSelect({ id, value, onChange, disabled, accessibleName, exclude = [], emptyText }: {
  id?: string; value: string; onChange: (code: string) => void; disabled?: boolean; accessibleName?: string;
  /** Kürzel, die nicht angeboten werden, z. B. Listen, auf denen der Kunde schon steht. */
  exclude?: readonly string[];
  emptyText?: string;
}) {
  const { t } = useLanguage();
  const { sanctionLists } = useRegister();
  const options = sanctionLists.filter((list) => list.code === value || !exclude.includes(list.code));
  // Wert aus einer Quelle (z. B. GTS), der in den Stammdaten fehlt: sichtbar lassen, Speichern lehnt der Server ab.
  const unknown = !!value && !sanctionLists.some((list) => list.code === value);
  return <Select id={id} value={value} disabled={disabled} accessibleName={accessibleName}
    onChange={(event) => onChange(event.target.value)}>
    <Option value="">{emptyText ?? t("Liste auswählen …")}</Option>
    {unknown && <Option value={value}>{t("{0} (fehlt in den Stammdaten)", value)}</Option>}
    {options.map((list) => <Option key={list.id} value={list.code} additionalText={list.regulator}>{listLabel(list.code, sanctionLists)}</Option>)}
  </Select>;
}
