"use client";
import { useMemo } from "react";
import { Input } from "@ui5/webcomponents-react/Input";
import { SuggestionItem } from "@ui5/webcomponents-react/SuggestionItem";
import { listNameProblem, listSuggestions } from "../../lib/register/lists";
import { useLanguage } from "../language";
import { useRegister } from "./store";

/** Name einer Sanktionsliste: Vorschläge aus bekannten und schon genutzten Listen, Freitext bleibt möglich. */
export function ListNameInput({ id, value, onChange, disabled, accessibleName, placeholder, maxlength = 300 }: {
  id?: string; value: string; onChange: (value: string) => void; disabled?: boolean; accessibleName?: string; placeholder?: string; maxlength?: number;
}) {
  const { t } = useLanguage();
  const { partners } = useRegister();
  const suggestions = useMemo(() => listSuggestions(partners), [partners]);
  const problem = listNameProblem(value);
  return <Input id={id} value={value} maxlength={maxlength} disabled={disabled} accessibleName={accessibleName}
    placeholder={placeholder} showSuggestions filter="Contains" valueState={problem ? "Negative" : "None"}
    valueStateMessage={problem ? <div>{t(problem)}</div> : undefined}
    onInput={(event) => onChange(event.target.value)}
    onChange={(event) => onChange(event.target.value)}>
    {suggestions.map((name) => <SuggestionItem key={name} text={name} />)}
  </Input>;
}
