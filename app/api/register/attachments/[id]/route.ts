import { headers } from "next/headers";
import { auth } from "../../../../../lib/auth";
import { readAttachment } from "../../../../../lib/register/repository";

/** Nachweis herunterladen. Nur für angemeldete Nutzer, immer als Download (nie im Browser ausgeführt). */
export async function GET(_request: Request, ctx: RouteContext<"/api/register/attachments/[id]">) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return new Response("Nicht angemeldet", { status: 401 });
  const { id } = await ctx.params;
  const attachment = await readAttachment(id);
  if (!attachment) return new Response("Nicht gefunden", { status: 404 });
  const ascii = attachment.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return new Response(new Uint8Array(attachment.data), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(attachment.fileName)}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
