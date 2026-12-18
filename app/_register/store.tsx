"use client";
import { useLanguage } from "../language";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { MessageStrip } from "@ui5/webcomponents-react/MessageStrip";
import type { WorkspaceRole } from "../../lib/roles";
import { loadRegister, mutateRegister, uploadAttachment as uploadAttachmentAction } from "./actions";
import type { RegisterFilter } from "../../lib/register/dashboard";
import type { RegisterCommand, RegisterData, UploadedEntryInput } from "../../lib/register/repository";
import type { BlockedPartner, CountryContact, EtsCategory, SanctionList, StepKey, Tenant } from "../../lib/register/types";
import type { ReviewDecision } from "../../lib/register/workflow";
import "./register.css";

export type RegisterView = "rg-dashboard" | "rg-register" | "rg-new" | "rg-detail" | "rg-tasks" | "rg-contacts" | "rg-notifications" | "rg-import";
type RegisterState = {
  partners: BlockedPartner[];
  tags: { id: string; name: string }[];
  sanctionLists: SanctionList[];
  contacts: CountryContact[];
  registerFilter: RegisterFilter;
  setRegisterFilter: (filter: RegisterFilter) => void;
  openRegister: (filter: RegisterFilter) => void;
  selected: BlockedPartner | undefined;
  currentUser: string;
  role: WorkspaceRole;
  open: (view: RegisterView, partnerId?: string) => void;
  decide: (id: string, decision: ReviewDecision, comment: string) => Promise<boolean>;
  migrate: (id: string, comment: string) => Promise<boolean>;
  reclassify: (id: string, list: string, ets: EtsCategory, comment: string) => Promise<boolean>;
  importList: (listId: string) => Promise<boolean>;
  importUploadedList: (name: string, fileName: string, entries: UploadedEntryInput[]) => Promise<boolean>;
  saveSanctionList: (list: Omit<SanctionList, "id"> & { id?: string }) => Promise<boolean>;
  deleteSanctionList: (id: string) => Promise<boolean>;
  uploadAttachment: (partnerId: string, step: StepKey, file: File) => Promise<boolean>;
  removeAttachment: (attachmentId: string) => Promise<boolean>;
  completeStep: (id: string, step: StepKey, result?: string) => Promise<boolean>;
  addTenant: (id: string, tenant: Tenant) => Promise<boolean>;
  removeListing: (id: string, list: string, comment: string) => Promise<boolean>;
  removeTenant: (id: string, tenantId: string) => Promise<boolean>;
  confirmNotifications: (customers: { id: string; version: number }[]) => Promise<boolean>;
  addPartnerFromGts: (bpId: string, tagIds: string[], sanctionsLists: string[], blockingStartsOn?: string) => Promise<string | undefined>;
  createTag: (name: string) => Promise<{ id: string; name: string } | undefined>;
  setTags: (id: string, tagIds: string[]) => Promise<boolean>;
  updateContact: (c: CountryContact) => Promise<boolean>;
  reset: () => Promise<void>;
};
const Ctx = createContext<RegisterState | null>(null);

/** Database is authoritative; failed writes never become local success states. */
export function RegisterProvider({ children, currentUser, role, onNavigate, initialData, initialPartnerId }: { children: ReactNode; currentUser: string; role: WorkspaceRole; onNavigate: (view: RegisterView, partnerId?: string) => void; initialData: RegisterData; initialPartnerId?: string }) {
  const { t } = useLanguage();
  const [data, setData] = useState(initialData);
  const [registerFilter, setRegisterFilter] = useState<RegisterFilter>("all");
  const [selectedId, setSelectedId] = useState(initialPartnerId);
  useEffect(() => {
    const onPop = () => { const id = new URL(window.location.href).searchParams.get("case"); if (id) setSelectedId(id); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);
  const loadVersion = useRef(0);
  const reset = useCallback(async () => {
    if (busy.current) return;
    const request = ++loadVersion.current;
    try {
      const fresh = await loadRegister();
      if (request === loadVersion.current) { setData(fresh); setError(""); }
    } catch {
      if (request === loadVersion.current) setError("Laden fehlgeschlagen. Bitte erneut anmelden oder später versuchen.");
    }
  }, []);
  const run = (command: RegisterCommand) => runAction(() => mutateRegister(command));
  const runAction = async (action: () => Promise<{ data?: RegisterData; error?: string }>) => {
    if (busy.current) return null;
    loadVersion.current++;
    busy.current = true; setSaving(true); setError("");
    try {
      const result = await action();
      if (!result.data) throw new Error(result.error);
      setData(result.data);
      return result.data;
    } catch (e) { setError(e instanceof Error ? e.message : "Speichern fehlgeschlagen."); return null; }
    finally { busy.current = false; setSaving(false); }
  };
  const version = (id: string) => data.partners.find((p) => p.id === id)?.version ?? -1;
  const value: RegisterState = {
    ...data, currentUser, role, registerFilter, setRegisterFilter,
    openRegister: (filter) => { setRegisterFilter(filter); onNavigate("rg-register"); }, selected: data.partners.find((p) => p.id === selectedId),
    open: (view, id) => { if (id) setSelectedId(id); onNavigate(view, id); },
    decide: async (id, decision, comment) => !!await run({ kind: "decide", id, version: version(id), decision, comment }),
    migrate: async (id, comment) => !!await run({ kind: "migrate", id, version: version(id), comment }),
    reclassify: async (id, list, ets, comment) => !!await run({ kind: "reclassify", id, version: version(id), list, ets, comment }),
    importList: async (listId) => !!await run({ kind: "importList", listId }),
    importUploadedList: async (name, fileName, entries) => !!await run({ kind: "importUploadedList", name, fileName, entries }),
    saveSanctionList: async (list) => !!await run({ kind: "saveSanctionList", ...list }),
    deleteSanctionList: async (id) => !!await run({ kind: "deleteSanctionList", id }),
    uploadAttachment: async (partnerId, step, file) => {
      const form = new FormData();
      form.set("partnerId", partnerId); form.set("step", step); form.set("file", file);
      return !!await runAction(() => uploadAttachmentAction(form));
    },
    removeAttachment: async (attachmentId) => !!await run({ kind: "removeAttachment", attachmentId }),
    completeStep: async (id, step, result) => !!await run({ kind: "complete", id, version: version(id), step, result }),
    removeListing: async (id, list, comment) => !!await run({ kind: "removeListing", id, version: version(id), list, comment }),
    addTenant: async (id, tenant) => !!await run({ kind: "addTenant", id, version: version(id), tenant }),
    removeTenant: async (id, tenantId) => !!await run({ kind: "removeTenant", id, version: version(id), tenantId }),
    confirmNotifications: async (customers) => !!await run({ kind: "confirmNotifications", customers }),
    addPartnerFromGts: async (bpId, tagIds, sanctionsLists, blockingStartsOn) => {
      const fresh = await run({ kind: "createFromGts", bpId, tagIds, sanctionsLists, blockingStartsOn });
      return fresh?.partners.find((p) => p.bpId === bpId)?.id;
    },
    createTag: async (name) => (await run({ kind: "createTag", name }))?.tags.find((tag) => tag.name === name.trim()),
    setTags: async (id, tagIds) => !!await run({ kind: "setTags", id, version: version(id), tagIds }),
    updateContact: async (contact) => !!await run({ kind: "contact", contact }),
    reset,
  };
  return <Ctx.Provider value={value}>
    {(saving || error) && <div className="rg-floating-status" role="status" aria-live="polite">
      {saving && <MessageStrip hideCloseButton>{t("Änderung wird gespeichert …")}</MessageStrip>}
      {error && <MessageStrip design="Negative" onClose={() => setError("")}>{t(error)}</MessageStrip>}
    </div>}
    {children}
  </Ctx.Provider>;
}
export function useRegister() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useRegister außerhalb des RegisterProvider");
  return ctx;
}
