import { loadAttachment } from "@zeke/attachments";
import { readState } from "@zeke/store";
import type { AttachmentRef } from "@zeke/types";

export const dynamic = "force-dynamic";

/**
 * Serves a supplier file filed on a purchase thread, so the buyer can check a parsed quote against
 * its source. Only ids that appear on a thread are served, always as a download with no sniffing,
 * because the file is untrusted supplier content.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await readState();
  const ref = state.restocks
    .flatMap((r) => r.inbound.flatMap((m) => m.attachments ?? []))
    .find((a): a is AttachmentRef => a.id === id && "mimeType" in a);
  if (!ref) return new Response("Not found", { status: 404 });
  const bytes = await loadAttachment(id);
  if (!bytes) return new Response("Not found", { status: 404 });
  const inline = ref.mimeType === "application/pdf" || ref.mimeType.startsWith("image/");
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": ref.mimeType,
      "content-length": String(bytes.byteLength),
      "content-disposition": `${inline ? "inline" : "attachment"}; filename="${ref.filename.replace(/["\r\n]/g, "")}"`,
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cache-control": "private, max-age=300",
    },
  });
}
