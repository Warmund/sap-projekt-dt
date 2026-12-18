"use server";
import { headers } from "next/headers";
import { canCompleteStep, canEditWorkspace, canMutateRegister, workspaceRole } from "../../lib/roles";
import { db } from "../../lib/db";
import { auth } from "../../lib/auth";
import { addAttachment, changeRegister, lookupGtsPartner, MAX_ATTACHMENT_BYTES, readRegister, RegisterError, type RegisterCommand } from "../../lib/register/repository";

async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers(), query: { disableCookieCache: true } });
  if (!session) throw new RegisterError("Bitte erneut anmelden.");
  return session.user;
}

export async function loadRegister() {
  await requireUser();
  return readRegister();
}

export async function listWorkspaceUsers() {
  await requireUser();
  return db.user.findMany({
    select: { id: true, name: true, email: true, username: true, role: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

export async function loadGtsDraft(bpId: string) {
  try {
    const user = await requireUser();
    if (!canEditWorkspace(workspaceRole(user.role))) throw new RegisterError("Deine Gruppe hat keine Berechtigung für diese Aktion.");
    return { data: await lookupGtsPartner(bpId) };
  } catch (error) {
    return { error: error instanceof RegisterError ? error.message : "GTS-Daten konnten nicht geladen werden. Bitte versuche es erneut." };
  }
}

export async function mutateRegister(command: RegisterCommand) {
  try {
    const user = await requireUser();
    if (command?.kind === "create" || !canMutateRegister(workspaceRole(user.role), command)) {
      throw new RegisterError("Deine Gruppe hat keine Berechtigung für diese Aktion.");
    }
    await changeRegister(command, { id: user.id, name: user.name });
    return { data: await readRegister() };
  } catch (error) {
    const message = error instanceof RegisterError
      ? error.message : "Speichern fehlgeschlagen. Bitte neu laden und erneut versuchen.";
    return { error: message };
  }
}

/** Nachweis zu einem Sperrschritt hochladen. Darf, wer den Schritt bestätigen darf. */
export async function uploadAttachment(form: FormData) {
  try {
    const user = await requireUser();
    const step = form.get("step");
    const file = form.get("file");
    const partnerId = form.get("partnerId");
    if (!canCompleteStep(workspaceRole(user.role), step)) throw new RegisterError("Deine Gruppe hat keine Berechtigung für diese Aktion.");
    if (typeof step !== "string" || typeof partnerId !== "string" || !(file instanceof File)) throw new RegisterError("Bitte eine Datei auswählen.");
    if (file.size > MAX_ATTACHMENT_BYTES) throw new RegisterError("Die Datei ist zu groß (höchstens 3 MB).");
    await addAttachment({ partnerId, step, fileName: file.name, mimeType: file.type, data: new Uint8Array(await file.arrayBuffer()) }, { id: user.id, name: user.name });
    return { data: await readRegister() };
  } catch (error) {
    return { error: error instanceof RegisterError ? error.message : "Hochladen fehlgeschlagen. Bitte neu laden und erneut versuchen." };
  }
}
