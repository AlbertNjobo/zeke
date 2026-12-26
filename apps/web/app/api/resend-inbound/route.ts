import { Resend } from "resend";
import { appendAudit } from "@zeke/audit";
import { MAX_ATTACHMENT_BYTES, storeAttachment } from "@zeke/attachments";
import { fileInboundMessage, matchOpenRestock } from "@zeke/inbound";
import type { AttachmentRef } from "@zeke/types";
import { readState, updateState } from "@zeke/store";
import { supplierNotice } from "@zeke/supplier-notice";
import { tellZeke } from "@/lib/zeke/agent-client";

export const dynamic = "force-dynamic";

function senderAddress(from: string) {
  const match = from.match(/<([^<>]+)>\s*$/);
  return (match ? match[1] : from).trim().toLowerCase();
}

function allowedSenders() {
  return (process.env.ALLOWED_SENDERS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** Resend POSTs here. Only verified, allowlisted supplier replies are filed as untrusted data. */
export async function POST(request: Request) {
  const secret = process.env.RESEND_WEBHOOK_SECRET;
  if (!process.env.RESEND_API_KEY || !secret) {
    console.error("[zeke] inbound email is not configured: missing RESEND_API_KEY or RESEND_WEBHOOK_SECRET");
    return new Response("Not configured", { status: 503 });
  }

  const payload = await request.text(); // raw body is required for signature verification
  const resend = new Resend(process.env.RESEND_API_KEY);
  let event;
  try {
    event = resend.webhooks.verify({
      payload,
      headers: {
        id: request.headers.get("svix-id") ?? "",
        timestamp: request.headers.get("svix-timestamp") ?? "",
        signature: request.headers.get("svix-signature") ?? "",
      },
      webhookSecret: secret,
    });
  } catch {
    console.warn("[zeke] rejected inbound email: invalid Svix signature (check RESEND_WEBHOOK_SECRET)");
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.type !== "email.received") return new Response("OK", { status: 200 });

  const from = senderAddress(event.data.from);
  const allowlist = allowedSenders();
  if (allowlist.length === 0 || !allowlist.includes(from)) {
    console.warn(`[zeke] rejected inbound email from ${from}: not on ALLOWED_SENDERS`);
    await updateState((s) => {
      appendAudit(s, {
        actor: "system",
        action: "Rejected inbound email",
        detail: `Sender ${from} is not on the supplier allowlist. Nothing was filed.`,
      });
    });
    return new Response("OK", { status: 200 }); // acknowledge so Resend does not retry
  }

  const { data: email, error } = await resend.emails.receiving.get(event.data.email_id);
  if (error || !email) {
    console.error("[zeke] could not read inbound email", error?.message);
    return new Response("Error", { status: 500 }); // Resend retries
  }

  const state = await readState();
  const supplier = state.suppliers.find((s) => s.email.toLowerCase() === from);
  const restock = matchOpenRestock(state, { providerId: event.data.email_id, supplierId: supplier?.id, subject: event.data.subject });

  if (!restock) {
    console.warn(`[zeke] inbound email from ${from} matched no open restock`);
    return new Response("OK", { status: 200 });
  }

  const alreadyFiled = restock.inbound.some((m) => m.providerId === event.data.email_id);
  if (!alreadyFiled) {
    // Resend's download links expire, so keep the bytes now. A file we can't fetch or don't accept is
    // noted by name only; the reply is still filed.
    const attachments: (AttachmentRef | { filename: string })[] = await Promise.all(
      (email.attachments ?? []).slice(0, 10).map(async (a) => {
        const filename = a.filename ?? "attachment";
        try {
          const { data, error } = await resend.emails.receiving.attachments.get({ emailId: event.data.email_id, id: a.id });
          const url = !error && data?.download_url?.startsWith("https://") ? data.download_url : undefined;
          if (!url) return { filename };
          const response = await fetch(url);
          if (!response.ok) return { filename };
          if (Number(response.headers.get("content-length") ?? 0) > MAX_ATTACHMENT_BYTES) return { filename };
          const bytes = new Uint8Array(await response.arrayBuffer());
          return await storeAttachment({ bytes, filename, mimeType: response.headers.get("content-type") ?? undefined });
        } catch (error) {
          console.warn(`[zeke] could not store attachment ${filename}`, error);
          return { filename };
        }
      }),
    );
    const stored = attachments.some((a) => "id" in a);
    await updateState((s) => {
      const r = s.restocks.find((x) => x.id === restock.id);
      if (!r || r.inbound.some((m) => m.providerId === event.data.email_id)) return;
      fileInboundMessage(s, r, {
        channel: "email",
        from: event.data.from,
        text: email.text ?? email.html ?? "",
        subject: email.subject ?? event.data.subject,
        providerId: event.data.email_id,
        attachment: attachments.map((a) => a.filename).join(", ") || undefined,
        attachments,
      });
    });
    await tellZeke(
      restock.id,
      supplierNotice(`A supplier email from ${from} was filed on restock ${restock.id}${stored ? " with a stored attachment" : ""}. Read it with get_restock; send each attachment to parse_quote before you record the quote.`),
    );
  }

  return new Response("OK", { status: 200 });
}
