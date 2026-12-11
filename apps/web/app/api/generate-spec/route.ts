import { readState } from "@zeke/store";
import { relevantPlaybook } from "@zeke/playbook";
import OpenAI from "openai";

export const dynamic = "force-dynamic";

interface GeneratedSpec {
  unit?: string;
  spec: string;
  mustHaves: string[];
}

function fallbackSpec(need: string, unit?: string): GeneratedSpec {
  const lower = need.toLowerCase();
  if (/glove|nitrile|latex/.test(lower)) {
    return {
      unit: unit || "boxes",
      spec: `${need.trim()} — powder-free, medical examination grade (AQL 1.5, EN 455 / ASTM D6319), textured fingertips, 100 pcs per box, minimum 18-month shelf life.`,
      mustHaves: [
        "CE / ISO 13485 medical-grade compliance certificate",
        "Minimum 18 months remaining shelf life on delivery",
        "Complete delivery in one shipment (no partial backorders)",
      ],
    };
  }
  if (/saniti[sz]er|alcohol|disinfect|antiseptic/.test(lower)) {
    return {
      unit: unit || "litres",
      spec: `${need.trim()} — 70%+ medical-grade alcohol/antiseptic formulation, sealed tamper-evident containers, SDS & batch expiry clearly labelled.`,
      mustHaves: [
        "Safety Data Sheet (SDS) and batch expiry certificate",
        "Tamper-evident sealed packaging",
        "Delivery before deadline with tax invoice",
      ],
    };
  }
  if (/container|box|cup|bag|packaging|napkin|paper/.test(lower)) {
    return {
      unit: unit || "pieces",
      spec: `${need.trim()} — food-safe commercial grade, leak-resistant construction, stackable packaging suitable for daily operations.`,
      mustHaves: [
        "Food-contact safety certification",
        "Consistent sizing and undamaged carton packaging",
        "Full quantity delivered on schedule",
      ],
    };
  }
  return {
    unit: unit || "units",
    spec: `${need.trim()} — commercial-grade quality matching standard clinic/business specifications, clearly labelled with batch/warranty details and delivered ready for immediate use.`,
    mustHaves: [
      "Itemised tax invoice with clear unit pricing and VAT",
      "Confirmed delivery date meeting the requested deadline",
      "Standard supplier warranty / return policy for defective units",
    ],
  };
}

export async function POST(request: Request) {
  let body: { need?: string; quantity?: number; unit?: string };
  try {
    body = (await request.json()) as { need?: string; quantity?: number; unit?: string };
  } catch {
    return Response.json({ error: "Invalid request body." }, { status: 400 });
  }

  const need = body.need?.trim();
  if (!need) {
    return Response.json({ error: "Enter what you need first." }, { status: 400 });
  }

  const state = await readState();
  const playbook = relevantPlaybook(state, { itemName: need, limit: 3 });

  const thesysKey = process.env.THESYS_API_KEY;
  const geminiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (thesysKey || geminiKey) {
    try {
      const client = thesysKey
        ? new OpenAI({ apiKey: thesysKey, baseURL: "https://api.thesys.dev/v1" })
        : new OpenAI({ apiKey: geminiKey, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/" });
      const model = thesysKey
        ? process.env.OPENUI_MODEL ?? "google/gemini-4-neon-free"
        : "gemini-2.5-flash";

      const playbookNote = playbook.length
        ? `\nCompany playbook rules to respect:\n${playbook.map((l) => `- ${l.rule}`).join("\n")}`
        : "";

      const completion = await client.chat.completions.create({
        model,
        temperature: 0.3,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You are Zeke, a procurement specialist. Given a buyer's short item need, return strict JSON with keys: " +
              '`unit` (short plural unit like "boxes", "litres", "pieces"), ' +
              "`spec` (one concise, supplier-ready paragraph of 1-2 sentences with key technical/quality details), and " +
              "`mustHaves` (array of 3 concise, verifiable supplier requirements).",
          },
          {
            role: "user",
            content: `Company: ${state.company.name} (${state.company.deliveryAddress})\nItem needed: ${need}${body.quantity ? `\nQuantity: ${body.quantity}` : ""}${body.unit ? `\nUnit: ${body.unit}` : ""}${playbookNote}`,
          },
        ],
      });

      const raw = completion.choices[0]?.message?.content;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<GeneratedSpec>;
        if (typeof parsed.spec === "string" && parsed.spec.trim()) {
          return Response.json({
            unit: typeof parsed.unit === "string" && parsed.unit.trim() ? parsed.unit.trim() : body.unit || "units",
            spec: parsed.spec.trim(),
            mustHaves: Array.isArray(parsed.mustHaves)
              ? parsed.mustHaves.map(String).map((s) => s.trim()).filter(Boolean).slice(0, 5)
              : [],
            source: "ai",
          });
        }
      }
    } catch {
      // Fall through cleanly to deterministic procurement spec template
    }
  }

  return Response.json({ ...fallbackSpec(need, body.unit), source: "template" });
}
