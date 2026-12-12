import { readState } from "@zeke/store";
import OpenAI from "openai";

export const dynamic = "force-dynamic";

const MAX_BYTES = 10 * 1024 * 1024;

function cleanAsciiLines(buf: Buffer): string {
  const raw = buf.toString("latin1");
  // Extract readable runs of ASCII text (works for TXT/CSV and uncompressed PDF text segments)
  const matches = raw.match(/[A-Za-z0-9][A-Za-z0-9 .,:/()%-]{3,}/g) ?? [];
  return matches.slice(0, 80).join(" ").replace(/\s+/g, " ").trim().slice(0, 2500);
}

function deterministicFallback(filename: string, textSnippet: string, currency: string) {
  const cleanName = filename
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b(quote|invoice|rfq|po|gm|scan|img|doc)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  const amountMatch = /\b(?:AED|USD|EUR|GBP)\s*([\d,]+(?:\.\d{1,2})?)/i.exec(textSnippet);
  const qtyMatch = /\b(\d{1,5})\s*(boxes?|cartons?|cases?|packs?|units?|pcs|pieces?|litres?|liters?|kg|rolls?)\b/i.exec(
    textSnippet,
  );

  const itemHint = cleanName && cleanName.length >= 3 ? cleanName : "items from uploaded document";
  const qtyText = qtyMatch ? `${qtyMatch[1]} ${qtyMatch[2]} of ` : "";
  const budgetText = amountMatch ? ` (reference price around ${currency} ${amountMatch[1]})` : "";

  const prompt = `Please start a purchase request for ${qtyText}${itemHint} based on uploaded file "${filename}"${budgetText}.`;
  return { need: itemHint, prompt };
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "Upload a valid file via multipart/form-data." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "No file uploaded." }, { status: 400 });
  }
  if (file.size === 0) {
    return Response.json({ error: "Uploaded file is empty." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "File must be under 10 MB." }, { status: 400 });
  }

  const state = await readState();
  const buf = Buffer.from(await file.arrayBuffer());
  const mime = file.type || "application/octet-stream";
  const isImage = mime.startsWith("image/");
  const isText = mime.startsWith("text/") || /\.(txt|csv|json|md)$/i.test(file.name);
  const textSnippet = isText ? buf.toString("utf8").slice(0, 4000) : cleanAsciiLines(buf);

  const geminiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const thesysKey = process.env.THESYS_API_KEY;

  if (geminiKey || thesysKey) {
    try {
      const client = geminiKey
        ? new OpenAI({ apiKey: geminiKey, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/" })
        : new OpenAI({ apiKey: thesysKey, baseURL: "https://api.thesys.dev/v1" });
      const model = geminiKey ? "gemini-2.5-flash" : process.env.OPENUI_MODEL ?? "google/gemini-4-neon-free";

      const userParts: OpenAI.Chat.Completions.ChatCompletionContentPart[] = [
        {
          type: "text",
          text: `Filename: ${file.name}\nCompany currency: ${state.company.currency}\n${
            textSnippet ? `Extracted text:\n${textSnippet}` : "No plain text found; inspect image if attached."
          }`,
        },
      ];

      if (isImage) {
        userParts.push({
          type: "image_url",
          image_url: { url: `data:${mime};base64,${buf.toString("base64")}` },
        });
      }

      const completion = await client.chat.completions.create({
        model,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You extract procurement intake details from uploaded quotes, invoices, or product images. " +
              'Return strict JSON with keys `need` (short item name) and `prompt` (a clear 1-2 sentence buying request starting with "Please source ..." including quantity, unit, specs, and target budget if visible).',
          },
          { role: "user", content: userParts },
        ],
      });

      const raw = completion.choices[0]?.message?.content;
      if (raw) {
        const parsed = JSON.parse(raw) as { need?: string; prompt?: string };
        if (typeof parsed.prompt === "string" && parsed.prompt.trim()) {
          return Response.json({
            ok: true,
            filename: file.name,
            need: parsed.need?.trim() || file.name,
            prompt: parsed.prompt.trim(),
          });
        }
      }
    } catch {
      // Fall through cleanly to deterministic extractor
    }
  }

  const fb = deterministicFallback(file.name, textSnippet, state.company.currency);
  return Response.json({
    ok: true,
    filename: file.name,
    need: fb.need,
    prompt: fb.prompt,
  });
}
