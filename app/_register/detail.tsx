"use client";
import { translateAudit, translateStepResult } from "../../lib/i18n/messages";
import { canEditWorkspace } from "../../lib/roles";
import { useLanguage } from "../language";
import { Tab } from "@ui5/webcomponents-react/Tab";
import { TabContainer } from "@ui5/webcomponents-react/TabContainer";
import { TagPicker } from "./tag-picker";
import { useEffect, useState, type ReactNode } from "react";
import { DynamicPage } from "@ui5/webcomponents-react/DynamicPage";
import { DynamicPageTitle } from "@ui5/webcomponents-react/DynamicPageTitle";
import { Title } from "@ui5/webcomponents-react/Title";
import { Text } from "@ui5/webcomponents-react/Text";
import { Label } from "@ui5/webcomponents-react/Label";
import { Button } from "@ui5/webcomponents-react/Button";
import { Input } from "@ui5/webcomponents-react/Input";
import { Link } from "@ui5/webcomponents-react/Link";
import { Select } from "@ui5/webcomponents-react/Select";
import { Option } from "@ui5/webcomponents-react/Option";
import { MessageStrip } from "@ui5/webcomponents-react/MessageStrip";
import { Timeline } from "@ui5/webcomponents-react/Timeline";
import { TimelineItem } from "@ui5/webcomponents-react/TimelineItem";
import { Table } from "@ui5/webcomponents-react/Table";
import { TableHeaderRow } from "@ui5/webcomponents-react/TableHeaderRow";
import { TableHeaderCell } from "@ui5/webcomponents-react/TableHeaderCell";
import { TableRow } from "@ui5/webcomponents-react/TableRow";
import { TableCell } from "@ui5/webcomponents-react/TableCell";
import "@ui5/webcomponents-icons/dist/history.js";
import { ETS_INFO } from "../../lib/register/mock-data";
import { AUTO_RESULT, isManualStep, SCG_STEPS, STEP_ORDER, progress, overallStatus, stepStatuses, STEP_DEFS, windDownActive } from "../../lib/register/workflow";
import type { BlockedPartner, EtsCategory } from "../../lib/register/types";
import { approvalRecipients, approvalRequestMail, detailLink, embargoMail, mailtoHref, EMBARGO_TEAM_EMAIL, type WorkspaceUser } from "../../lib/register/mail";
import { listWorkspaceUsers } from "./actions";
import { partnersSheet, tenantsSheet } from "../../lib/register/excel";
import { ExcelButton } from "./excel-button";
import { useRegister } from "./store";
import { Section, StatusBadge, StepBadge } from "./ui";

export function RegisterDetail() {
  const { t, date, dateTime } = useLanguage();
  const { selected: p, role, decide, migrate, completeStep, currentUser, open, reset, setTags } = useRegister();
  const [tab, setTab] = useState<"workflow" | "master">("workflow");
  const [comment, setComment] = useState("");
  const [commentError, setCommentError] = useState(false);

  if (!p) return <DynamicPage hidePinButton className="app-page"><MessageStrip hideCloseButton>{t("Kein Datensatz ausgewählt.")}</MessageStrip></DynamicPage>;

  const status = overallStatus(p);
  const st = stepStatuses(p);
  const pr = progress(p);
  const startsAfterApproval = windDownActive(p);

  const submit = async (decision: "approved" | "sanctionedNoBlock" | "declined") => {
    if (decision !== "approved" && !comment.trim()) { setCommentError(true); return; }
    if (!await decide(p.id, decision, comment.trim())) return;
    setComment(""); setCommentError(false);
  };

  return <DynamicPage hidePinButton className="app-page"
    titleArea={<DynamicPageTitle
      breadcrumbs={<Link accessibleRole="Button" onClick={() => open("rg-register")}>{t("Register")}</Link>}
      heading={<div className="rg-title-row"><Title level="H1" size="H3">{p.name}</Title><StatusBadge status={status} />{p.cloudCustomer && <StatusBadgeCloud />}</div>}
      subheading={<Text>{t("BP")} {p.bpId} · {t(p.country)} · {p.ets} · {(p.sanctionsLists ?? [p.sanctionsList]).map((value) => t(value)).join(", ")} {t("· in GTS gesperrt am")} {p.gtsDateOnly ? date(p.gtsBlockedAt) : dateTime(p.gtsBlockedAt)}</Text>} />}>
    <TabContainer onTabSelect={({ detail }) => setTab(detail.tab.dataset.key === "master" ? "master" : "workflow")}>
      <Tab text={t("Sperrablauf")} data-key="workflow" selected={tab === "workflow"}>
        {tab === "workflow" && <div className="rg-page">
          <div className="rg-actions">
            <Button onClick={reset}>{t("Daten neu laden")}</Button>
          </div>
          {p.decision === "pending" && canEditWorkspace(role) && <ApprovalRequest p={p} />}
          {p.decision === "pending" && canEditWorkspace(role) && <section className="rg-approval" aria-labelledby="rg-approval-title">
            <div className="rg-approval-text">
              <Title id="rg-approval-title" level="H2" size="H5">{t("Vier-Augen-Freigabe durch EC Member 2")}</Title>
              <Text>{t("Erfasst von")} {p.enteredBy} {t(startsAfterApproval ? "(EC Member 1). Die Freigabe erfolgt jetzt. Die Sperrschritte warten bis zum Fristablauf." : "(EC Member 1). Mit der Freigabe starten die Sperrschritte.")}</Text>
              <Label for="rg-decision-comment" required={commentError}>{t("Kommentar zur Entscheidung")}</Label>
              <Input id="rg-decision-comment" value={comment} valueState={commentError ? "Negative" : "None"}
                placeholder={t("z. B. nur Zahlungsbeschränkungen, keine Sperre nötig")} onInput={(e) => { setComment(e.target.value); setCommentError(false); }} />
              <Text className="rg-muted">{t("Bei „Sanktioniert ohne Sperre“ und „Ablehnen“ ist ein Kommentar erforderlich.")}</Text>
              {commentError && <MessageStrip design="Negative" hideCloseButton>{t("Gib einen Kommentar ein und wähle die Entscheidung erneut.")}</MessageStrip>}
            </div>
            <div className="rg-approval-buttons">
              <Button design="Positive" onClick={() => submit("approved")}>{t(startsAfterApproval ? "Freigeben" : "Freigeben, Sperrschritte starten")}</Button>
              <Button design="Attention" onClick={() => submit("sanctionedNoBlock")}>{t("Sanktioniert ohne Sperre")}</Button>
              <Button design="Negative" onClick={() => submit("declined")}>{t("Ablehnen")}</Button>
            </div>
          </section>}
          {p.decision === "pending" && canEditWorkspace(role) && <section className="rg-approval" aria-labelledby="rg-migrate-title">
            <div className="rg-approval-text">
              <Title id="rg-migrate-title" level="H2" size="H5">{t("Bestandsfall übernehmen")}</Title>
              <Text>{t("Für Kunden, die schon vor Einführung des Tools gesperrt wurden: Der Datensatz kommt ins Register, ohne Vier-Augen-Freigabe und ohne dass die Sperrschritte erneut laufen. Der Kommentar oben wird mitgespeichert.")}</Text>
            </div>
            <div className="rg-approval-buttons">
              <Button design="Default" onClick={async () => { if (await migrate(p.id, comment.trim())) { setComment(""); setCommentError(false); } }}>{t("Als Bestandsfall übernehmen (Migriert)")}</Button>
            </div>
          </section>}
          {p.decision === "migrated" && <MessageStrip hideCloseButton design="Information">
            {t("Bestandsfall (Migriert): Der Kunde war schon vor Einführung des Tools gesperrt. Die Sperrschritte wurden außerhalb des Registers erledigt und laufen hier nicht erneut.")}
          </MessageStrip>}
          {p.decision === "sanctionedNoBlock" && <MessageStrip hideCloseButton design="Critical">
            {t("Sanktioniert ohne Sperre: Der Kunde bleibt im Register unter „Sanktioniert ohne Sperre“ sichtbar. Es laufen keine Sperrschritte.")}
          </MessageStrip>}
          {p.decision === "declined" && <MessageStrip hideCloseButton design="Information">
            {t("Abgelehnt: keine Sperrschritte. Die Entscheidung steht nur im Audit-Trail (Umgang mit SAP final klären).")}
          </MessageStrip>}
          {p.blockingStartsOn && (p.decision === "pending" || status === "Wind-down-Periode") && <MessageStrip hideCloseButton design="Information">
            {t("Sperrschritte frühestens ab {0}", date(p.blockingStartsOn))}
          </MessageStrip>}

          <Section title={t("Sperrschritte mit Status")}
            actions={<>
              <Text className="rg-muted">{p.decision === "approved" ? t("{0} von {1} erledigt", pr.done, pr.total) : p.decision === "pending" ? t(startsAfterApproval ? "starten nach Freigabe und Fristablauf" : "starten nach der Freigabe") : p.decision === "migrated" ? t("vor Einführung des Tools erledigt") : t("keine Sperrschritte")}</Text>
            </>}>
            <ol className="rg-steps">
              <StepRow nr="0" title={t("Sperre in SAP GTS")} system="GTS" status="done" result={`${p.enteredBy} (EC Member 1), ${p.gtsDateOnly ? date(p.gtsBlockedAt) : dateTime(p.gtsBlockedAt)}`} />
              <StepRow nr="1" title={t("Datensatz im Register")} system={t("Register")} status="done" result={t("Automatisch angelegt (im Prototyp von Hand)")} />
              <StepRow nr="2" title={t("Vier-Augen-Freigabe")} system={t("Register")} status={p.decision === "pending" ? "running" : p.decision === "migrated" ? "migrated" : "done"}
                result={p.decision === "pending" ? t("Hinweis über die Dashboard-Kachel „Zur Freigabe“ oder per E-Mail-Anfrage")
                  : p.decision === "migrated" ? t("Entfällt bei Bestandsfällen · übernommen von {0}, {1}", p.decidedBy, dateTime(p.decidedAt!))
                  : `${p.decidedBy} (EC Member 2), ${dateTime(p.decidedAt!)}`} />
              {STEP_ORDER.map((key, index) => {
                const step = STEP_DEFS[key];
                return <li key={key} className="rg-step">
                  <span className="rg-step-nr" aria-hidden="true">{index + 3}</span>
                  <div className="rg-step-body">
                    <StepCard title={t(step.label)} system={t(step.system)} status={st[key]}
                      result={p.completed[key]?.result ?? (st[key] === "running" ? step.runningText : !isManualStep(key) && st[key] === "done" ? AUTO_RESULT : undefined)}
                      note={step.note && st[key] !== "migrated" ? t(step.note) : undefined}
                      actions={key === "suser" && st.suser === "running" && canEditWorkspace(role) ? <>
                        <Link href={mailtoHref(embargoMail(p, currentUser, t))} title={EMBARGO_TEAM_EMAIL}>{t("E-Mail an Embargo-Team")}</Link>
                        <Button design="Positive" onClick={() => completeStep(p.id, "suser")}>{t("S-User-Sperre bestätigen")}</Button>
                      </> : undefined} />
                    {key === "scg" && <div className="rg-step-cards">
                      {SCG_STEPS.map((child) => <StepCard key={child} title={t(STEP_DEFS[child].label)}
                        system={t(STEP_DEFS[child].system)} status={st[child]} result={p.completed[child]?.result} />)}
                    </div>}
                  </div>
                </li>;
              })}
            </ol>
          </Section>

          <Section title={t("Freigabe-Nachweis")}>
            <dl className="rg-facts">
              <dt>EC Member 1</dt><dd>{p.enteredBy} · {p.gtsDateOnly ? date(p.gtsBlockedAt) : dateTime(p.gtsBlockedAt)} (GTS)</dd>
              <dt>EC Member 2</dt><dd>{p.decision === "migrated" ? t("entfällt (Bestandsfall)") : p.decidedBy ? `${p.decidedBy} · ${dateTime(p.decidedAt!)}` : t("offen")}</dd>
              <dt>{t("Entscheidung")}</dt><dd>{decisionText(p, t)}</dd>
              {p.blockingStartsOn && <><dt>{t("Ende der Wind-down-Periode")}</dt><dd>{date(p.blockingStartsOn)}</dd></>}
            </dl>
          </Section>
          <Section title={t("Verlauf (Audit-Trail)")}>
            <Timeline accessibleName={t("Audit-Trail")}>
              {[...p.audit].reverse().map((e, i) => <TimelineItem key={i} icon="history" titleText={translateAudit(e.text, t)} subtitleText={`${dateTime(e.at)} · ${t(e.by)}`} />)}
            </Timeline>
          </Section>
        </div>}
      </Tab>
      <Tab text={t("Stammdaten")} data-key="master" selected={tab === "master"}>
        {tab === "master" && <div className="rg-page">
          <Section title={t("Stammdaten")} actions={<ExcelButton fileBase={`${t("Stammdaten")}_${p.bpId}`} build={() => [partnersSheet([p], t), tenantsSheet([p], t)]} />}>
            <dl className="rg-facts">
              <dt>{t("BP-ID (GTS)")}</dt><dd>{p.bpId}</dd>
              <dt>{t("ERP-ID")}</dt><dd>{p.erpId}</dd>
              <dt>{t("Land")}</dt><dd>{t(p.country)}</dd>
              <dt>{t("ETS-Kategorie")}</dt><dd>{p.ets} ({t(ETS_INFO[p.ets])})</dd>
              <dt>{t("Region")}</dt><dd>{p.region || t("Nicht angegeben")}</dd>
              <dt>SPL</dt><dd>{p.spl == null ? t("Nicht angegeben") : p.spl ? t("Ja") : t("Nein")}</dd>
              <dt>RU IT Consultancy Ban</dt><dd>{p.ruItConsultancyBan == null ? t("Nicht angegeben") : p.ruItConsultancyBan ? t("Ja") : t("Nein")}</dd>
              <dt>{t("Ukraine Crisis")}</dt><dd>{p.ukraineCrisis == null ? t("Nicht angegeben") : p.ukraineCrisis ? t("Ja") : t("Nein")}</dd>
              <dt>{t("Sanktionsliste")}</dt><dd>{(p.sanctionsLists ?? [p.sanctionsList]).map((value) => t(value)).join(", ")}</dd>
              {p.listReference && <><dt>{t("Referenz auf Listeneintrag")}</dt><dd>{p.listReference}</dd></>}
              <dt>{t("Cloud-Kunde")}</dt><dd>{p.cloudCustomer ? t("Ja, {0}", p.tenants.length ? t("{0} Tenants", p.tenants.length) : t("Tenant-Daten fehlen")) : t("Nein")}</dd>
              {p.specialComment && <><dt>{t("Kommentar zur Sonderkategorie")}</dt><dd>{p.specialComment}</dd></>}
              <dt>{t("Kommentar")}</dt><dd>{p.comment === "Keine Anmerkungen." ? t(p.comment) : p.comment}</dd>
            </dl>
          </Section>
          {canEditWorkspace(role) && <ReclassifyForm key={`${p.id}-${p.version}`} p={p} />}
          <Section title="Tags">
            <TagPicker key={p.id} ids={p.tags?.map((tag) => tag.id) ?? []}
              onChange={canEditWorkspace(role) ? (ids) => setTags(p.id, ids) : undefined} />
          </Section>
          {p.cloudCustomer && <Section title={t("Cloud: zu sperrende Tenants")} sub={t("Quelle: [SAP-System, mit SAP klären]. Je LoB ein Ticket über einen einheitlichen Weg, die LoB bestätigt die Sperre im Register.")}>
            {!p.tenants.length && <MessageStrip hideCloseButton design="Critical">{t("Cloud-Kunde laut Quelldatei. Tenant-IDs, Produkte und LoB-Tickets sind noch nicht angegeben.")}</MessageStrip>}
            <Table accessibleName={t("Cloud-Tenants")} overflowMode="Popin"
              headerRow={<TableHeaderRow>
                <TableHeaderCell>Line of Business</TableHeaderCell><TableHeaderCell>{t("Produkt")}</TableHeaderCell>
                <TableHeaderCell>{t("Tenant-ID")}</TableHeaderCell><TableHeaderCell importance={1}>{t("LoB-Ticket")}</TableHeaderCell><TableHeaderCell>{t("Status")}</TableHeaderCell>
              </TableHeaderRow>}>
              {p.tenants.map((tenant) => <TableRow key={tenant.tenantId} rowKey={tenant.tenantId}>
                <TableCell><Text>{tenant.lob}</Text></TableCell><TableCell><Text>{tenant.product}</Text></TableCell>
                <TableCell><Text className="rg-strong">{tenant.tenantId}</Text></TableCell>
                <TableCell><Text>{st.cloud === "running" || st.cloud === "done" ? t(tenant.ticket) : t("noch nicht angelegt")}</Text></TableCell>
                <TableCell><StepBadge status={st.cloud} /></TableCell>
              </TableRow>)}
            </Table>
          </Section>}

        </div>}
      </Tab>
    </TabContainer>

  </DynamicPage>;
}

function StatusBadgeCloud() {
  const { t } = useLanguage();
  return <span className="rg-chip">{t("Cloud-Kunde")}</span>;
}

function StepRow({ nr, ...card }: { nr: string } & Parameters<typeof StepCard>[0]) {
  return <li className="rg-step"><span className="rg-step-nr" aria-hidden="true">{nr}</span><div className="rg-step-body"><div className="rg-step-cards"><StepCard {...card} /></div></div></li>;
}

function StepCard({ title, system, status, result, note, actions }: { title: string; system: string; status: Parameters<typeof StepBadge>[0]["status"]; result?: string; note?: string; actions?: ReactNode }) {
  const { t } = useLanguage();
  return <div className={`rg-step-card rg-step-${status}`}>
    <div className="rg-step-card-head"><Text className="rg-strong">{title}</Text><StepBadge status={status} /></div>
    <Text className="rg-muted">{system}</Text>
    {result && <Text>{translateStepResult(result, t)}</Text>}
    {note && <Text className="rg-note">{note}</Text>}
    {actions && <div className="rg-actions">{actions}</div>}
  </div>;
}

function decisionText(p: BlockedPartner, t: ReturnType<typeof useLanguage>["t"]) {
  return t({ pending: "ausstehend", approved: "Freigegeben", sanctionedNoBlock: "Sanktioniert ohne Sperre", declined: "Abgelehnt", migrated: "Migriert (Bestandsfall)" }[p.decision])
    + (p.decisionComment ? `: ${p.decisionComment}` : "");
}

/** E-Mail-Entwurf an alle Export-Control-Nutzer außer der erfassenden Person (Vier-Augen-Prinzip). */
function ApprovalRequest({ p }: { p: BlockedPartner }) {
  const { t } = useLanguage();
  const { currentUser } = useRegister();
  const [users, setUsers] = useState<WorkspaceUser[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    listWorkspaceUsers().then((list) => { if (active) setUsers(list); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, []);
  const recipients = users ? approvalRecipients(users, p) : [];
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  return <MessageStrip hideCloseButton design="Information">
    <div className="rg-actions">
      <Text>{failed ? t("Empfänger konnten nicht geladen werden.")
        : !users ? t("Empfänger werden geladen …")
        : recipients.length ? t("Freigabe anfragen bei: {0}", recipients.map((user) => user.name).join(", "))
        : t("Keine weiteren Export-Control-Nutzer gefunden.")}</Text>
      {recipients.length > 0 && <Link href={mailtoHref(approvalRequestMail(p, recipients, currentUser, detailLink(origin, p), t))}>
        {t("Freigabe per E-Mail anfordern")}
      </Link>}
    </div>
  </MessageStrip>;
}

const ETS_VALUES: readonly EtsCategory[] = ["ETS1", "ETR1", "ETS2", "ETS3", "ETS4", "ETS5", "ETS6"];

/** Neue ETS-Kategorie oder weitere Sanktionsliste nachtragen, ohne Vier-Augen-Freigabe. */
function ReclassifyForm({ p }: { p: BlockedPartner }) {
  const { t } = useLanguage();
  const { reclassify } = useRegister();
  const [ets, setEts] = useState<EtsCategory>(p.ets);
  const [lists, setLists] = useState<string[]>([""]);
  const [comment, setComment] = useState("");
  const [saving, setSaving] = useState(false);
  const added = lists.map((list) => list.trim()).filter(Boolean);
  const changed = ets !== p.ets || added.length > 0;
  const save = async () => {
    if (!changed || saving) return;
    setSaving(true);
    try { await reclassify(p.id, ets, added, comment.trim()); }
    finally { setSaving(false); }
  };
  return <Section title={t("Einstufung ändern")} sub={t("Z. B. ETS3 → ETS4 oder eine weitere Sanktionsliste. Ohne Vier-Augen-Freigabe, es starten keine neuen Sperrschritte. Die Änderung steht im Audit-Trail.")}>
    <div className="rg-reclassify">
      <div className="rg-field">
        <Label for="rg-reclassify-ets">{t("ETS-Kategorie")}</Label>
        <Select id="rg-reclassify-ets" accessibleName={t("ETS-Kategorie")} disabled={saving} value={ets}
          onChange={(event) => { const value = ETS_VALUES.find((v) => v === event.target.value); if (value) setEts(value); }}>
          {ETS_VALUES.map((value) => <Option key={value} value={value}>
            {value === p.ets ? t("{0} (aktuell)", value) : `${value} (${t(ETS_INFO[value])})`}
          </Option>)}
        </Select>
      </div>
      <div className="rg-field">
        <Label>{t("Weitere Sanktionsliste")}</Label>
        {lists.map((list, index) => <div className="rg-actions" key={index}>
          <Input value={list} maxlength={300} disabled={saving} accessibleName={t("Neue Sanktionsliste {0}", index + 1)}
            placeholder={t("z. B. EU-Sanktionsliste")}
            onInput={(event) => setLists(lists.map((value, i) => i === index ? event.target.value : value))} />
          {lists.length > 1 && <Button design="Transparent" disabled={saving} onClick={() => setLists(lists.filter((_, i) => i !== index))}>{t("Entfernen")}</Button>}
        </div>)}
        <div><Button design="Transparent" disabled={saving || lists.length >= 20} onClick={() => setLists([...lists, ""])}>{t("Sanktionsliste hinzufügen")}</Button></div>
      </div>
      <div className="rg-field">
        <Label for="rg-reclassify-comment">{t("Kommentar")}</Label>
        <Input id="rg-reclassify-comment" value={comment} maxlength={2000} disabled={saving}
          placeholder={t("z. B. Umstufung laut Listenupdate vom …")} onInput={(event) => setComment(event.target.value)} />
      </div>
      <div className="rg-actions">
        <Button design="Emphasized" disabled={!changed || saving} onClick={save}>{t("Einstufung speichern")}</Button>
      </div>
    </div>
  </Section>;
}
