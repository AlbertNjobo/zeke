import { failedRfqs, failureText, formatMoney, openQuestions, quoteCounts, supplierById } from "./logic";
import type { Restock, ZekeState } from "./types";

/**
 * Where a purchase is, as named steps the buyer can follow instead of a spinner. Pure over state and
 * a clock. Each step is done, happening now, waiting on the buyer, blocked, or still to come.
 */

export type StepState = "done" | "active" | "needs-you" | "blocked" | "todo";

export interface ProgressStep {
  id: string;
  label: string;
  state: StepState;
  detail?: string;
}

/** After this long, a running search says so and offers to carry on without it. */
export const DISCOVERY_SLOW_MS = 90_000;
/** After this long with no result the search is treated as stalled: Zeke likely stopped, so offer a retry. */
export const DISCOVERY_STALE_MS = 10 * 60_000;

export function discoveryIsStale(r: Restock, now = Date.now()) {
  return r.discovery?.status === "running" && now - Date.parse(r.discovery.startedAt) > DISCOVERY_STALE_MS;
}

export function discoveryIsSlow(r: Restock, now = Date.now()) {
  return r.discovery?.status === "running" && now - Date.parse(r.discovery.startedAt) > DISCOVERY_SLOW_MS;
}

export function purchaseProgress(state: ZekeState, r: Restock, now = Date.now()): ProgressStep[] {
  const steps: ProgressStep[] = [];
  const isRequest = r.origin === "request";
  const shortlist = r.shortlist;
  const counts = quoteCounts(r);
  const asked = counts.expected;
  const quoted = counts.received;
  const failed = failedRfqs(r);
  const pastShortlist = r.rfqs.length > 0 || ["collecting", "po-review", "blocked", "sent"].includes(r.status);

  if (isRequest) {
    steps.push(
      r.status === "proposed"
        ? { id: "confirm", label: "Confirm what to buy", state: "needs-you" }
        : r.status === "skipped"
          ? { id: "confirm", label: "Request dropped", state: "done" }
          : { id: "confirm", label: "Request confirmed", state: "done" },
    );
    if (r.status === "skipped") return steps;

    const known = shortlist?.entries.filter((e) => !e.isNew && e.fit !== "general").length ?? 0;
    const general = shortlist?.entries.filter((e) => e.fit === "general").length ?? 0;
    const knownDetail = known
      ? `${known} of your suppliers ${known === 1 ? "supplies" : "supply"} this`
      : general
        ? `None lists this. Asking ${general} you use most whether they can get it`
        : "None of your suppliers carry this yet";
    // One "find suppliers" step: checking your own list and any search for new ones read as one job.
    if (!r.discovery) {
      steps.push(
        r.status === "proposed"
          ? { id: "known", label: "Find suppliers", state: "todo" }
          : { id: "known", label: "Found suppliers", state: "done", detail: knownDetail },
      );
    } else {
      const d = r.discovery;
      const slow = discoveryIsSlow(r, now);
      steps.push(
        d.status === "running" && discoveryIsStale(r, now)
          ? {
              id: "discover",
              label: "Supplier search stalled",
              state: "blocked",
              detail: "Zeke hasn't reported back. Search again, or go ahead with who's on the list.",
            }
          : d.status === "running"
          ? {
              id: "discover",
              label: "Searching for new suppliers",
              state: "active",
              detail: slow ? "Taking longer than usual. You can go ahead without it." : "Usually 1–2 minutes. You can review the shortlist meanwhile.",
            }
          : d.status === "done"
            ? { id: "discover", label: "Found suppliers", state: "done", detail: `${knownDetail}. ${d.added ? `The search added ${d.added} new.` : "No good new matches."}` }
            : d.status === "stopped"
              ? { id: "discover", label: "Found suppliers", state: "done", detail: `${knownDetail}. Search for new ones stopped.` }
              : { id: "discover", label: "Couldn't search for new suppliers", state: "blocked", detail: "Zeke wasn't reachable. Known suppliers are still on the list." },
      );
    }

    if (shortlist?.status === "rejected" && !pastShortlist) {
      steps.push({ id: "shortlist", label: "You rejected the shortlist", state: "blocked", detail: "Nobody was contacted." });
    } else {
      steps.push(
        pastShortlist || shortlist?.status === "approved"
          ? { id: "shortlist", label: "Shortlist approved", state: "done", detail: `${r.supplierIds.length} supplier${r.supplierIds.length === 1 ? "" : "s"}` }
          : shortlist?.status === "proposed"
            ? { id: "shortlist", label: "Approve who to ask", state: "needs-you", detail: `${shortlist.entries.length} on the shortlist` }
            : { id: "shortlist", label: "Approve who to ask", state: "todo" },
      );
    }
  } else {
    steps.push(
      r.status === "proposed"
        ? { id: "confirm", label: "Approve asking for quotes", state: "needs-you", detail: `${r.supplierIds.length} suppliers` }
        : r.status === "skipped"
          ? { id: "confirm", label: "Skipped", state: "done" }
          : { id: "confirm", label: "You approved asking for quotes", state: "done" },
    );
    if (r.status === "skipped") return steps;
  }

  const readyToAsk = isRequest ? shortlist?.status === "approved" || pastShortlist : r.status !== "proposed";
  const expected = r.supplierIds.length;
  const nameOf = (id: string) => supplierById(state, id)?.name ?? id;
  steps.push(
    failed.length
      ? {
          // Never "done" while a request didn't leave: the owner sees who and why, and retries.
          id: "rfqs",
          label: asked ? `${failed.length} of ${asked + failed.length} quote requests failed` : "Quote requests failed",
          state: "blocked",
          detail: `Not sent to ${failed.map((q) => nameOf(q.supplierId)).join(", ")}. ${failureText(failed[0])}`,
        }
      : asked > 0
        ? {
            id: "rfqs",
            label: "Quote requests sent",
            state: "done",
            detail: r.rfqs.map((q) => nameOf(q.supplierId)).join(", "),
          }
        : readyToAsk && r.status === "approved"
          ? { id: "rfqs", label: "Sending quote requests", state: "active", detail: `To ${expected} supplier${expected === 1 ? "" : "s"}` }
          : r.status === "sent"
            ? // Ordered with no request on file (an older or imported order): finished, not still to do.
              { id: "rfqs", label: "No quote requests on record", state: "done" }
            : { id: "rfqs", label: "Send quote requests", state: "todo" },
  );

  // A closed purchase has nothing left to answer, even if a question was never picked up.
  const questions = r.status === "sent" ? 0 : openQuestions(r).length;
  const allIn = asked > 0 && quoted >= asked;
  steps.push(
    questions > 0
      ? { id: "quotes", label: "A supplier reply needs your answer", state: "needs-you" }
      : allIn || r.status === "sent" || r.recommendation || r.po || r.status === "blocked"
        ? { id: "quotes", label: asked || quoted ? "Quotes in" : "No quotes on record", state: "done", detail: asked || quoted ? `${quoted} of ${asked || quoted}` : undefined }
        : asked > 0
          ? { id: "quotes", label: "Collecting quotes", state: "active", detail: `${quoted} of ${asked} in` }
          : { id: "quotes", label: "Collect quotes", state: "todo" },
  );

  const cap = `AED ${formatMoney(state.company.orderLimit)}`;
  steps.push(
    r.status === "blocked"
      ? { id: "cap", label: "Over your spend cap", state: "needs-you" }
      : r.recommendation || r.po
        ? { id: "cap", label: "Picked the best quote, inside your cap", state: "done", detail: `${cap} per order` }
        : { id: "cap", label: "Pick the best quote, inside your cap", state: "todo", detail: `${cap} per order` },
  );

  steps.push(
    r.status === "sent"
      ? { id: "po", label: `${r.po?.number ?? "PO"} sent`, state: "done", detail: r.po?.simulated ? "Test mode: not really sent" : undefined }
      : r.po?.status === "approved"
        ? { id: "po", label: `Send ${r.po.number}`, state: "needs-you", detail: "Approved, not sent yet" }
      : r.status === "po-review"
        ? { id: "po", label: `Approve ${r.po?.number ?? "the PO"}`, state: questions > 0 ? "todo" : "needs-you", detail: r.po?.status === "held" ? "Held, not sent" : undefined }
        : { id: "po", label: "Approve the purchase order", state: "todo" },
  );

  return steps;
}
