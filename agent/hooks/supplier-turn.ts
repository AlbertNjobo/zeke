import { defineHook } from "eve/hooks";
import { noteMessage } from "../lib/zeke/supplier-turn";

/** Runs before the model sees the message, so the block on sending is in place for the whole turn. */
export default defineHook({
  events: {
    "delivery.consumed"(event, ctx) {
      for (const part of event.data.parts ?? []) {
        if (part.kind === "text") noteMessage(part.text, ctx.session.turn.id);
      }
    },
  },
});
