import { defineAgent } from "eve";
import { GEMINI } from "../../lib/zeke/models";

export default defineAgent({
  description:
    "Read one supplier quote file (PDF, image, CSV or XLSX) by attachmentId and return its lines, totals, currency, VAT, delivery, payment terms and a confidence score as JSON. Send it the attachmentId, the supplier's name, and the item and quantity the buyer asked for. It reads the file only; it never contacts anyone or records anything.",
  // Needs PDF input, so always Gemini. Requires AI Gateway credits on the team.
  model: GEMINI,
  reasoning: "medium",
});
