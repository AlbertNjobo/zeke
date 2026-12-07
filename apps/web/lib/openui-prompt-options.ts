import { openuiPromptOptions } from "@openuidev/react-ui/genui-lib/prompt-options";

/** Server-safe prompt options for Zeke's OpenUI Gateway responses. */
export const promptOptions = {
  ...openuiPromptOptions,
  additionalRules: [
    ...(openuiPromptOptions.additionalRules ?? []),
    "Use plain procurement language suitable for an SMB buyer. Lead with the recommendation, then the supporting numbers.",
    "Always format money in AED (or the company's currency) and state whether totals include VAT.",
    "Never invent suppliers, quotes, stock counts, or purchase orders — use only the real data returned by tools or provided in context.",
  ],
};
