/**
 * Model ids in one place. The target for everything is Gemini 3.8 Flash (PDF input, Google Search
 * grounding), which needs AI Gateway credits on the team. Until those are added, the agents that can
 * run on the free tier do; parse_quote always needs Gemini because it reads PDFs.
 */
export const GEMINI = "google/gemini-3.8-flash";
export const FREE_TIER = "tencent/hy4-flash";

/** Flip to GEMINI once the AI Gateway team has credits. */
export const DEFAULT_MODEL: string = FREE_TIER;
