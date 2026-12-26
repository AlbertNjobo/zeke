import OpenAI from "openai";

/** The provider the web app's own AI routes call. */
export interface AiProvider {
  client: OpenAI;
  model: string;
  /** Thesys's gateway repairs OpenUI as it streams; Google returns it as written. */
  gateway: boolean;
}

export function hasAiProvider(): boolean {
  return Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.THESYS_API_KEY);
}

/**
 * Google first, like Zeke's chat (`agent/lib/zeke/models.ts`): it runs on our own key, while the
 * OpenUI Gateway's free models can be switched off for the account. The gateway is the fallback.
 */
export function aiProvider(): AiProvider | undefined {
  const google = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  if (google) {
    return {
      client: new OpenAI({ apiKey: google, baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/" }),
      model: process.env.ZEKE_GEMINI_MODEL ?? "gemini-3.5-flash-lite",
      gateway: false,
    };
  }
  const thesys = process.env.THESYS_API_KEY;
  if (thesys) {
    return {
      client: new OpenAI({ apiKey: thesys, baseURL: "https://api.thesys.dev/v1" }),
      model: process.env.OPENUI_MODEL ?? "google/gemini-4-neon-free",
      gateway: true,
    };
  }
  return undefined;
}
