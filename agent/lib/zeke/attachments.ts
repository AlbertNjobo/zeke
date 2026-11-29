import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import type { AttachmentRef } from "./types";

/**
 * Supplier files (quote PDFs, sheets, photos). Stored once per checksum, so the id is the SHA-256.
 * With BLOB_READ_WRITE_TOKEN set they live in a private Vercel Blob store; otherwise in .zeke/attachments
 * so `eve dev` and evals stay self-contained. File contents are untrusted supplier data.
 */

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

const BY_EXTENSION: Record<string, string> = Object.fromEntries(Object.entries(ALLOWED).map(([mime, ext]) => [ext, mime]));

/** Decide the real type from the bytes first, then the declared type, then the extension. */
export function detectMimeType(bytes: Uint8Array, declared?: string, filename?: string): string | undefined {
  const head = Buffer.from(bytes.subarray(0, 8));
  if (head.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (head[0] === 0x89 && head.subarray(1, 4).toString("latin1") === "PNG") return "image/png";
  if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
  if (head.subarray(0, 4).toString("latin1") === "RIFF") return "image/webp";
  // XLSX is a zip; trust the declared type or extension only when the bytes are a zip.
  const isZip = head[0] === 0x50 && head[1] === 0x4b;
  const ext = filename?.split(".").pop()?.toLowerCase();
  const claimed = (declared && ALLOWED[declared.split(";")[0].trim()] ? declared.split(";")[0].trim() : undefined) ?? (ext ? BY_EXTENSION[ext] : undefined);
  if (isZip) return claimed === ALLOWED.xlsx || ext === "xlsx" ? BY_EXTENSION.xlsx : undefined;
  if (claimed === "text/csv") return claimed;
  return undefined;
}

function blobEnabled() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

function localDir() {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, "agent", "agent.ts"))) break;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.env.ZEKE_ATTACHMENT_DIR ? resolve(process.env.ZEKE_ATTACHMENT_DIR) : join(dir, ".zeke", "attachments");
}

const isId = (id: string) => /^[a-f0-9]{64}$/.test(id);

/** Store one file. Refuses unknown types and anything over 20 MB. Same bytes, same id. */
export async function storeAttachment(file: { bytes: Uint8Array; filename: string; mimeType?: string }): Promise<AttachmentRef> {
  if (file.bytes.byteLength > MAX_ATTACHMENT_BYTES) throw new Error(`${file.filename} is over the 20 MB attachment limit.`);
  const mimeType = detectMimeType(file.bytes, file.mimeType, file.filename);
  if (!mimeType) throw new Error(`${file.filename} is not a PDF, image, CSV or XLSX file.`);
  const id = createHash("sha256").update(file.bytes).digest("hex");
  const ref: AttachmentRef = { id, filename: file.filename, mimeType, size: file.bytes.byteLength };

  if (blobEnabled()) {
    const { put } = await import("@vercel/blob");
    await put(`attachments/${id}`, Buffer.from(file.bytes), {
      access: "private",
      contentType: mimeType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
  } else {
    const dir = localDir();
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, id), file.bytes);
  }
  return ref;
}

/** Read a stored file's bytes, or undefined when there is no such file. */
export async function loadAttachment(id: string): Promise<Uint8Array | undefined> {
  if (!isId(id)) return undefined;
  if (blobEnabled()) {
    const { get } = await import("@vercel/blob");
    const result = await get(`attachments/${id}`, { access: "private" });
    if (!result || !("stream" in result) || !result.stream) return undefined;
    return new Uint8Array(await new Response(result.stream as ReadableStream).arrayBuffer());
  }
  try {
    return new Uint8Array(await readFile(join(localDir(), id)));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}
