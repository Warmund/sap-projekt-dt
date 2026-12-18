"use client";
import { useRef, useState } from "react";
import { Button } from "@ui5/webcomponents-react/Button";
import { Link } from "@ui5/webcomponents-react/Link";
import { MessageStrip } from "@ui5/webcomponents-react/MessageStrip";
import { Text } from "@ui5/webcomponents-react/Text";
import "@ui5/webcomponents-icons/dist/attachment.js";
import "@ui5/webcomponents-icons/dist/delete.js";
import { canCompleteStep } from "../../lib/roles";
import { stepStatuses } from "../../lib/register/workflow";
import type { BlockedPartner, StepKey } from "../../lib/register/types";
import { useLanguage } from "../language";
import { useRegister } from "./store";

const MAX_BYTES = 3 * 1024 * 1024;
const ACCEPT = ".pdf,.png,.jpg,.jpeg,.msg,.eml,.txt,.docx,.xlsx,.csv";

const size = (bytes: number) => bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/**
 * Nachweise zu einem Sperrschritt, z. B. das Ticket oder die Bestätigung der LoB zur Cloud-Sperre.
 * Hochladen kann, wer den Schritt bestätigen darf, sobald er läuft; nach der Bestätigung bleiben die Dateien fest.
 */
export function StepAttachments({ p, step }: { p: BlockedPartner; step: StepKey }) {
  const { t, dateTime } = useLanguage();
  const { role, uploadAttachment, removeAttachment } = useRegister();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const files = (p.attachments ?? []).filter((attachment) => attachment.step === step);
  const status = stepStatuses(p)[step];
  const canUpload = canCompleteStep(role, step) && (status === "running" || status === "done");
  const locked = !!p.completed[step];
  if (!files.length && !canUpload) return null;

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (file.size > MAX_BYTES) { setError("Die Datei ist zu groß (höchstens 3 MB)."); return; }
    setBusy(true);
    try { await uploadAttachment(p.id, step, file); } finally { setBusy(false); }
  };

  return <div className="rg-attachments">
    {files.map((file) => <div key={file.id} className="rg-attachment">
      <Link href={`/api/register/attachments/${encodeURIComponent(file.id)}`} accessibleName={t("Nachweis {0} herunterladen", file.fileName)}>{file.fileName}</Link>
      <Text className="rg-muted">{size(file.size)} · {file.uploadedBy}, {dateTime(file.uploadedAt)}</Text>
      {canUpload && !locked && <Button design="Transparent" icon="delete" disabled={busy} tooltip={t("Nachweis entfernen")}
        accessibleName={t("Nachweis {0} entfernen", file.fileName)} onClick={() => removeAttachment(file.id)} />}
    </div>)}
    {canUpload && <div className="rg-actions">
      <input ref={input} type="file" accept={ACCEPT} className="rg-file-input" aria-hidden="true" tabIndex={-1}
        onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; void upload(file); }} />
      <Button design="Transparent" icon="attachment" disabled={busy} onClick={() => input.current?.click()}>
        {t(busy ? "Wird hochgeladen …" : files.length ? "Weiteren Nachweis hochladen" : "Nachweis hochladen (Ticket, Bestätigung)")}
      </Button>
      {!files.length && <Text className="rg-muted">{t("PDF, Bild, E-Mail, Word oder Excel, höchstens 3 MB")}</Text>}
    </div>}
    {error && <MessageStrip design="Negative" onClose={() => setError("")}>{t(error)}</MessageStrip>}
  </div>;
}
