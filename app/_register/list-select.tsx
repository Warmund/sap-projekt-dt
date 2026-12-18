"use client";
import { useState } from "react";
import { ComboBox } from "@ui5/webcomponents-react/ComboBox";
import { ComboBoxItem } from "@ui5/webcomponents-react/ComboBoxItem";
import { listLabel } from "../../lib/register/lists";
import { useLanguage } from "../language";
import { useRegister } from "./store";

type Item = { code: string; label: string; additionalText?: string };

/**
 * Sanktionsliste mit Suchfeld: Tippen filtert nach Kürzel, Bezeichnung oder Regulator (bei SAP gut 80 Listen).
 * Gewählt werden kann nur eine Liste aus den Stammdaten (Administration → Sanktionslisten). value ist das Kürzel; leer heißt „keine Liste gewählt“.
 */
export function SanctionListSelect({ id, value, onChange, disabled, accessibleName, exclude = [], extra = [] }: {
  id?: string; value: string; onChange: (code: string) => void; disabled?: boolean; accessibleName?: string;
  /** Kürzel, die nicht angeboten werden, z. B. schon gewählte Listen. */
  exclude?: readonly string[];
  /** Zusätzliche Einträge vor den Stammdaten, z. B. Listen, auf denen der Kunde schon steht. */
  extra?: readonly Item[];
}) {
  const { t } = useLanguage();
  const { sanctionLists } = useRegister();
  const extraCodes = extra.map((item) => item.code);
  const items: Item[] = [
    ...extra,
    ...sanctionLists
      .filter((list) => !extraCodes.includes(list.code) && (list.code === value || !exclude.includes(list.code)))
      .map((list) => ({ code: list.code, label: listLabel(list.code, sanctionLists), additionalText: list.regulator || undefined })),
  ];
  const labelOf = (code: string) => items.find((item) => item.code === code)?.label ?? code;
  const resolve = (text: string) => {
    const query = text.trim().toLowerCase();
    return items.find((item) => item.label.toLowerCase() === query || item.code.toLowerCase() === query)?.code ?? "";
  };
  // text: zuletzt übernommener Feldinhalt. Während des Tippens führt die ComboBox ihren Text selbst,
  // sonst gehen bei schnellem Tippen Zeichen verloren.
  const [text, setText] = useState(value ? labelOf(value) : "");
  const [editing, setEditing] = useState(false);
  // Wert von außen (z. B. nach dem Speichern zurückgesetzt oder aus GTS vorbelegt) ins Feld übernehmen.
  const [seenValue, setSeenValue] = useState(value);
  if (seenValue !== value) {
    setSeenValue(value);
    if (!editing && resolve(text) !== value) setText(value ? labelOf(value) : "");
  }
  const commit = (next: string) => { setEditing(false); setText(next); onChange(resolve(next)); };
  const missing = !!value && !items.some((item) => item.code === value && item.label !== value) && !resolve(text);
  const invalid = !editing && !!text.trim() && !resolve(text);
  return <ComboBox id={id} value={text} disabled={disabled} accessibleName={accessibleName} filter="Contains"
    placeholder={t("Liste suchen oder auswählen …")} valueState={invalid ? "Negative" : "None"}
    valueStateMessage={invalid ? <div>{t(missing ? "Diese Liste fehlt in den Stammdaten." : "Wähle eine Liste aus den Vorschlägen. Fehlt sie, lege sie unter Administration → Sanktionslisten an.")}</div> : undefined}
    onInput={(event) => { setEditing(true); onChange(resolve(event.target.value)); }}
    onChange={(event) => commit(event.target.value)}
    onSelectionChange={(event) => { if (event.detail.item) commit(event.detail.item.text ?? ""); }}>
    {items.map((item) => <ComboBoxItem key={item.code} text={item.label} additionalText={item.additionalText} />)}
  </ComboBox>;
}
