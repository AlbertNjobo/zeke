"use client";

import { defineComponent, useTriggerAction } from "@openuidev/react-lang";
import { useState } from "react";
import { cx } from "@/utils/cx";
import { CardSourceProvider, openuiChatLibrary, Sources } from "@openuidev/react-ui";
import { z } from "zod/v4";
import { Decision, QuoteCompare, Recommendation, ReviewCard } from "@/components/zeke/openui-zeke";

/** The generic library, still used by Insights (charts and tables over data the route supplies). */
export { openuiLibrary as library } from "@openuidev/react-ui";

const restock = z.string().describe("The purchase id from a tool result (restockId), e.g. \"gloves\". Never invent one.");

const ZekeQuoteCompare = defineComponent({
  name: "QuoteCompare",
  props: z.object({ restock }),
  description:
    "Every quote on a purchase side by side: price per unit, total incl. VAT, delivery date (late in red), payment terms, past on-time record, and Zeke's pick. Reads real stored quotes; pass only the purchase id.",
  component: ({ props }) => <QuoteCompare restockId={props.restock} />,
});

const ZekeRecommendation = defineComponent({
  name: "Recommendation",
  props: z.object({ restock }),
  description:
    "One strip with the supplier Zeke's code picked (cheapest quote that meets every must-have), the total and the reason. Put it right after QuoteCompare. Never state a pick in text instead.",
  component: ({ props }) => <Recommendation restockId={props.restock} />,
});

const ZekeDecision = defineComponent({
  name: "Decision",
  props: z.object({ restock }),
  description:
    "The one decision waiting on the buyer for this purchase (approve suppliers, answer a supplier question, choose what to do over the spend cap, approve the PO), with working buttons. Use when the buyer must choose.",
  component: ({ props }) => <Decision restockId={props.restock} />,
});

const ZekeReviewCard = defineComponent({
  name: "ReviewCard",
  props: z.object({ restock }),
  description:
    "A purchase ready for a yes, as label/value rows with one primary button (Create purchase, Approve reorder, or Approve PO). Use when a request has just been structured, or a PO is drafted.",
  component: ({ props }) => <ReviewCard restockId={props.restock} />,
});

/**
 * Zeke's chat library: OpenUI's chat components plus Zeke's purchase blocks, which may sit anywhere a
 * Card child can. Created at module scope so the parser memoizes it.
 */
const withZekeBlocks = openuiChatLibrary.extend!({
  components: {
    add: [ZekeQuoteCompare, ZekeRecommendation, ZekeDecision, ZekeReviewCard].map((component) => ({
      component,
      slots: ["Card.children"],
    })),
  },
});

// The reply's root stacks blocks without a box of its own: Zeke's blocks are cards already, and prose
// should read as prose (Omnea's unbubbled replies). Same props, so the prompt and parser are unchanged.
const baseCard = withZekeBlocks.components.Card!;
const PlainCard = defineComponent({
  name: "Card",
  props: baseCard.props,
  description: baseCard.description,
  component: ({ props, renderNode }) => {
    const p = props as { children: unknown; sources?: React.ComponentProps<typeof CardSourceProvider>["sources"] };
    return (
      <CardSourceProvider sources={p.sources}>
        <div className="flex w-full flex-col gap-3">
          {renderNode(p.children)}
          <Sources />
        </div>
      </CardSourceProvider>
    );
  },
});

// Next steps as chips under the reply (Omnea's action chips): tapping one sends its words as the
// buyer's message, and the set fades once used so old suggestions don't look live.
const baseFollowUps = withZekeBlocks.components.FollowUpBlock!;
function FollowUpChips({ items }: { items: { props?: { text?: unknown } }[] }) {
  const trigger = useTriggerAction();
  const [used, setUsed] = useState<number>();
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Next steps">
      {items.map((item, i) => {
        const text = String(item?.props?.text ?? "");
        if (!text) return null;
        return (
          <button
            key={i}
            type="button"
            disabled={used !== undefined}
            onClick={() => {
              setUsed(i);
              trigger(text);
            }}
            className={cx(
              "rounded-lg border border-border-button-default bg-background-primary-default px-3 py-1.5 text-body-2-medium text-text-primary outline-none hover:border-border-button-hover hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              used !== undefined && used !== i && "opacity-50",
              used === i && "bg-background-secondary-default",
            )}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
const FollowUps = defineComponent({
  name: "FollowUpBlock",
  props: baseFollowUps.props,
  description: "1 to 3 next steps under the reply, in the buyer's words; tapping one sends it as their message. Put it last.",
  component: ({ props }) => <FollowUpChips items={((props as { items?: unknown[] }).items ?? []) as { props?: { text?: unknown } }[]} />,
});

export const zekeChatLibrary = withZekeBlocks.extend!({ components: { override: [PlainCard, FollowUps] } });
