import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { updateState } from "./store";
import { windowOpen } from "./timeline";
import type { Supplier } from "./types";
import type { EmailContent } from "./emails/render";

/**
 * WhatsApp Business Cloud API, called directly (no Twilio). Real sends need ZEKE_WHATSAPP_ENABLED=1,
 * WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID. Inside the 24-hour customer-service window a
 * free-form message goes out; outside it only the approved RFQ template may (WHATSAPP_RFQ_TEMPLATE).
 */

const GRAPH = "https://graph.facebook.com/v23.0";

const waToken = () => process.env.WHATSAPP_ACCESS_TOKEN?.trim();
const waPhoneId = () => process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
const waRfqTemplate = () => process.env.WHATSAPP_RFQ_TEMPLATE?.trim();
const waQuoteTemplate = () => process.env.WHATSAPP_QUOTE_TEMPLATE?.trim();

export function whatsappConfigured() {
  return process.env.ZEKE_WHATSAPP_ENABLED?.trim() === "1" && Boolean(waToken()) && Boolean(waPhoneId());
}

/** Digits only, as the Cloud API wants them: "+971 50 123 4567" → "971501234567". */
export function waNumber(phone: string) {
  return phone.replace(/[^\d]/g, "");
}

/** A usable WhatsApp number, not a demo placeholder or "not provided". */
export function isRealNumber(phone: string) {
  const digits = waNumber(phone);
  return !/[[\]]/.test(phone) && digits.length >= 8 && digits.length <= 15;
}

// The window rule lives with the other time rules, so the app can show it without importing this module.
export { windowOpen } from "./timeline";

/** Check Meta's X-Hub-Signature-256 over the raw body. */
export function verifyWhatsappSignature(rawBody: string, header: string | null, appSecret: string) {
  if (!header?.startsWith("sha256=")) return false;
  const expected = createHmac("sha256", appSecret).update(rawBody, "utf8").digest();
  const given = Buffer.from(header.slice(7), "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export interface WhatsappSend {
  to: string;
  simulated: boolean;
  providerMessageId?: string;
  /** "text" or "buttons" inside the window, "template" outside it. */
  kind?: "text" | "buttons" | "template";
}

/** What the message is about, so it can be laid out (header, buttons) rather than sent as one line. */
export interface WhatsappContext {
  companyName: string;
  content?: EmailContent;
}

/** Reply-button ids. A tap comes back as the button's title, filed like any other supplier reply. */
export const WA_BUTTONS = {
  sendQuote: { id: "zeke:send-quote", title: "Send my quote" },
  cantSupply: { id: "zeke:cant-supply", title: "Can't supply" },
  confirmOrder: { id: "zeke:confirm-order", title: "Confirm order" },
  question: { id: "zeke:question", title: "I have a question" },
} as const;

/**
 * Inside the 24-hour window: a quote request or PO goes out as an interactive message with a header,
 * the approved words in the body and reply buttons; anything else as plain text.
 */
export function freeFormBody(to: string, message: string, ctx?: WhatsappContext) {
  const c = ctx?.content;
  const footer = ctx ? `Zeke · purchasing for ${ctx.companyName}`.slice(0, 60) : undefined;
  if (c?.kind === "quote-request" || c?.kind === "purchase-order") {
    const isPo = c.kind === "purchase-order";
    const header = isPo ? `Purchase order ${c.poNumber}` : c.reminder ? "Reminder: quote request" : "Quote request";
    const buttons = isPo ? [WA_BUTTONS.confirmOrder, WA_BUTTONS.question] : [WA_BUTTONS.sendQuote, WA_BUTTONS.cantSupply];
    return {
      messaging_product: "whatsapp",
      to: waNumber(to),
      type: "interactive",
      interactive: {
        type: "button",
        header: { type: "text", text: header.slice(0, 60) },
        body: { text: message.slice(0, 1024) },
        ...(footer ? { footer: { text: footer } } : {}),
        action: { buttons: buttons.map((b) => ({ type: "reply", reply: { id: b.id, title: b.title } })) },
      },
    };
  }
  return { messaging_product: "whatsapp", to: waNumber(to), type: "text", text: { body: message, preview_url: false } };
}

/**
 * Outside the window: WHATSAPP_QUOTE_TEMPLATE (the structured one, with header and buttons) for quote
 * requests when it is set, else the plain WHATSAPP_RFQ_TEMPLATE.
 */
export function templateBody(to: string, message: string, ctx?: WhatsappContext) {
  const language = { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "en" };
  const c = ctx?.content;
  const quoteTemplate = waQuoteTemplate();
  if (quoteTemplate && c?.kind === "quote-request") {
    // Approved body: "*{{1}}* would like a quote for *{{2}}*, delivered by *{{3}}* to {{4}}. …"
    const text = (v: string) => ({ type: "text", text: v.replace(/\s+/g, " ").slice(0, 200) });
    return {
      messaging_product: "whatsapp",
      to: waNumber(to),
      type: "template",
      template: {
        name: quoteTemplate,
        language,
        components: [
          {
            type: "body",
            parameters: [text(ctx!.companyName), text(`${c.quantity} ${c.unit} of ${c.item}`), text(c.deliverBy), text(c.deliverTo ?? "our address")],
          },
        ],
      },
    };
  }
  return {
    messaging_product: "whatsapp",
    to: waNumber(to),
    type: "template",
    template: {
      name: waRfqTemplate(),
      language,
      // The approved template body: "Hello, this is Zeke for {{1}}. {{2}}"
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", text: ctx?.companyName ?? "our business" },
            { type: "text", text: message.replace(/\s+/g, " ").slice(0, 900) },
          ],
        },
      ],
    },
  };
}

interface WhatsappSendMeta {
  kind: string;
  windowOpen: boolean;
  templateName?: string;
  templateLanguage?: string;
}

async function graphGet(path: string, authHeader: string) {
  try {
    const response = await fetch(`${GRAPH}/${path}`, {
      headers: { authorization: authHeader },
      signal: AbortSignal.timeout(8_000),
    });
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return {
      status: response.status,
      ok: response.ok,
      wwwAuthenticate: response.headers.get("www-authenticate") ?? undefined,
      body,
    };
  } catch (error) {
    return {
      status: 0,
      ok: false,
      error: error instanceof Error ? error.name : "fetch_error",
      body: {} as Record<string, unknown>,
    };
  }
}

/** Read-only, secret-free Graph API diagnostics for troubleshooting WhatsApp Cloud API errors. */
export async function diagnoseWhatsapp() {
  const rawToken = process.env.WHATSAPP_ACCESS_TOKEN ?? "";
  const token = waToken() ?? "";
  const phoneId = waPhoneId() ?? "";
  const appSecret = process.env.WHATSAPP_APP_SECRET?.trim() ?? "";

  const tokenShape = {
    present: Boolean(token),
    length: token.length,
    startsWithEAA: token.startsWith("EAA"),
    hadLeadingOrTrailingWhitespace: rawToken !== token,
    hasInnerWhitespace: /\s/.test(token),
    hasQuotes: /^["']|["']$/.test(token),
    startsWithBearer: /^bearer\s/i.test(token),
  };

  const env = {
    enabled: process.env.ZEKE_WHATSAPP_ENABLED?.trim() ?? null,
    phoneId: phoneId || null,
    rfqTemplate: waRfqTemplate() ?? null,
    quoteTemplate: waQuoteTemplate() ?? null,
    templateLanguage: process.env.WHATSAPP_TEMPLATE_LANGUAGE?.trim() || "en",
    hasAppSecret: Boolean(appSecret),
  };

  if (!token) {
    return { tokenShape, env, error: "missing_token" };
  }

  const bearer = `Bearer ${token}`;
  const [app, me] = await Promise.all([
    graphGet("app?fields=id,name", bearer),
    graphGet("me?fields=id,name", bearer),
  ]);

  const appId = typeof app.body?.id === "string" ? app.body.id : undefined;
  const appAuth = appId && appSecret ? `Bearer ${appId}|${appSecret}` : bearer;
  const debugRes = await graphGet(`debug_token?input_token=${encodeURIComponent(token)}`, appAuth);

  const rawData =
    debugRes.body?.data && typeof debugRes.body.data === "object"
      ? (debugRes.body.data as Record<string, unknown>)
      : undefined;
  const safeDebugData = rawData
    ? {
        app_id: rawData.app_id,
        type: rawData.type,
        application: rawData.application,
        is_valid: rawData.is_valid,
        expires_at: rawData.expires_at,
        data_access_expires_at: rawData.data_access_expires_at,
        scopes: rawData.scopes,
        granular_scopes: rawData.granular_scopes,
        error: rawData.error,
      }
    : undefined;

  let phone = phoneId
    ? await graphGet(
        `${phoneId}?fields=id,display_phone_number,verified_name,status,account_mode,code_verification_status,quality_rating,platform_type,is_official_business_account,throughput`,
        bearer,
      )
    : undefined;
  if (phone && !phone.ok && phoneId) {
    phone = await graphGet(
      `${phoneId}?fields=id,display_phone_number,verified_name,account_mode,quality_rating`,
      bearer,
    );
  }

  const wabaIdSet = new Set<string>();
  const granularScopes = Array.isArray(rawData?.granular_scopes) ? rawData.granular_scopes : [];
  for (const entry of granularScopes) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as { scope?: unknown; target_ids?: unknown };
    if (typeof item.scope === "string" && item.scope.startsWith("whatsapp_business_") && Array.isArray(item.target_ids)) {
      for (const id of item.target_ids) {
        if (typeof id === "string" && id) wabaIdSet.add(id);
      }
    }
  }

  const meId = me.ok && typeof me.body?.id === "string" ? me.body.id : undefined;
  const assignedWabas = meId
    ? await graphGet(`${meId}/assigned_whatsapp_business_accounts?fields=id,name,account_review_status`, bearer)
    : undefined;
  if (assignedWabas?.ok && Array.isArray(assignedWabas.body?.data)) {
    for (const item of assignedWabas.body.data) {
      if (item && typeof item === "object" && typeof (item as { id?: unknown }).id === "string") {
        wabaIdSet.add((item as { id: string }).id);
      }
    }
  }

  const wabaIds = [...wabaIdSet].slice(0, 5);
  const wabas = await Promise.all(
    wabaIds.map(async (wabaId) => {
      const [waba, phoneNumbers, templates, subscribedApps] = await Promise.all([
        graphGet(`${wabaId}?fields=id,name,account_review_status`, bearer),
        graphGet(
          `${wabaId}/phone_numbers?fields=id,display_phone_number,verified_name,status,account_mode,code_verification_status`,
          bearer,
        ),
        graphGet(`${wabaId}/message_templates?fields=name,status,language,category&limit=25`, bearer),
        graphGet(`${wabaId}/subscribed_apps`, bearer),
      ]);
      return { wabaId, waba, phoneNumbers, templates, subscribedApps };
    }),
  );

  return {
    tokenShape,
    env,
    app,
    me,
    debugToken: {
      status: debugRes.status,
      ok: debugRes.ok,
      data: safeDebugData,
      error: debugRes.body?.error,
    },
    phone,
    assignedWabas,
    wabas,
  };
}

async function graph(path: string, body: unknown, meta?: WhatsappSendMeta) {
  const response = await fetch(`${GRAPH}/${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${waToken()}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const json = (await response.json().catch(() => ({}))) as {
    messages?: { id: string }[];
    error?: { message?: string; code?: number; error_subcode?: number; error_user_msg?: string; error_data?: { details?: string } };
  };
  if (!response.ok) {
    console.error("[zeke:whatsapp] Graph API error", {
      status: response.status,
      path,
      wwwAuthenticate: response.headers.get("www-authenticate"),
      meta,
      error: json.error,
    });
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      console.error(
        "[zeke:whatsapp] diagnostics",
        JSON.stringify(await diagnoseWhatsapp().catch((e) => ({ diagError: String(e) }))),
      );
    }
    const err = json.error;
    const codePart = err?.code !== undefined ? ` [code ${err.code}${err.error_subcode ? `/${err.error_subcode}` : ""}]` : "";
    const detailPart = err?.error_user_msg ?? err?.error_data?.details;
    const detail = detailPart ? `: ${detailPart}` : "";
    throw new Error(`WhatsApp send failed (${response.status})${codePart}: ${err?.message ?? "unknown error"}${detail}`);
  }
  return json.messages?.[0]?.id;
}

/**
 * Send one message to a supplier. The Cloud API has no idempotency key, so the message digest is
 * reserved in state first: a retried tool call finds it and does not send again.
 */
export async function sendWhatsapp(
  supplier: Supplier,
  message: string,
  ctx?: WhatsappContext,
): Promise<WhatsappSend> {
  const to = supplier.phone;
  if (!whatsappConfigured() || !isRealNumber(to)) return { to, simulated: true };

  const open = windowOpen(supplier);
  const templateName = waRfqTemplate() || (ctx?.content?.kind === "quote-request" ? waQuoteTemplate() : undefined);
  if (!open && !templateName) {
    throw new Error(`${supplier.name} hasn't messaged Zeke in the last 24 hours and no approved RFQ template is set (WHATSAPP_RFQ_TEMPLATE). Use email instead.`);
  }

  const digest = createHash("sha256").update(`whatsapp:${waNumber(to)}:${message}`).digest("hex").slice(0, 32);
  const fresh = await updateState((state) => {
    state.whatsappSent ??= {};
    if (state.whatsappSent[digest]) return false;
    state.whatsappSent[digest] = { at: new Date().toISOString() };
    return true;
  });
  if (!fresh) return { to, simulated: false, kind: open ? "text" : "template" };

  const body = open ? freeFormBody(to, message, ctx) : templateBody(to, message, ctx);
  const kind: WhatsappSend["kind"] = open ? (body.type === "interactive" ? "buttons" : "text") : "template";
  const meta: WhatsappSendMeta = {
    kind,
    windowOpen: open,
    templateName: open ? undefined : (body as { template?: { name?: string } }).template?.name,
    templateLanguage: open ? undefined : (body as { template?: { language?: { code?: string } } }).template?.language?.code,
  };

  try {
    const providerMessageId = await graph(`${waPhoneId()}/messages`, body, meta);
    await updateState((state) => {
      if (state.whatsappSent?.[digest]) state.whatsappSent[digest].providerMessageId = providerMessageId;
    });
    return { to, simulated: false, providerMessageId, kind };
  } catch (error) {
    // Free the reservation so a deliberate retry can send; Meta rejected this one.
    await updateState((state) => {
      if (state.whatsappSent) delete state.whatsappSent[digest];
    });
    throw error;
  }
}

/** Download a document or image a supplier sent, through the Graph media endpoint. */
export async function downloadWhatsappMedia(mediaId: string): Promise<{ bytes: Uint8Array; mimeType?: string } | undefined> {
  const token = waToken();
  if (!token) return undefined;
  const meta = await fetch(`${GRAPH}/${encodeURIComponent(mediaId)}`, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  if (!meta.ok) return undefined;
  const { url, mime_type } = (await meta.json()) as { url?: string; mime_type?: string };
  if (!url?.startsWith("https://")) return undefined;
  const file = await fetch(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  if (!file.ok) return undefined;
  return { bytes: new Uint8Array(await file.arrayBuffer()), mimeType: mime_type };
}

let displayNumberCache: { value?: string; at: number } | undefined;

/**
 * The number Meta registered for Zeke (what suppliers see in WhatsApp), read from the Cloud API and
 * cached for an hour. Undefined when WhatsApp isn't connected or the lookup fails.
 */
export async function whatsappDisplayNumber(): Promise<string | undefined> {
  // Needs only the credentials, not the send switch: the number is Zeke's whether or not sending is on.
  const token = waToken();
  const phoneId = waPhoneId();
  if (!token || !phoneId) return undefined;
  if (displayNumberCache && Date.now() - displayNumberCache.at < 60 * 60 * 1000) return displayNumberCache.value;
  try {
    const response = await fetch(`${GRAPH}/${phoneId}?fields=display_phone_number`, {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3_000),
    });
    const json = (await response.json().catch(() => ({}))) as { display_phone_number?: string };
    displayNumberCache = { value: response.ok ? json.display_phone_number : undefined, at: Date.now() };
  } catch {
    displayNumberCache = { value: undefined, at: Date.now() };
  }
  return displayNumberCache.value;
}
