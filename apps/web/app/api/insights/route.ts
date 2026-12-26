import { generateSystemPrompt, type LibrarySpec } from "@openuidev/lang-core";
import { poTotals } from "@zeke/logic";
import { readState } from "@zeke/store";
import { aiProvider } from "@/lib/zeke/ai";
import { promptOptions } from "@/lib/openui-prompt-options";
import { spendSummary } from "@/lib/zeke/spend";
import librarySpec from "@/lib/openui.spec.json";

export const dynamic = "force-dynamic";
// Insight views can take a minute or more to stream from the model.
export const maxDuration = 300;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function buildLiveProcurementContext(state: Awaited<ReturnType<typeof readState>>) {
  const vatRate = state.company.vatRate;
  const trackedStock = state.items
    .filter((i) => i.tracked !== false)
    .map((i) => ({
      name: i.name,
      sku: i.sku,
      onHand: i.onHand,
      reorderPoint: i.reorderPoint,
      capacity: i.capacity,
      dailyUse: i.dailyUse,
      daysLeft: i.dailyUse > 0 ? Math.round((i.onHand / i.dailyUse) * 10) / 10 : null,
      unit: i.unit,
      low: i.onHand < i.reorderPoint,
      lastUnitPrice: i.lastUnitPrice,
    }));

  const purchases = state.restocks.map((r) => {
    const item = state.items.find((i) => i.id === r.itemId);
    const poTotal = r.po ? poTotals(r.po, vatRate).total : null;
    return {
      id: r.id,
      item: r.request?.need ?? item?.name ?? r.itemId,
      origin: r.origin ?? "stock",
      status: r.status,
      quantity: r.quantity,
      unit: r.request?.unit ?? item?.unit ?? "units",
      deadline: r.deadline,
      estimateInclVat: r.estimate,
      poNumber: r.po?.number ?? null,
      poTotalInclVat: poTotal,
      blockedOverCap: r.status === "blocked" ? r.block?.total ?? null : null,
      quotes: r.quotes.map((q) => {
        const sup = state.suppliers.find((s) => s.id === q.supplierId);
        return {
          supplier: sup?.name ?? q.supplierId,
          channel: q.channel,
          perUnit: q.perUnit,
          totalInclVat: Math.round(q.perUnit * r.quantity * (1 + vatRate) * 100) / 100,
          delivery: q.deliveryLabel,
          meetsDeadline: q.meetsDeadline,
        };
      }),
    };
  });

  const suppliers = state.suppliers.map((s) => ({
    name: s.name,
    approved: s.approved,
    preferredChannel: s.preferredChannel,
    ordersThisYear: s.ordersThisYear,
    onTime: s.onTime,
    repliesIn: s.repliesIn,
    categories: s.categories,
  }));

  return JSON.stringify(
    {
      company: {
        name: state.company.name,
        currency: state.company.currency,
        vatRatePercent: Math.round(vatRate * 100),
        perOrderSpendLimit: state.company.orderLimit,
      },
      trackedStock,
      purchases,
      suppliers,
    },
    null,
    2,
  );
}

function consoleHintForType(type?: string): string {
  if (!type) return "";
  if (type === "limit_exceeded") return " Check Limits (https://console.thesys.dev/limits), Plans (https://console.thesys.dev/plans), or Credits (https://console.thesys.dev/credits).";
  if (type === "promotion_blocked") return " Wait for the reset or switch to a paid model / BYOK at https://console.thesys.dev/byok.";
  if (type === "insufficient_balance" || type === "org_blocked" || type === "org_inactive" || type === "enrollment_incomplete") {
    return " Manage billing and credits at https://console.thesys.dev/credits.";
  }
  if (type === "invalid_api_key" || type === "authentication_error" || type === "permission_error") {
    return " Create or update THESYS_API_KEY at https://console.thesys.dev/keys or run `npx @openuidev/cli@latest generate-api-key`.";
  }
  if (type.startsWith("byok_")) return " Check your provider key at https://console.thesys.dev/byok.";
  return "";
}

export async function POST(request: Request) {
  const ai = aiProvider();
  if (!ai) {
    return Response.json(
      {
        error:
          "No AI key is set on the server. Add GOOGLE_GENERATIVE_AI_API_KEY or THESYS_API_KEY.",
      },
      { status: 503 },
    );
  }

  let body: { messages?: ChatMessage[] };
  try {
    body = (await request.json()) as { messages?: ChatMessage[] };
  } catch {
    return Response.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const messages = (body.messages ?? [])
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim().length > 0)
    .slice(-12);

  if (messages.length === 0) {
    return Response.json({ error: "Ask a question to generate an insight." }, { status: 400 });
  }

  const state = await readState();
  const snapshot = buildLiveProcurementContext(state);

  const instructions = [
    `You are Zeke Insights, an interactive procurement analytics interface for ${state.company.name}.`,
    "Render rich, clear OpenUI dashboards with charts, KPI cards, comparison tables, callouts, and actionable follow-up buttons.",
    "Ground every number strictly in the live procurement snapshot below. Never fabricate suppliers, prices, or orders.",
    "Spend means orders already sent. Use exactly these totals for it, incl. VAT, and never count a quote or an unsent order as spend. Label anything else as quoted or open:",
    JSON.stringify(spendSummary(state)),
    "Live procurement snapshot (JSON):",
    snapshot,
  ].join("\n\n");

  const library = librarySpec as unknown as LibrarySpec;
  // `instructions` only exists in the gateway's prompt. Everywhere else it is dropped without a
  // warning, and the model then makes figures up, so the snapshot is added by hand.
  const systemPrompt = ai.gateway
    ? generateSystemPrompt({ cloud: true, library, promptOptions, instructions })
    : `${generateSystemPrompt({ library, promptOptions })}\n\n${instructions}`;

  try {
    const completion = await ai.client.chat.completions.create({
      model: ai.model,
      messages: [
        { role: "system", content: systemPrompt },
        ...messages,
      ],
      stream: true,
    });

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of completion) {
            const delta = chunk.choices[0]?.delta?.content;
            if (delta) controller.enqueue(encoder.encode(delta));
          }
          controller.close();
        } catch (err) {
          controller.error(err);
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  } catch (error) {
    const apiErr = error as { status?: number; error?: { type?: string; message?: string }; message?: string };
    const type = apiErr?.error?.type;
    const rawMessage = apiErr?.error?.message ?? apiErr?.message ?? "The AI request failed.";
    const hint = ai.gateway ? consoleHintForType(type) : "";
    return Response.json(
      { error: `${rawMessage}${hint}`, type },
      { status: apiErr?.status && apiErr.status >= 400 ? apiErr.status : 502 },
    );
  }
}
