"use server";

import { revalidatePath } from "next/cache";
import { appendAudit } from "@zeke/audit";
import { agentSettings, type AgentSettings } from "@zeke/agents";
import { autoAward, changeQuantity, reawardBlocked, type AwardOutcome } from "@zeke/award";
import { fileInboundMessage } from "@zeke/inbound";
import { findPlaceholders, ownerEmails, poBlockers, rfqMessage, senderAddress, sendFromZeke, zekeIdentity, type ZekeIdentity } from "@zeke/outbound";
import { failedRfqs, failureText, poTotals, quoteCounts, quoteMeetsDeadline, formatMoney, isLow, itemById, newId, nowIso, restockById, supplierById } from "@zeke/logic";
import { createRestockProposal } from "@zeke/restock";
import { createRequest, updateRequest, type DraftSpec } from "@zeke/requests";
import { finishDiscovery, proposeKnownShortlist, reopenForMoreQuotes } from "@zeke/shortlist";
import { refreshSeedPurchases, SEED_RESTOCK_IDS } from "@zeke/demo-tidy";
import { recordPlaybookLesson } from "@zeke/playbook";
import { matchApprovalRule } from "@zeke/policies";
import { sendPurchaseOrder } from "@zeke/po";
import { sendRfqs } from "@zeke/rfqs";
import { ensureRfqTemplate } from "@zeke/whatsapp";
import { readState, resetState, updateState } from "@zeke/store";
import type { ApprovalRule, NotificationPrefs, RequestDraft, SavedView, StockItem } from "@zeke/types";
import { supplierNotice } from "@zeke/supplier-notice";
import { tellZeke, type TellResult } from "@/lib/zeke/agent-client";
import { demoReplies, demoReplyAvailability } from "@/lib/zeke/demo-replies";
import type { BlockChoice } from "@/lib/zeke/block-choices";

/**
 * Everything the buyer decides in the app. Each action records the decision first, then tells
 * Zeke in the restock's own session. Zeke's sending tools check these records, so a decision made
 * here is what lets Zeke act, never the message alone.
 */

function refresh() {
  revalidatePath("/", "layout");
}

/**
 * Runs an action whose refusals are thrown (usually inside updateState, so nothing is saved) and
 * hands them back as `{ ok: false, error }`. A thrown message never reaches the browser in a
 * production build (Next swaps it for a digest), so the buyer would only see a generic failure.
 */
async function refusalsAsResult<T extends { ok: boolean; error?: string }>(
  fallback: string,
  run: () => Promise<T>,
): Promise<T | { ok: false; error: string }> {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof Error) || !error.message) console.error("[zeke] action failed", error);
    return { ok: false, error: error instanceof Error && error.message ? error.message : fallback };
  }
}

export async function approveRestock(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't approve this purchase.", async () => {
    const kind = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r || r.status !== "proposed") throw new Error("This proposal isn't waiting for approval any more.");
      const at = nowIso();
      r.status = "approved";
      r.approvedAt = at;
      if (r.origin === "request" && r.request) {
        r.request.confirmedAt = at;
        r.timeline.push({ at, text: "You confirmed the request spec" });
        appendAudit(s, { actor: "buyer", action: "Confirmed purchase request", detail: `Confirmed ${r.quantity} ${r.request.unit} of ${r.request.need}. Zeke may look for suppliers; nobody is contacted until you approve a shortlist.`, restockId });
        // Known suppliers are a lookup, so the shortlist is ready before this action returns.
        const { added: known, matched } = proposeKnownShortlist(s, r);
        const discover = r.request.includeNewSuppliers || matched === 0;
        if (discover) r.discovery = { status: "running", startedAt: at };
        return { request: true, known, discover, ids: r.supplierIds };
      }
      r.timeline.push({ at, text: `You approved asking for quotes on ${r.quantity}` });
      appendAudit(s, { actor: "buyer", action: "Approved restock", detail: `Approved asking ${r.supplierIds.length} suppliers for quotes on ${r.quantity}.`, restockId });
      return { request: false, known: 0, discover: false, ids: [] as string[] };
    });
    refresh();
    if (!kind.request) {
      return sendAndTell(restockId, `[App] The buyer approved restock ${restockId}.`);
    }
    if (!kind.discover) {
      // Nothing for the agent to research; it only needs to know where things stand.
      await tellZeke(
        restockId,
        `[App] The buyer confirmed purchase request ${restockId}. The app shortlisted ${kind.known} known suppliers (${kind.ids.join(", ")}) and the buyer is reviewing them. Don't search or propose anything; contact nobody until the shortlist is approved.`,
      );
      return { ok: true };
    }
    const told = await tellZeke(
      restockId,
      `[App] The buyer confirmed purchase request ${restockId}. ${kind.known ? `The app already shortlisted ${kind.known} known suppliers (${kind.ids.join(", ")}). ` : "Nobody in the directory carries this. "}Find new suppliers with the discover_suppliers subagent, record them with discover_new_suppliers, then call propose_shortlist with only the new ids (an empty list if none fit). Contact nobody until the shortlist is approved.`,
    );
    if (!told.ok) {
      await updateState((s) => {
        const r = restockById(s, restockId);
        if (r) finishDiscovery(r, "failed");
      });
      if (kind.known === 0) await proposeDemoShortlist(restockId);
      refresh();
    }
    return { ok: true };
  });
}

/** Search again after a rejected or empty shortlist. Nobody is contacted by this. */
export async function retryDiscovery(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't start a new search.", async () => {
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r || r.status !== "approved" || r.shortlist?.status === "approved") throw new Error("This purchase is past the shortlist stage.");
      if (r.shortlist?.status === "rejected") r.shortlist = undefined;
      r.discovery = { status: "running", startedAt: nowIso() };
      r.timeline.push({ at: nowIso(), text: "You asked Zeke to search for new suppliers" });
    });
    refresh();
    const told = await tellZeke(
      restockId,
      `[App] The buyer wants new suppliers for ${restockId}. Find them with the discover_suppliers subagent, record them with discover_new_suppliers, then call propose_shortlist with their ids (an empty list if none fit). Contact nobody until the shortlist is approved.`,
    );
    if (!told.ok) {
      await updateState((s) => {
        const r = restockById(s, restockId);
        if (r) finishDiscovery(r, "failed");
      });
      refresh();
    }
    return told;
  });
}

/** Send a PO the buyer already approved that hasn't gone out (Zeke was offline, or a send failed). */
export async function sendApprovedPo(restockId: string): Promise<TellResult> {
  try {
    const out = await sendPurchaseOrder(restockId);
    refresh();
    if (out.kind === "skipped") return { ok: false, error: out.reason };
    await tellZeke(restockId, `[App] ${out.poNumber} was sent to the supplier from the app${out.result.simulated ? ` (simulated: ${out.result.simulatedReason ?? "not sent"})` : ""}. Don't call send_po.`);
    return { ok: true };
  } catch (error) {
    refresh();
    return { ok: false, error: error instanceof Error ? error.message : "Sending failed." };
  }
}

/** The buyer stops the background search; whatever is on the shortlist stays. */
export async function stopDiscovery(restockId: string): Promise<TellResult> {
  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r?.discovery || r.discovery.status !== "running") return;
    finishDiscovery(r, "stopped");
    r.timeline.push({ at: nowIso(), text: "You stopped the search for new suppliers" });
  });
  refresh();
  return tellZeke(restockId, `[App] The buyer stopped the search for new suppliers on ${restockId}. Don't add anyone to the shortlist.`);
}

export async function skipRestock(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't skip this purchase.", async () => {
    await updateState((s) => {
      const r = restockById(s, restockId);
      // Droppable until anyone has been asked: before approval, or approved with no RFQ out yet.
      const droppable = r && (r.status === "proposed" || (r.status === "approved" && r.rfqs.length === 0));
      if (!r || !droppable) throw new Error("This can't be dropped any more: suppliers have already been asked.");
      if (r.discovery?.status === "running") finishDiscovery(r, "stopped");
      const at = nowIso();
      r.status = "skipped";
      r.timeline.push({ at, text: "You skipped this restock. Nothing was sent." });
      appendAudit(s, { actor: "buyer", action: "Skipped restock", detail: "Skipped. No supplier was contacted.", restockId });
    });
    refresh();
    return tellZeke(restockId, `[App] The buyer skipped restock ${restockId}. Don't contact anyone about it.`);
  });
}

export async function approvePo(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't approve the purchase order.", async () => {
    const poNumber = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r?.po || r.status !== "po-review" || (r.po.status !== "draft" && r.po.status !== "held")) {
        throw new Error("This purchase order isn't waiting for approval any more.");
      }
      const blockers = poBlockers(s.company, r.po, senderAddress(s.company));
      if (blockers.length) throw new Error(`Can't approve yet. ${blockers.join(" ")}`);
      if (poTotals(r.po, s.company.vatRate).total > s.company.orderLimit) {
        throw new Error(`Can't approve: this order is over your ${s.company.currency} ${s.company.orderLimit.toLocaleString("en-US")} cap. Lower the quantity or raise the cap in Settings.`);
      }
      const at = nowIso();
      r.po.status = "approved";
      r.po.approvedAt = at;
      r.timeline.push({ at, text: `You approved ${r.po.number}` });
      appendAudit(s, { actor: "buyer", action: `Approved ${r.po.number}`, detail: "Approved the PO for Zeke to send.", restockId, supplierId: r.po.supplierId });
      const winner = supplierById(s, r.po.supplierId)?.name ?? r.po.supplierId;
      const needName = r.request?.need ?? itemById(s, r.itemId)?.name ?? r.itemId;
      recordPlaybookLesson(s, {
        source: "learned",
        category: "supplier",
        rule: `Approved ${winner} for ${needName} at ${s.company.currency} ${r.po.unitPrice.toFixed(2)}/unit (${r.po.payment}).`,
        supplierId: r.po.supplierId,
        restockId,
      });
      return r.po.number;
    });
    refresh();
    // The click is the approval, so the PO goes now (same gate and claim as send_po), not on a model turn.
    try {
      const out = await sendPurchaseOrder(restockId);
      refresh();
      if (out.kind === "sent") {
        await tellZeke(
          restockId,
          `[App] The buyer approved ${poNumber} and the app sent it to the supplier${out.result.simulated ? ` (simulated: ${out.result.simulatedReason ?? "not sent"})` : ""}. Don't call send_po. Confirm delivery with the supplier only if they reply.`,
        );
        return { ok: true };
      }
      return tellZeke(restockId, `[App] The buyer approved PO ${poNumber} on restock ${restockId}, but the app didn't send it (${out.reason}). Check and send it if allowed.`);
    } catch (error) {
      refresh();
      return { ok: false, error: error instanceof Error ? `Approved, but sending failed: ${error.message}` : "Approved, but sending failed." };
    }
  });
}

export async function holdPo(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't hold the purchase order.", async () => {
    const poNumber = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r?.po || r.po.status !== "draft") throw new Error("This purchase order isn't a draft any more.");
      const at = nowIso();
      r.po.status = "held";
      r.timeline.push({ at, text: `You held ${r.po.number}. Nothing was sent.` });
      appendAudit(s, { actor: "buyer", action: `Held ${r.po.number}`, detail: "Held the PO. Nothing was sent.", restockId, supplierId: r.po.supplierId });
      const heldSupplier = supplierById(s, r.po.supplierId)?.name ?? r.po.supplierId;
      recordPlaybookLesson(s, {
        source: "learned",
        category: "policy",
        rule: `Held draft PO ${r.po.number} for ${heldSupplier} (${s.company.currency} ${r.po.unitPrice.toFixed(2)}/unit) — verify terms before re-awarding.`,
        supplierId: r.po.supplierId,
        restockId,
      });
      return r.po.number;
    });
    refresh();
    return tellZeke(restockId, `[App] The buyer held PO ${poNumber} on restock ${restockId}. Don't send it.`);
  });
}

/** A purchase the buyer asks for in the app. Saved as a proposal they can still edit, then Zeke is told. */
export async function createPurchaseRequest(draft: DraftSpec): Promise<TellResult & { restockId?: string }> {
  let restockId: string;
  try {
    restockId = await updateState((s) => createRequest(s, draft, "buyer").id);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't save the request." };
  }
  refresh();
  const told = await tellZeke(
    restockId,
    `[App] The buyer created purchase request ${restockId} in the app. It waits for them to confirm the spec; don't search or contact anyone until [App] says it's confirmed. Acknowledge it in one line.`,
  );
  return { ...told, restockId };
}

/** Edit a request's spec before it is confirmed. */
export async function updateRequestSpec(restockId: string, draft: DraftSpec): Promise<{ ok: boolean; error?: string }> {
  try {
    await updateState((s) => updateRequest(s, restockId, draft));
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't save the change." };
  }
  refresh();
  return { ok: true };
}

/** Granular update of a purchase's title, quantity, deadline, or spec at any stage. */
export async function updatePurchaseDetails(
  restockId: string,
  patch: { title?: string; quantity?: number; deadline?: string; spec?: string },
): Promise<{ ok: boolean; error?: string }> {
  if (patch.quantity !== undefined && (!Number.isInteger(patch.quantity) || patch.quantity <= 0)) {
    return { ok: false, error: "Quantity must be a whole number greater than 0." };
  }
  const title = patch.title?.trim();
  const deadline = patch.deadline?.trim();
  const spec = patch.spec?.trim();
  if (patch.title !== undefined && !title) {
    return { ok: false, error: "Purchase title cannot be empty." };
  }

  let found = false;
  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r) return;
    found = true;
    const changes: string[] = [];
    const item = itemById(s, r.itemId);

    if (title && r.request && title !== r.request.need) {
      r.request.need = title;
      changes.push(`title → "${title}"`);
    } else if (title && !r.request && item && title !== item.name) {
      r.request = {
        need: title,
        quantity: patch.quantity ?? r.quantity,
        unit: item.unit,
        spec: spec ?? "",
        deliveryCity: s.company.deliveryAddress,
        deliverBy: deadline || r.deadline,
        currency: s.company.currency,
        mustHaves: [],
        includeNewSuppliers: false,
        confirmedAt: r.approvedAt,
      };
      changes.push(`title → "${title}"`);
    }

    if (patch.quantity !== undefined && patch.quantity !== r.quantity) {
      const prev = r.quantity;
      r.quantity = patch.quantity;
      if (r.request) r.request.quantity = patch.quantity;
      if (item && item.lastUnitPrice > 0) {
        r.estimate = Math.round(patch.quantity * item.lastUnitPrice * (1 + s.company.vatRate));
      }
      if (r.po && (r.po.status === "draft" || r.po.status === "held")) {
        r.po.quantity = patch.quantity;
      }
      changes.push(`quantity ${prev} → ${patch.quantity}`);
    }

    if (deadline && deadline !== r.deadline) {
      r.deadline = deadline;
      if (r.request) r.request.deliverBy = deadline;
      changes.push(`due ${deadline}`);
    }

    if (spec !== undefined && r.request && spec !== r.request.spec) {
      r.request.spec = spec;
      changes.push("spec updated");
    }

    if (changes.length > 0) {
      const at = nowIso();
      const summary = `Updated purchase: ${changes.join(", ")}`;
      r.timeline.push({ at, text: summary });
      appendAudit(s, { actor: "buyer", action: "Updated purchase", detail: summary, restockId });
    }
  });

  if (!found) return { ok: false, error: "Purchase not found." };
  refresh();
  return { ok: true };
}

/** Permanently delete a single purchase from Zeke. */
export async function deletePurchase(restockId: string): Promise<{ ok: boolean; error?: string }> {
  let deletedTitle: string | undefined;
  await updateState((s) => {
    const target = restockById(s, restockId);
    if (!target) return;
    deletedTitle = target.request?.need ?? itemById(s, target.itemId)?.name ?? target.itemId;
    s.restocks = s.restocks.filter((r) => r.id !== restockId);
    appendAudit(s, {
      actor: "buyer",
      action: "Deleted purchase",
      detail: `Removed "${deletedTitle}" (${restockId}).`,
    });
  });
  if (!deletedTitle) return { ok: false, error: "Purchase not found." };
  refresh();
  return { ok: true };
}

/** Permanently delete multiple purchases at once. */
export async function deletePurchases(restockIds: string[]): Promise<{ ok: boolean; removed: number; error?: string }> {
  const unique = [...new Set(restockIds.filter(Boolean))];
  if (unique.length === 0) return { ok: true, removed: 0 };
  const idSet = new Set(unique);
  const removed = await updateState((s) => {
    const before = s.restocks.length;
    s.restocks = s.restocks.filter((r) => !idSet.has(r.id));
    const count = before - s.restocks.length;
    if (count > 0) {
      appendAudit(s, {
        actor: "buyer",
        action: "Deleted purchases",
        detail: `Removed ${count} purchase${count === 1 ? "" : "s"}.`,
      });
    }
    return count;
  });
  refresh();
  return { ok: true, removed };
}

/** The buyer has checked a flagged quote against its source file. Only this clears the flag. */
export async function confirmQuote(restockId: string, supplierId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't confirm the quote.", async () => {
    const name = await updateState((s) => {
      const r = restockById(s, restockId);
      const quote = r?.quotes.find((q) => q.supplierId === supplierId);
      if (!r || !quote?.lowConfidence) throw new Error("This quote isn't waiting for a check any more.");
      const at = nowIso();
      const supplierName = supplierById(s, supplierId)?.name ?? supplierId;
      appendAudit(s, { actor: "buyer", action: "Confirmed quote", detail: `Checked ${supplierName}'s quote against the file. Was flagged: ${quote.lowConfidence}`, restockId, supplierId });
      quote.lowConfidence = undefined;
      r.recommendation = undefined;
      r.timeline.push({ at, text: `You confirmed ${supplierName}'s quote` });
      return { supplierName, award: agentSettings(s.company).autoAward ? autoAward(s, r) : ({ kind: "waiting", reason: "auto-award is off in Settings" } as const) };
    });
    refresh();
    return tellZeke(restockId, `[App] The buyer checked and confirmed ${name.supplierName}'s quote on restock ${restockId}. ${awardMessage(name.award)}`);
  });
}

/** Update extracted quote fields from the split-pane document analysis view and re-run comparison. */
export async function updateQuoteFields(
  restockId: string,
  supplierId: string,
  patch: {
    perUnit: number;
    deliveryLabel: string;
    deliveryDate?: string;
    paymentTerms?: string;
    validUntil?: string;
    markVerified?: boolean;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (!Number.isFinite(patch.perUnit) || patch.perUnit <= 0) {
    return { ok: false, error: "Unit price must be greater than 0." };
  }
  const deliveryLabel = patch.deliveryLabel.trim();
  if (!deliveryLabel) return { ok: false, error: "Enter a delivery date or lead time." };

  let found = false;
  await updateState((s) => {
    const r = restockById(s, restockId);
    const quote = r?.quotes.find((q) => q.supplierId === supplierId);
    if (!r || !quote) return;
    found = true;
    const at = nowIso();
    const supplierName = supplierById(s, supplierId)?.name ?? supplierId;
    const priceChanged = quote.perUnit !== patch.perUnit;
    quote.perUnit = Math.round(patch.perUnit * 100) / 100;
    quote.deliveryLabel = deliveryLabel;
    if (patch.deliveryDate !== undefined) quote.deliveryDate = patch.deliveryDate.trim() || undefined;
    if (patch.paymentTerms !== undefined) quote.paymentTerms = patch.paymentTerms.trim() || undefined;
    if (patch.validUntil !== undefined) quote.validUntil = patch.validUntil.trim() || undefined;
    if (quote.deliveryDate) {
      quote.meetsDeadline = quoteMeetsDeadline(r, quote);
    }
    if (patch.markVerified) quote.lowConfidence = undefined;
    r.recommendation = undefined;
    r.timeline.push({ at, text: `You verified and updated ${supplierName}'s extracted quote fields` });
    appendAudit(s, {
      actor: "buyer",
      action: "Updated quote fields",
      detail: `${supplierName}: ${s.company.currency} ${quote.perUnit.toFixed(2)}/unit, ${quote.deliveryLabel}${quote.paymentTerms ? `, ${quote.paymentTerms}` : ""}`,
      restockId,
      supplierId,
    });
    if (priceChanged) {
      recordPlaybookLesson(s, {
        source: "learned",
        category: "pricing",
        rule: `Verified ${supplierName}'s unit price at ${s.company.currency} ${quote.perUnit.toFixed(2)} (${quote.paymentTerms ?? "standard terms"}).`,
        supplierId,
        restockId,
      });
    }
    if (agentSettings(s.company).autoAward && r.status !== "sent" && r.status !== "skipped") {
      autoAward(s, r);
    }
  });

  if (!found) return { ok: false, error: "Quote not found." };
  refresh();
  return { ok: true };
}

/** Add a manual rule to Zeke's Context Memory playbook. */
export async function addPlaybookLesson(input: {
  category: "supplier" | "pricing" | "policy" | "delivery";
  rule: string;
  supplierId?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const rule = input.rule.trim();
  if (!rule) return { ok: false, error: "Enter a rule or preference for Zeke to remember." };
  await updateState((s) => {
    recordPlaybookLesson(s, {
      source: "manual",
      category: input.category,
      rule,
      supplierId: input.supplierId || undefined,
    });
    appendAudit(s, {
      actor: "buyer",
      action: "Added playbook rule",
      detail: `[${input.category}] ${rule}`,
      supplierId: input.supplierId || undefined,
    });
  });
  refresh();
  return { ok: true };
}

/** Remove a rule from Zeke's Context Memory playbook. */
export async function deletePlaybookLesson(lessonId: string): Promise<{ ok: boolean; error?: string }> {
  let removed: string | undefined;
  await updateState((s) => {
    const target = (s.playbook ?? []).find((l) => l.id === lessonId);
    if (!target) return;
    removed = target.rule;
    s.playbook = (s.playbook ?? []).filter((l) => l.id !== lessonId);
    appendAudit(s, {
      actor: "buyer",
      action: "Deleted playbook rule",
      detail: removed,
    });
  });
  if (!removed) return { ok: false, error: "Rule not found." };
  refresh();
  return { ok: true };
}

function awardMessage(award: AwardOutcome) {
  switch (award.kind) {
    case "drafted":
      return `The app compared the quotes and drafted ${award.poNumber}; it's waiting for the buyer. Don't compare or draft again.`;
    case "blocked":
      return "The app compared the quotes; the best is over the spend limit, so the purchase is blocked. Don't draft a PO.";
    case "no-winner":
      return "The app compared the quotes and none meets every must-have. Ask the buyer what to change.";
    default:
      return `Nothing to award yet: ${award.reason}`;
  }
}

/** The buyer goes with the quotes already in, without waiting for the rest. Sends nothing. */
export async function compareNow(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't compare the quotes.", async () => {
    const award = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r || r.status !== "collecting") throw new Error("This purchase isn't collecting quotes any more.");
      const outcome = autoAward(s, r, { force: true });
      if (outcome.kind === "waiting") throw new Error(outcome.reason);
      r.timeline.push({ at: nowIso(), text: "You chose to go with the quotes already in" });
      appendAudit(s, { actor: "buyer", action: "Closed quoting early", detail: `Compared ${r.quotes.length} quotes without waiting for the rest.`, restockId });
      return outcome;
    });
    refresh();
    return tellZeke(restockId, `[App] The buyer chose to go with the quotes already in on ${restockId}; stop chasing. ${awardMessage(award)}`);
  });
}

export async function answerQuestion(restockId: string, questionId: string, answer: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't send your answer.", async () => {
    const question = await updateState((s) => {
      const q = restockById(s, restockId)?.questions.find((x) => x.id === questionId);
      if (!q || q.answer !== undefined) throw new Error("This question was already answered.");
      q.answer = answer;
      q.answeredAt = nowIso();
      appendAudit(s, { actor: "buyer", action: "Answered question", detail: `${q.text} → ${answer}`, restockId });
      return q.text;
    });
    refresh();
    return tellZeke(restockId, `[App] On restock ${restockId}, the buyer answered "${question}": ${answer}.`);
  });
}

/** The buyer's choice when Zeke stopped at the spend limit. */
/**
 * The buyer's answer to a purchase stopped at the spend cap, carried out in code: cutting the amount
 * redrafts the PO right here; asking more suppliers opens a new shortlist for approval. (Raising the
 * cap happens in Settings, which resumes any blocked purchase that then fits.) Nothing is sent.
 */
export async function resolveBlock(restockId: string, choice: BlockChoice): Promise<TellResult> {
  let note: string;
  let searchNew = false;
  try {
    note = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r || r.status !== "blocked" || !r.block) throw new Error("This purchase isn't over the cap any more.");
      if (choice === "cut") {
        const affordable = Math.floor(s.company.orderLimit / r.block.perUnitInclVat);
        if (affordable < 1) throw new Error("Even one unit is over the cap at this price. Ask more suppliers or raise the cap.");
        const { before } = changeQuantity(s, r, affordable, "Cut to fit the spend cap.", "buyer");
        const award = reawardBlocked(s, r);
        return `[App] On restock ${restockId}, which was over the spend limit, the buyer cut the amount from ${before} to ${affordable}. ${awardMessage(award)}`;
      }
      const { added } = reopenForMoreQuotes(s, r);
      // No approved supplier left to ask: new ones have to be found, which is the agent's research.
      if (added === 0) {
        r.discovery = { status: "running", startedAt: nowIso() };
        searchNew = true;
      }
      return added
        ? `[App] Restock ${restockId} was over the spend limit; the buyer asked for more quotes. The app proposed ${added} more approved supplier${added === 1 ? "" : "s"} on a new shortlist for the buyer to approve. The quotes already in stay. Don't contact anyone until the buyer approves.`
        : `[App] Restock ${restockId} was over the spend limit and the buyer asked for more quotes, but no other approved supplier fits. Find new ones with the discover_suppliers subagent, record them with discover_new_suppliers, then call propose_shortlist with their ids (an empty list if none fit). Contact nobody until the shortlist is approved.`;
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't carry that out." };
  }
  refresh();
  const told = await tellZeke(restockId, note);
  if (!told.ok && searchNew) {
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (r) finishDiscovery(r, "failed");
    });
    refresh();
  }
  // What the buyer chose already happened in code; only the new-supplier search needs Zeke online.
  return searchNew ? told : { ok: true };
}

/** The buyer approving a new supplier is the gate before Zeke may contact them. */
export async function approveSupplier(supplierId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await updateState((s) => {
      const supplier = s.suppliers.find((x) => x.id === supplierId);
      if (!supplier) throw new Error("This supplier no longer exists.");
      if (supplier.approved) return;
      supplier.approved = true;
      // Shortlist rows built before approval still read "new, not approved"; refresh their notes.
      for (const r of s.restocks) {
        const entry = r.shortlist?.status === "proposed" ? r.shortlist.entries.find((e) => e.supplierId === supplierId) : undefined;
        if (entry) entry.vettingNote = `${supplier.vettingNote ?? supplier.contact} · approved by you just now`;
      }
      appendAudit(s, { actor: "buyer", action: "Approved supplier", detail: `${supplier.name} may now be contacted.`, supplierId });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't approve the supplier." };
  }
  refresh();
  return { ok: true };
}

export interface SupplierUpdateInput {
  name: string;
  contact: string;
  email: string;
  phone: string;
  preferredChannel: "email" | "whatsapp" | "phone";
  categories: string;
  notes: string[];
}

export async function updateSupplier(
  supplierId: string,
  input: SupplierUpdateInput,
): Promise<{ ok: boolean; error?: string }> {
  const name = input.name.trim();
  const contact = input.contact.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const categories = input.categories.trim();
  if (!name) return { ok: false, error: "Supplier name is required." };
  if (!email && !phone) return { ok: false, error: "Provide at least an email address or a phone number." };

  const words = name.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0]![0]}${words[1]![0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();

  let found = false;
  await updateState((s) => {
    const supplier = supplierById(s, supplierId);
    if (!supplier) return;
    found = true;
    supplier.name = name;
    supplier.initials = initials;
    supplier.contact = contact || supplier.contact;
    supplier.email = email;
    supplier.phone = phone;
    supplier.preferredChannel = input.preferredChannel;
    supplier.categories = categories || supplier.categories;
    supplier.notes = input.notes.map((n) => n.trim()).filter(Boolean);
    appendAudit(s, {
      actor: "buyer",
      action: "Updated supplier",
      detail: `${supplier.name} (${supplier.preferredChannel}, ${supplier.email || supplier.phone})`,
      supplierId,
    });
  });
  if (!found) return { ok: false, error: "Supplier not found." };
  refresh();
  return { ok: true };
}

/** Create a new supplier directly from the Suppliers directory. */
export async function createSupplier(
  input: SupplierUpdateInput & { approved?: boolean },
): Promise<{ ok: boolean; supplierId?: string; error?: string }> {
  const name = input.name.trim();
  const contact = input.contact.trim();
  const email = input.email.trim();
  const phone = input.phone.trim();
  const categories = input.categories.trim();
  if (!name) return { ok: false, error: "Supplier name is required." };
  if (!email && !phone) return { ok: false, error: "Provide at least an email address or a phone number." };

  const words = name.split(/\s+/).filter(Boolean);
  const initials =
    words.length >= 2
      ? `${words[0]![0]}${words[1]![0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || `supplier-${Date.now()}`;

  const supplierId = await updateState((s) => {
    const id = s.suppliers.some((sup) => sup.id === slug) ? `${slug}-${Date.now().toString(36).slice(-3)}` : slug;
    s.suppliers.push({
      id,
      name,
      initials,
      contact: contact || "Sales",
      email,
      phone,
      preferredChannel: input.preferredChannel,
      categories: categories || "General supplies",
      itemIds: [],
      approved: input.approved ?? true,
      ordersThisYear: 0,
      onTime: "0/0",
      repliesIn: "—",
      notes: input.notes.map((n) => n.trim()).filter(Boolean),
      history: [],
      source: "known",
    });
    appendAudit(s, {
      actor: "buyer",
      action: "Added supplier",
      detail: `${name} (${input.preferredChannel}, ${email || phone})`,
      supplierId: id,
    });
    return id;
  });

  refresh();
  return { ok: true, supplierId };
}

/** Permanently remove a supplier from the directory. */
export async function deleteSupplier(supplierId: string): Promise<{ ok: boolean; error?: string }> {
  let deletedName: string | undefined;
  await updateState((s) => {
    const target = supplierById(s, supplierId);
    if (!target) return;
    deletedName = target.name;
    s.suppliers = s.suppliers.filter((sup) => sup.id !== supplierId);
    for (const r of s.restocks) {
      if (r.shortlist && r.shortlist.status === "proposed") {
        r.shortlist.entries = r.shortlist.entries.filter((e) => e.supplierId !== supplierId);
      }
    }
    appendAudit(s, {
      actor: "buyer",
      action: "Deleted supplier",
      detail: `Removed supplier "${deletedName}" from the directory.`,
    });
  });
  if (!deletedName) return { ok: false, error: "Supplier not found." };
  refresh();
  return { ok: true };
}

/**
 * The buyer approves exactly the suppliers they ticked. A supplier who isn't approved yet must be
 * approved on its own first (in place on the shortlist), never silently by approving the list.
 */
export async function approveShortlist(restockId: string, supplierIds?: string[]): Promise<TellResult> {
  let count: number;
  try {
    count = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r?.shortlist || r.shortlist.status !== "proposed") throw new Error("This shortlist is not waiting for approval.");
      const onList = r.shortlist.entries.map((e) => e.supplierId);
      const picked = (supplierIds ?? onList).filter((id, i, all) => onList.includes(id) && all.indexOf(id) === i);
      if (picked.length === 0) throw new Error("Tick at least one supplier to ask.");
      const unapproved = picked.map((id) => supplierById(s, id)).filter((x) => x && !x.approved);
      if (unapproved.length) {
        throw new Error(`${unapproved.map((x) => x!.name).join(", ")} ${unapproved.length === 1 ? "isn't" : "aren't"} approved yet. Approve them on the list first, or untick them.`);
      }
      r.shortlist.status = "approved";
      r.shortlist.decidedAt = nowIso();
      for (const entry of r.shortlist.entries) entry.excluded = picked.includes(entry.supplierId) ? undefined : true;
      // One stage at a time: approving the list closes the search, so nothing is found (or sent) after.
      if (r.discovery?.status === "running") {
        finishDiscovery(r, "stopped");
        r.timeline.push({ at: nowIso(), text: "Stopped searching for new suppliers when you approved the list" });
      }
      // The buyer approved exactly these suppliers; send_rfqs contacts this list and nobody else. On a
      // second round (more quotes after the cap), suppliers already asked stay on the purchase.
      const askedBefore = r.rfqs.filter((q) => !q.failed).map((q) => q.supplierId);
      r.supplierIds = [...new Set([...askedBefore, ...picked])];
      const left = onList.length - picked.length;
      appendAudit(s, {
        actor: "buyer",
        action: "Approved shortlist",
        detail: `Approved ${picked.length} supplier${picked.length === 1 ? "" : "s"} (${picked.map((id) => supplierById(s, id)?.name ?? id).join(", ")}) and the exact quote request wording${left ? `; left ${left} off` : ""}.`,
        restockId,
      });
      return picked.length;
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't approve the shortlist." };
  }
  refresh();
  // The buyer's click is the approval, so the app sends straight away instead of waiting on a model turn.
  return sendAndTell(
    restockId,
    `[App] The buyer approved ${count} supplier${count === 1 ? "" : "s"} on the shortlist for restock ${restockId} (${(supplierIds ?? []).join(", ") || "all"}). The supplier search for it is closed: stop any discovery for this purchase and don't add suppliers.`,
  );
}

/**
 * Send quote requests now (the same gated, claimed send the agent's send_rfqs uses), then tell Zeke
 * what went out so it follows up instead of sending again. If the send can't run, Zeke is asked to.
 */
async function sendAndTell(restockId: string, approval: string): Promise<TellResult> {
  try {
    const result = await sendRfqs(restockId);
    refresh();
    if (result.kind === "sent") {
      const ok = result.sent.filter((x) => !x.error);
      const failed = result.sent.filter((x) => x.error);
      const who = ok.map((x) => `${x.supplier} (${x.channel}${x.simulated ? ", simulated" : ""})`).join(", ");
      const lost = failed.map((x) => `${x.supplier} (${x.channel}: ${x.error})`).join(", ");
      await tellZeke(
        restockId,
        `${approval} ${ok.length ? `The app already sent the quote requests: ${who}. ` : ""}${failed.length ? `These FAILED and were not sent: ${lost}. The buyer sees them with a Retry button; don't claim they went out. ` : ""}Don't call send_rfqs. Watch for replies and chase only within the cap.`,
      );
      if (failed.length) {
        return { ok: false, error: `${failed.length} of ${result.sent.length} quote request${result.sent.length === 1 ? "" : "s"} didn't go out: ${failed.map((x) => `${x.supplier} — ${failureText({ channel: x.channel, error: x.error })}`).join(" ")}` };
      }
      return { ok: true };
    }
    return tellZeke(restockId, `${approval} The app didn't send (${result.reason}). Check the purchase and send the quote requests if it's allowed.`);
  } catch (error) {
    refresh();
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't send the quote requests." };
  }
}

/**
 * Carry on without the suppliers whose request failed: they come off this purchase (nobody was
 * contacted), and if every remaining quote is in, Zeke compares them as usual.
 */
export async function dropFailedRfqs(restockId: string): Promise<TellResult> {
  let names = "";
  try {
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r) throw new Error("This purchase no longer exists.");
      const failed = failedRfqs(r);
      if (!failed.length) throw new Error("Nothing failed on this purchase.");
      // Dropping everyone would leave a purchase with nobody to ask and no next step.
      if (!r.rfqs.some((q) => !q.failed)) throw new Error("Nobody else was asked, so there's nothing to carry on with. Retry the sends, or skip this purchase.");
      const ids = new Set(failed.map((q) => q.supplierId));
      names = failed.map((q) => supplierById(s, q.supplierId)?.name ?? q.supplierId).join(", ");
      r.rfqs = r.rfqs.filter((q) => !q.failed);
      r.supplierIds = r.supplierIds.filter((id) => !ids.has(id));
      for (const e of r.shortlist?.entries ?? []) if (ids.has(e.supplierId)) e.excluded = true;
      const at = nowIso();
      r.timeline.push({ at, text: `You carried on without ${names}. They were never contacted.` });
      appendAudit(s, { actor: "buyer", action: "Dropped failed quote requests", detail: `Carried on without ${names} after their quote requests failed.`, restockId });
      if (agentSettings(s.company).autoAward) autoAward(s, r);
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't update the purchase." };
  }
  refresh();
  await tellZeke(restockId, `[App] The buyer carried on without ${names} on ${restockId}; their requests had failed and they were never contacted. Don't retry or chase them.`);
  return { ok: true };
}

/** Try the failed quote requests again. Only suppliers whose send failed are contacted. */
export async function retryFailedRfqs(restockId: string): Promise<TellResult> {
  const state = await readState();
  const r = restockById(state, restockId);
  if (!r || !failedRfqs(r).length) return { ok: false, error: "Nothing failed on this purchase, so there's nothing to retry." };
  await updateState((s) => {
    const rr = restockById(s, restockId);
    if (rr) appendAudit(s, { actor: "buyer", action: "Retried quote requests", detail: `Asked Zeke to retry ${failedRfqs(rr).length} failed quote request(s).`, restockId });
  });
  return sendAndTell(restockId, `[App] The buyer retried the failed quote requests on ${restockId}.`);
}

export async function rejectShortlist(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't reject the shortlist.", async () => {
    await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r?.shortlist || r.shortlist.status !== "proposed") throw new Error("This shortlist is not waiting for approval.");
      r.shortlist.status = "rejected";
      r.shortlist.decidedAt = nowIso();
      r.timeline.push({ at: nowIso(), text: "You rejected the shortlist. Nobody was contacted." });
      appendAudit(s, { actor: "buyer", action: "Rejected shortlist", detail: "No quote requests were sent.", restockId });
    });
    refresh();
    return tellZeke(restockId, `[App] The buyer rejected the shortlist for restock ${restockId}. Do not contact anyone about it.`);
  });
}

/**
 * Demo only: file stand-in supplier replies on the thread, then ask Zeke to read them. If Zeke can't
 * be reached, the demo files the quotes itself (it wrote the replies, so it knows the numbers) rather
 * than leaving "Collecting quotes" stuck with no way forward.
 */
export async function deliverDemoReplies(restockId: string): Promise<TellResult> {
  return refusalsAsResult("Couldn't deliver the demo replies.", async () => {
    const state = await readState();
    const r = restockById(state, restockId);
    if (!r) return { ok: false, error: "This purchase no longer exists." };
    const availability = demoReplyAvailability(state, r);
    if (!availability.available) return { ok: false, error: availability.reason };
    const replies = demoReplies(state, r);
    if (replies.length === 0) return { ok: false, error: "Every asked supplier has already replied." };
    await updateState((s) => {
      const rr = restockById(s, restockId);
      if (!rr) throw new Error("This restock no longer exists.");
      for (const { quote: _quote, ...reply } of replies) fileInboundMessage(s, rr, reply);
    });
    refresh();
    const told = await tellZeke(restockId, supplierNotice(`${replies.length} supplier replies were filed on restock ${restockId}. Read them with get_restock and file each quote with record_quote.`));
    if (told.ok) return told;
    await updateState((s) => {
      const rr = restockById(s, restockId);
      if (!rr) return;
      const at = nowIso();
      for (const reply of replies) {
        const { supplierId, perUnit, deliveryLabel, deliveryDate, paymentTerms } = reply.quote;
        const meetsDeadline = quoteMeetsDeadline(rr, reply.quote);
        if (rr.quotes.some((q) => q.supplierId === supplierId)) continue;
        const supplier = supplierById(s, supplierId);
        rr.quotes.push({
          supplierId,
          channel: reply.channel,
          perUnit,
          deliveryLabel,
          deliveryDate,
          paymentTerms,
          meetsDeadline,
          receivedAt: at,
          source:
            reply.channel === "email"
              ? { kind: "email", from: reply.from, subject: reply.subject ?? "Quote", body: reply.text, attachment: reply.attachment, fields: [{ label: "Price", value: `AED ${perUnit.toFixed(2)}`, used: true }] }
              : reply.channel === "phone"
                ? { kind: "phone", recording: `Demo call · ${supplier?.name ?? supplierId}`, lines: reply.text.split("\n").map((line, i) => ({ at: `${i}:00`, who: line.split(":")[0], text: line.split(":").slice(1).join(":").trim(), used: true })), note: "Demo reply" }
                : { kind: "whatsapp", messages: reply.text.split("\n").map((text) => ({ from: "supplier" as const, text, at: "" })), flag: meetsDeadline === null ? "No delivery date given." : undefined },
        });
        rr.timeline.push({ at, text: `Filed ${supplier?.name ?? supplierId}'s demo quote (Zeke was offline)` });
      }
      rr.recommendation = undefined;
      appendAudit(s, { actor: "system", action: "Filed demo quotes", detail: `Zeke was offline, so the demo filed ${replies.length} stand-in quote(s) itself.`, restockId });
      if (agentSettings(s.company).autoAward && rr.quotes.length >= quoteCounts(rr).expected) autoAward(s, rr);
    });
    refresh();
    return { ok: true };
  });
}

export async function markEmailRead(restockId: string, messageId: string) {
  await updateState((s) => {
    const message = restockById(s, restockId)?.inbound.find((m) => m.id === messageId);
    if (message && !message.readAt) message.readAt = nowIso();
  });
  refresh();
}

/** Buyer reply from the unified inbox; goes through the same identity and idempotency as Zeke's sends. */
export async function replyToSupplier(
  restockId: string,
  supplierId: string,
  text: string,
  channel?: "email" | "whatsapp" | "phone",
): Promise<{ ok: boolean; error?: string; simulated?: boolean; channel?: "email" | "whatsapp" | "phone" }> {
  return refusalsAsResult("The reply could not be sent.", async () => {
    const clean = text.trim();
    if (!clean) return { ok: false, error: "Write a reply first." };
    const state = await readState();
    const supplier = supplierById(state, supplierId);
    if (!supplier || !restockById(state, restockId)) return { ok: false, error: "That conversation is no longer available." };
    const replyChannel = channel ?? supplier.preferredChannel;

    let result;
    try {
      const r = restockById(state, restockId)!;
      const about = r.request?.need ?? itemById(state, r.itemId)?.name ?? "your order";
      result = await sendFromZeke(supplier, replyChannel, clean, state.company, { kind: "reply", about, reference: r.id });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "The reply could not be sent." };
    }

    await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r) throw new Error("This purchase no longer exists.");
      r.emailReplies.push({
        id: newId("reply"),
        supplierId,
        channel: replyChannel,
        to: result.to,
        text: clean,
        sentAt: nowIso(),
        simulated: result.simulated,
        providerMessageId: result.providerMessageId,
      });
      appendAudit(s, {
        actor: "buyer",
        action: `Replied via ${replyChannel === "whatsapp" ? "WhatsApp" : replyChannel === "phone" ? "SMS" : "email"}`,
        detail: `${supplier.name}: ${clean.slice(0, 140)}`,
        restockId,
        supplierId,
      });
    });
    refresh();
    void tellZeke(restockId, `[App] The buyer replied to ${supplier.name} via ${replyChannel}: ${clean}`);
    return { ok: true, simulated: result.simulated, channel: replyChannel };
  });
}

/** Resolve or reopen an email thread without deleting the conversation. */
export async function setEmailThreadResolved(restockId: string, supplierId: string, resolved: boolean) {
  await updateState((s) => {
    s.emailThreads ??= {};
    const key = `${restockId}:${supplierId}`;
    if (resolved) s.emailThreads[key] = { resolvedAt: nowIso() };
    else delete s.emailThreads[key];
  });
  refresh();
}

/**
 * One-tap reorder from Stock: the buyer has seen the quantity and suppliers on the card, so this
 * creates the restock filled in and approves asking for quotes in one step. Items already on order
 * are refused with a link to the open purchase instead.
 */
export async function reorderItem(itemId: string, quantity?: number): Promise<TellResult & { restockId?: string }> {
  return refusalsAsResult("Couldn't start the reorder.", async () => {
    const created = await updateState((s) => {
      const item = itemById(s, itemId);
      if (!item) throw new Error("That item isn't in your stock list any more.");
      if (quantity !== undefined && (!Number.isInteger(quantity) || quantity <= 0)) throw new Error("Enter a whole number above zero.");
      const result = createRestockProposal(s, item, { quantity, by: "buyer" });
      if (result.kind === "exists") return { error: "already", restockId: result.restock.id };
      if (result.kind === "no-suppliers") return { error: `No approved supplier carries ${item.name} yet. Start a request instead and Zeke will find some.` };
      return { restockId: result.restock.id };
    });
    if (created.error === "already") return { ok: false, error: "This item is already on order.", restockId: created.restockId };
    if (created.error) return { ok: false, error: created.error };
    const told = await approveRestock(created.restockId!);
    return { ...told, restockId: created.restockId };
  });
}

/**
 * "Request again" on a finished purchase (Tonkean, Ramp): the same item and quantity, ready to
 * approve, with a fresh deadline. Nothing is sent until the buyer approves it.
 */
export async function requestAgain(restockId: string): Promise<{ ok: boolean; restockId?: string; error?: string }> {
  const result = await updateState((s): { ok: boolean; restockId?: string; error?: string } => {
    const r = restockById(s, restockId);
    if (!r) return { ok: false, error: "That purchase no longer exists." };
    if (r.origin === "request" && r.request) {
      const due = new Date(Date.now() + (4 + 7 * 24) * 60 * 60 * 1000).toISOString().slice(0, 10);
      const { confirmedAt: _c, ...spec } = r.request;
      const next = createRequest(s, { ...spec, deliverBy: due }, "buyer");
      next.timeline.push({ at: nowIso(), text: `Started again from ${r.po?.number ?? "an earlier request"}` });
      return { ok: true, restockId: next.id };
    }
    const item = itemById(s, r.itemId);
    if (!item) return { ok: false, error: "That item isn't in your stock list any more." };
    const result = createRestockProposal(s, item, { quantity: r.quantity, by: "buyer" });
    if (result.kind === "exists") return { ok: true, restockId: result.restock.id };
    if (result.kind === "no-suppliers") return { ok: false, error: `No approved supplier carries ${item.name} any more.` };
    return { ok: true, restockId: result.restock.id };
  });
  refresh();
  return result;
}

/** Propose restocks for every low item not already on order. Proposals only: nobody is asked yet. */
export async function reorderAllLow(): Promise<{ ok: boolean; created: number; skipped: number; error?: string }> {
  const counts = await updateState((s) => {
    let created = 0;
    let skipped = 0;
    for (const item of s.items.filter((i) => i.tracked !== false && isLow(i))) {
      const result = createRestockProposal(s, item, { by: "buyer" });
      if (result.kind === "created") created += 1;
      else skipped += 1;
    }
    return { created, skipped };
  });
  refresh();
  return { ok: true, ...counts };
}

/** The buyer's own words about one purchase, sent to its session. Zeke's tools still enforce every gate. */
export async function messageZeke(restockId: string, text: string): Promise<TellResult> {
  const message = text.trim().slice(0, 1000);
  if (!message) return { ok: false, error: "Type a message first." };
  const state = await readState();
  if (!restockById(state, restockId)) return { ok: false, error: "This purchase no longer exists." };
  return tellZeke(restockId, `The buyer, about purchase ${restockId}: ${message}`);
}

export async function runStockCheck(): Promise<TellResult> {
  const result = await tellZeke(null, "[App] The buyer asked for a stock check now. Check stock and propose restocks for low items.");
  refresh();
  return result;
}

/** Build a shortlist immediately from directory + vetted Dubai candidate if the agent hasn't proposed one yet. */
export async function proposeDemoShortlist(restockId: string): Promise<TellResult> {
  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r || r.status !== "approved" || r.shortlist?.status === "proposed") return;
    const item = itemById(s, r.itemId);
    const itemName = r.request?.need ?? item?.name ?? r.itemId;
    const unit = r.request?.unit ?? item?.unit ?? "units";
    const words = itemName.toLowerCase().split(/\W+/).filter((w) => w.length > 2);

    const approved = s.suppliers.filter((sup) => sup.approved);
    const ranked = [...approved].sort((a, b) => {
      const aMatch = words.some((w) => a.categories.toLowerCase().includes(w)) ? 1 : 0;
      const bMatch = words.some((w) => b.categories.toLowerCase().includes(w)) ? 1 : 0;
      return bMatch - aMatch;
    });
    const picked = ranked.slice(0, 2);

    if (r.request?.includeNewSuppliers) {
      let candidate = s.suppliers.find((sup) => sup.id === "emirates-clinic-supply");
      if (!candidate) {
        candidate = {
          id: "emirates-clinic-supply",
          name: "Emirates Clinic & Office Supply",
          initials: "EC",
          contact: "Nadia Al Mansoori, B2B desk",
          email: "quotes@emiratesclinicsupply.example",
          phone: "+971 4 555 0174",
          preferredChannel: "email",
          categories: `${itemName.toLowerCase()}, clinic & office consumables`,
          itemIds: [r.itemId],
          approved: false,
          ordersThisYear: 0,
          onTime: "New",
          repliesIn: "~2h",
          notes: ["Dubai Healthcare City distributor; delivers next business day"],
          vettingNote: "Verified Dubai B2B distributor covering clinic and office consumables with AED invoicing.",
          sourceUrl: "https://dubai.ae",
          history: [],
        };
        s.suppliers.push(candidate);
      }
      picked.push(candidate);
    }

    const at = nowIso();
    r.supplierIds = picked.map((sup) => sup.id);
    r.shortlist = {
      status: "proposed",
      proposedAt: at,
      entries: picked.map((sup) => ({
        supplierId: sup.id,
        isNew: !sup.approved,
        channel: sup.preferredChannel,
        vettingNote: sup.approved
          ? `Approved supplier · ${sup.onTime} on-time · replies ${sup.repliesIn}`
          : (sup.vettingNote ?? "Vetted Dubai B2B supplier candidate"),
        draftMessage: rfqMessage({
          company: s.company,
          supplier: sup,
          itemName,
          quantity: r.quantity,
          unit,
          deadline: r.deadline,
        }),
      })),
    };
    r.timeline.push({ at, text: `Proposed ${picked.length} suppliers for your shortlist` });
    appendAudit(s, {
      actor: "zeke",
      action: "Proposed supplier shortlist",
      detail: `Shortlisted ${picked.map((sup) => sup.name).join(", ")} for ${r.quantity} ${unit} of ${itemName}. Waiting for buyer approval.`,
      restockId,
    });
  });
  refresh();
  return { ok: true };
}

/** Add a tracked stock item from the Stock page. */
export async function addStockItem(input: {
  name: string;
  unit: string;
  onHand: number;
  reorderPoint: number;
  usualQuantity?: number;
  lastUnitPrice?: number;
}): Promise<{ ok: boolean; error?: string }> {
  const name = input.name.trim();
  const unit = input.unit.trim() || "units";
  if (!name) return { ok: false, error: "Enter an item name." };
  if (!Number.isFinite(input.onHand) || input.onHand < 0) return { ok: false, error: "On-hand quantity must be 0 or more." };
  if (!Number.isFinite(input.reorderPoint) || input.reorderPoint < 0) return { ok: false, error: "Reorder level must be 0 or more." };

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || `item-${Date.now()}`;
  await updateState((s) => {
    const id = s.items.some((i) => i.id === slug) ? `${slug}-${Date.now().toString(36).slice(-3)}` : slug;
    const capacity = Math.max(input.reorderPoint * 3, input.onHand * 2, 20);
    const created: StockItem = {
      id,
      name,
      sku: `SKU-${id.slice(0, 6).toUpperCase()}`,
      unit,
      onHand: Math.round(input.onHand),
      reorderPoint: Math.round(input.reorderPoint),
      capacity: Math.round(capacity),
      dailyUse: Math.max(1, Math.round(input.reorderPoint / 5)),
      usualQuantity: Math.max(1, Math.round(input.usualQuantity ?? Math.max(input.reorderPoint * 2, 10))),
      lastUnitPrice: Math.max(1, Number(input.lastUnitPrice ?? 25)),
      tracked: true,
    };
    s.items.push(created);
    appendAudit(s, {
      actor: "buyer",
      action: `Added stock item ${created.name}`,
      detail: `Tracking ${created.name} (${created.onHand} ${created.unit} on hand, reorder at ${created.reorderPoint}).`,
    });
  });
  refresh();
  return { ok: true };
}

/** Update details, on-hand quantity, and reorder point for an existing stock item. */
export async function updateStockItem(
  itemId: string,
  patch: {
    name?: string;
    unit?: string;
    sku?: string;
    onHand: number;
    reorderPoint: number;
    usualQuantity?: number;
  },
): Promise<{ ok: boolean; error?: string }> {
  if (patch.name !== undefined && !patch.name.trim()) return { ok: false, error: "Item name cannot be empty." };
  if (!Number.isFinite(patch.onHand) || patch.onHand < 0) return { ok: false, error: "On-hand must be 0 or more." };
  if (!Number.isFinite(patch.reorderPoint) || patch.reorderPoint < 0) return { ok: false, error: "Reorder level must be 0 or more." };
  if (patch.usualQuantity !== undefined && (!Number.isFinite(patch.usualQuantity) || patch.usualQuantity <= 0)) {
    return { ok: false, error: "Usual reorder quantity must be greater than 0." };
  }

  let found = false;
  await updateState((s) => {
    const item = itemById(s, itemId);
    if (!item) return;
    found = true;
    if (patch.name?.trim()) item.name = patch.name.trim();
    if (patch.unit?.trim()) item.unit = patch.unit.trim();
    if (patch.sku?.trim()) item.sku = patch.sku.trim();
    item.onHand = Math.round(patch.onHand);
    item.reorderPoint = Math.round(patch.reorderPoint);
    if (patch.usualQuantity !== undefined) item.usualQuantity = Math.round(patch.usualQuantity);
    if (item.capacity < Math.max(item.onHand, item.reorderPoint)) {
      item.capacity = Math.max(item.onHand, item.reorderPoint) * 2;
    }
    appendAudit(s, {
      actor: "buyer",
      action: `Updated ${item.name} stock`,
      detail: `Set on hand to ${item.onHand} ${item.unit} and reorder level to ${item.reorderPoint} ${item.unit}.`,
    });
  });
  if (!found) return { ok: false, error: "Item not found." };
  refresh();
  return { ok: true };
}

/** Permanently remove a tracked stock item. */
export async function deleteStockItem(itemId: string): Promise<{ ok: boolean; error?: string }> {
  let deletedName: string | undefined;
  await updateState((s) => {
    const target = itemById(s, itemId);
    if (!target) return;
    deletedName = target.name;
    s.items = s.items.filter((i) => i.id !== itemId);
    appendAudit(s, {
      actor: "buyer",
      action: "Deleted stock item",
      detail: `Stopped tracking "${deletedName}" (${itemId}).`,
    });
  });
  if (!deletedName) return { ok: false, error: "Stock item not found." };
  refresh();
  return { ok: true };
}

export async function clearTestRequests(): Promise<{ ok: true; removed: number } | { ok: false; error: string }> {
  return refusalsAsResult("Couldn't clear the test requests.", async () => {
    const removed = await updateState((s) => {
      const keep = new Set<string>(SEED_RESTOCK_IDS);
      const before = s.restocks.length;
      s.restocks = s.restocks.filter((r) => keep.has(r.id));
      const count = before - s.restocks.length;
      refreshSeedPurchases(s);
      if (count > 0) {
        appendAudit(s, {
          actor: "buyer",
          action: "Cleared test requests",
          detail: `Removed ${count} non-demo test request${count === 1 ? "" : "s"} and refreshed demo profile details.`,
        });
      }
      return count;
    });
    refresh();
    return { ok: true as const, removed };
  });
}

export async function resetDemo(): Promise<{ ok: boolean; error?: string }> {
  return refusalsAsResult("Couldn't reset the demo.", async () => {
    await resetState();
    refresh();
    return { ok: true };
  });
}

/**
 * Re-date only the seeded demo purchases from today, so stale demo dates stop showing "At risk" or a
 * past due date. The owner's own purchases, suppliers and settings are untouched.
 */
export async function refreshDemoDates(): Promise<{ ok: boolean; refreshed: number; error?: string }> {
  try {
    const refreshed = await updateState((s) => refreshSeedPurchases(s));
    refresh();
    return { ok: true, refreshed: refreshed.length };
  } catch (error) {
    return { ok: false, refreshed: 0, error: error instanceof Error ? error.message : "Couldn't refresh the demo." };
  }
}

/* -------------------------------------------------------------------------- */
/*  Settings                                                                   */
/* -------------------------------------------------------------------------- */

export interface BusinessProfileInput {
  name: string;
  deliveryAddress: string;
  zekeEmail: string;
  zekeWhatsapp: string;
  orderLimit: number;
  vatPercent: number;
  maxChases: number;
}

/** The business profile: what goes on every PO and every message, and the spend cap Zeke enforces. */
export async function updateBusinessProfile(input: BusinessProfileInput): Promise<{ ok: boolean; error?: string }> {
  const name = input.name.trim();
  const address = input.deliveryAddress.trim();
  const email = input.zekeEmail.trim();
  if (!name) return { ok: false, error: "Add the business name." };
  if (!address) return { ok: false, error: "Add a delivery address. It goes on every purchase order." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Zeke's email doesn't look like an email address." };
  if (!(input.orderLimit > 0)) return { ok: false, error: "The spend cap must be above zero." };
  if (!(input.vatPercent >= 0 && input.vatPercent <= 50)) return { ok: false, error: "VAT should be between 0 and 50%." };
  if (!(Number.isInteger(input.maxChases) && input.maxChases >= 0 && input.maxChases <= 5)) return { ok: false, error: "Reminders must be a whole number from 0 to 5." };
  if (findPlaceholders(`${name} ${address} ${email}`).length) return { ok: false, error: "Replace the placeholder text in brackets first." };
  const resumed = await updateState((s) => {
    const before = s.company;
    const changes: string[] = [];
    if (before.orderLimit !== input.orderLimit) changes.push(`spend cap AED ${formatMoney(before.orderLimit)} → AED ${formatMoney(input.orderLimit)}`);
    if (before.deliveryAddress !== address) changes.push("delivery address");
    if (before.name !== name) changes.push("business name");
    s.company = {
      ...before,
      name,
      deliveryAddress: address,
      zekeEmail: email,
      zekeWhatsapp: input.zekeWhatsapp.trim(),
      orderLimit: Math.round(input.orderLimit),
      vatRate: Math.round(input.vatPercent * 100) / 10000,
      maxChases: input.maxChases,
    };
    appendAudit(s, { actor: "buyer", action: "Updated business profile", detail: changes.length ? `Changed ${changes.join(", ")}.` : "Saved the business profile." });
    // A higher cap resumes any purchase that stopped at the old one and now fits: the PO is drafted
    // for the buyer to review, never sent.
    const out: { id: string; award: AwardOutcome }[] = [];
    for (const r of s.restocks) {
      if (r.status !== "blocked" || !r.block) continue;
      const quote = r.quotes.find((q) => q.supplierId === r.block!.supplierId);
      if (!quote || poTotals({ quantity: r.quantity, unitPrice: quote.perUnit }, s.company.vatRate).total > s.company.orderLimit) continue;
      r.timeline.push({ at: nowIso(), text: `Your cap is now AED ${formatMoney(s.company.orderLimit)}, so Zeke compared the quotes again` });
      out.push({ id: r.id, award: reawardBlocked(s, r) });
    }
    return out;
  });
  refresh();
  for (const { id, award } of resumed) {
    await tellZeke(id, `[App] The buyer raised the spend cap to AED ${formatMoney(input.orderLimit)}, so restock ${id} is no longer over it. ${awardMessage(award)}`);
  }
  return { ok: true };
}

/** Which addresses are the owner's (real email), and whether anyone else may get real email. */
export async function updateEmailSettings(input: { ownerEmails: string[]; emailMode: "owner-only" | "everyone" }): Promise<{ ok: boolean; error?: string }> {
  const emails = [...new Set(input.ownerEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const bad = emails.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (bad) return { ok: false, error: `"${bad}" doesn't look like an email address.` };
  await updateState((s) => {
    s.company.ownerEmails = emails;
    s.company.emailMode = input.emailMode;
    appendAudit(s, {
      actor: "buyer",
      action: "Updated email settings",
      detail: `${emails.length} address${emails.length === 1 ? "" : "es"} on the test-mode allowlist; real email to ${input.emailMode === "everyone" ? "every supplier" : "allowlisted addresses only, others simulated"}.`,
    });
  });
  refresh();
  return { ok: true };
}

/**
 * Add a supplier's email to the test-mode allowlist, e.g. the owner's own Gmail used as a test
 * supplier contact, so sends to it go out for real while every other business stays simulated.
 * The supplier record itself is not changed.
 */
export async function allowInTestMode(supplierId: string): Promise<{ ok: boolean; error?: string }> {
  try {
    await updateState((s) => {
      const supplier = supplierById(s, supplierId);
      const email = supplier?.email.trim().toLowerCase() ?? "";
      if (!supplier || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("This supplier has no email address to allow.");
      const list = new Set((s.company.ownerEmails ?? []).map((e) => e.toLowerCase()));
      if (list.has(email)) return;
      s.company.ownerEmails = [...list, email];
      appendAudit(s, { actor: "buyer", action: "Allowed test contact", detail: `${email} (${supplier.name}) added to the test-mode allowlist; real email may reach it.`, supplierId });
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't update the allowlist." };
  }
  refresh();
  return { ok: true };
}

/** Send one real test email to one of the owner's own addresses, to prove delivery end to end. */
export async function sendTestEmail(to: string): Promise<{ ok: boolean; error?: string; simulated?: boolean; reason?: string }> {
  const state = await readState();
  const address = to.trim().toLowerCase();
  if (!ownerEmails(state.company).includes(address)) return { ok: false, error: "Add this address to your own addresses first." };
  const supplier = {
    id: "owner-test",
    name: state.company.name,
    initials: "ZK",
    contact: "You",
    email: address,
    phone: "",
    preferredChannel: "email" as const,
    categories: "",
    itemIds: [],
    approved: true,
    ordersThisYear: 0,
    onTime: "",
    repliesIn: "",
    notes: [],
    history: [],
  };
  try {
    const result = await sendFromZeke(
      supplier,
      "email",
      `Hello from Zeke, the purchasing assistant for ${state.company.name}. Quote requests and purchase orders for ${state.company.name} will come from this address, and supplier replies to it come back to Zeke. This note confirms the connection from Settings → Channels.`,
      state.company,
      { kind: "test" },
    );
    await updateState((s) => {
      appendAudit(s, { actor: "buyer", action: "Sent test email", detail: result.simulated ? `Simulated: ${result.simulatedReason ?? "not sent"}.` : `Delivered to Resend for ${address}.` });
    });
    return { ok: true, simulated: result.simulated, reason: result.simulatedReason };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "The email provider refused the send." };
  }
}

/** Send one real test WhatsApp message to a supplier on file to verify Meta Cloud API permissions and delivery. */
export async function sendTestWhatsapp(
  supplierId: string,
): Promise<{ ok: boolean; error?: string; simulated?: boolean; reason?: string; messageId?: string }> {
  const state = await readState();
  const supplier = supplierById(state, supplierId);
  if (!supplier || !supplier.phone) return { ok: false, error: "Supplier has no WhatsApp number on file." };
  try {
    const result = await sendFromZeke(
      supplier,
      "whatsapp",
      `Hello ${supplier.name}, this is a test message from Zeke for ${state.company.name} confirming WhatsApp is connected.`,
      state.company,
      { kind: "test" },
    );
    await updateState((s) => {
      appendAudit(s, {
        actor: "buyer",
        action: "Sent test WhatsApp",
        supplierId: supplier.id,
        detail: result.simulated
          ? `Simulated: ${result.simulatedReason ?? "not sent"}.`
          : `Delivered to WhatsApp (${result.providerMessageId ?? "accepted"}) for ${supplier.phone}.`,
      });
    });
    return { ok: true, simulated: result.simulated, reason: result.simulatedReason, messageId: result.providerMessageId };
  } catch (error) {
    const raw = error instanceof Error ? error.message : String(error);
    return { ok: false, error: failureText({ channel: "whatsapp", error: raw }) };
  }
}

/** Check or create Zeke's RFQ Utility template on the configured Meta WhatsApp Business Account. */
export async function provisionWhatsappTemplate() {
  const result = await ensureRfqTemplate();
  if (result.ok) {
    await updateState((s) => {
      appendAudit(s, {
        actor: "buyer",
        action: result.created ? "Created WhatsApp template" : "Checked WhatsApp template",
        detail: `${result.name ?? "zeke_rfq"} [${result.language ?? "en_US"}]: ${result.status ?? "UNKNOWN"}.`,
      });
    });
    refresh();
  }
  return result;
}

/** Zeke's email, WhatsApp and phone, for the side panel (which is a client component). */
export async function getZekeIdentity(): Promise<ZekeIdentity[]> {
  return zekeIdentity((await readState()).company);
}

/** What Zeke's agents may do on their own. Sending quote requests and POs always needs the owner. */
export async function updateAgentSettings(patch: Partial<AgentSettings>): Promise<{ ok: boolean; error?: string }> {
  const keys: (keyof AgentSettings)[] = ["stockWatch", "discoverByDefault", "autoAward"];
  const clean = Object.fromEntries(Object.entries(patch).filter(([k, v]) => keys.includes(k as keyof AgentSettings) && typeof v === "boolean"));
  if (!Object.keys(clean).length) return { ok: false, error: "Nothing to change." };
  await updateState((s) => {
    s.company.agents = { ...(s.company.agents ?? {}), ...clean };
    appendAudit(s, {
      actor: "buyer",
      action: "Updated agent settings",
      detail: Object.entries(clean).map(([k, v]) => `${k} ${v ? "on" : "off"}`).join(", "),
    });
  });
  refresh();
  return { ok: true };
}

/** The buyer's thumbs up or down on one of Zeke's chat replies, kept in the audit log for review. */
export async function rateReply(rating: "up" | "down", excerpt: string, note?: string): Promise<{ ok: boolean }> {
  const text = excerpt.replace(/```openui[\s\S]*?(```|$)/g, "").replace(/\s+/g, " ").trim().slice(0, 160);
  await updateState((s) => {
    appendAudit(s, {
      actor: "buyer",
      action: rating === "up" ? "Liked a Zeke reply" : "Flagged a Zeke reply",
      detail: `${text || "(a reply with blocks only)"}${note?.trim() ? ` — "${note.trim().slice(0, 300)}"` : ""}`,
    });
  });
  return { ok: true };
}

/** Save a named filter view for Purchases or Suppliers. */
export async function saveView(
  input: Omit<SavedView, "id">,
): Promise<{ ok: boolean; view?: SavedView; error?: string }> {
  const name = input.name.trim();
  if (!name) return { ok: false, error: "Give the view a name." };
  const view = await updateState((s) => {
    s.savedViews ??= [];
    const created: SavedView = { ...input, id: newId("view"), name };
    s.savedViews.push(created);
    return created;
  });
  refresh();
  return { ok: true, view };
}

/** Delete a saved filter view. */
export async function deleteSavedView(viewId: string): Promise<{ ok: boolean }> {
  await updateState((s) => {
    s.savedViews = (s.savedViews ?? []).filter((v) => v.id !== viewId);
  });
  refresh();
  return { ok: true };
}

/** Update Omnea-style supplier intelligence metadata & custom fields. */
export async function updateSupplierMetadata(
  supplierId: string,
  patch: {
    preferred?: boolean;
    /** `null` clears it: nobody has assessed this supplier. */
    riskTier?: "low" | "moderate" | "high" | null;
    paymentTerms?: string;
    leadTimeSla?: string;
    tags?: string[];
    customFields?: { key: string; value: string }[];
  },
): Promise<{ ok: boolean; error?: string }> {
  let found = false;
  await updateState((s) => {
    const sup = supplierById(s, supplierId);
    if (!sup) return;
    found = true;
    if (patch.preferred !== undefined) sup.preferred = patch.preferred;
    if (patch.riskTier !== undefined) sup.riskTier = patch.riskTier ?? undefined;
    if (patch.paymentTerms !== undefined) sup.paymentTerms = patch.paymentTerms.trim() || undefined;
    if (patch.leadTimeSla !== undefined) sup.leadTimeSla = patch.leadTimeSla.trim() || undefined;
    if (patch.tags !== undefined) sup.tags = patch.tags.map((t) => t.trim()).filter(Boolean);
    if (patch.customFields !== undefined) {
      sup.customFields = patch.customFields
        .map((f) => ({ key: f.key.trim(), value: f.value.trim() }))
        .filter((f) => f.key && f.value);
    }
    appendAudit(s, {
      actor: "buyer",
      action: "Updated supplier terms",
      detail: `${sup.name}${sup.preferred ? " · Preferred" : ""}${sup.riskTier ? ` · Risk: ${sup.riskTier}` : ""}`,
      supplierId,
    });
  });
  if (!found) return { ok: false, error: "Supplier not found." };
  refresh();
  return { ok: true };
}

/** Save configurable spend-tier approval rules (Settings → Policies & digests). */
export async function saveApprovalRules(rules: ApprovalRule[]): Promise<{ ok: boolean; error?: string }> {
  const cleaned = rules
    .map((r) => ({
      id: r.id || newId("rule"),
      name: r.name.trim(),
      minAmount: Math.max(0, Number(r.minAmount) || 0),
      maxAmount: r.maxAmount !== undefined && Number.isFinite(r.maxAmount) ? Math.max(0, Number(r.maxAmount)) : undefined,
      approvers: r.approvers.map((a) => a.trim()).filter(Boolean),
      autoApprove: Boolean(r.autoApprove),
    }))
    .filter((r) => r.name);
  if (cleaned.length === 0) return { ok: false, error: "Keep at least one approval tier." };

  await updateState((s) => {
    s.company.approvalRules = cleaned;
    appendAudit(s, {
      actor: "buyer",
      action: "Updated approval policy matrix",
      detail: `${cleaned.length} approval tier${cleaned.length === 1 ? "" : "s"} configured.`,
    });
  });
  refresh();
  return { ok: true };
}

/** Save per-topic notification & digest preferences. */
export async function saveNotificationPrefs(prefs: NotificationPrefs): Promise<{ ok: boolean }> {
  await updateState((s) => {
    s.company.notificationPrefs = prefs;
    appendAudit(s, {
      actor: "buyer",
      action: "Updated notification preferences",
      detail: `PO ready: ${prefs.poReady}, Supplier reply: ${prefs.supplierReply}, Over cap: ${prefs.overCap}, Low stock: ${prefs.lowStock}.`,
    });
  });
  refresh();
  return { ok: true };
}

/** Mark all in-app notifications as read. */
export async function markNotificationsRead(): Promise<{ ok: boolean }> {
  await updateState((s) => {
    s.notificationsReadAt = nowIso();
  });
  refresh();
  return { ok: true };
}

/** Auto-save or update an in-progress purchase request draft. */
export async function saveRequestDraft(
  draft: Omit<RequestDraft, "id" | "updatedAt"> & { id?: string },
): Promise<{ ok: boolean; draftId: string }> {
  const draftId = await updateState((s) => {
    s.drafts ??= [];
    const at = nowIso();
    const id = draft.id || newId("draft");
    const next: RequestDraft = { ...draft, id, updatedAt: at };
    const idx = s.drafts.findIndex((d) => d.id === id);
    if (idx >= 0) s.drafts[idx] = next;
    else s.drafts.unshift(next);
    if (s.drafts.length > 12) s.drafts = s.drafts.slice(0, 12);
    return id;
  });
  refresh();
  return { ok: true, draftId };
}

/** Delete a saved purchase request draft. */
export async function deleteRequestDraft(draftId: string): Promise<{ ok: boolean }> {
  await updateState((s) => {
    s.drafts = (s.drafts ?? []).filter((d) => d.id !== draftId);
  });
  refresh();
  return { ok: true };
}

/**
 * Record one role's sign-off on a draft PO against the configured Approval Policy Matrix tier.
 * Once every required role in the matched tier has signed off, automatically approves & sends the PO.
 */
export async function approvePoRole(
  restockId: string,
  role: string,
): Promise<TellResult & { fullyApproved?: boolean }> {
  return refusalsAsResult("Couldn't record the approval.", async () => {
    const outcome = await updateState((s) => {
      const r = restockById(s, restockId);
      if (!r?.po || r.status !== "po-review" || (r.po.status !== "draft" && r.po.status !== "held")) {
        throw new Error("This purchase order isn't waiting for approval any more.");
      }
      const blockers = poBlockers(s.company, r.po, senderAddress(s.company));
      if (blockers.length) throw new Error(`Can't approve yet. ${blockers.join(" ")}`);
      if (poTotals(r.po, s.company.vatRate).total > s.company.orderLimit) {
        throw new Error(`Can't approve: this order is over your ${s.company.currency} ${s.company.orderLimit.toLocaleString("en-US")} cap. Lower the quantity or raise the cap in Settings.`);
      }

      const at = nowIso();
      const total = poTotals(r.po, s.company.vatRate).total;
      const rule = matchApprovalRule(s.company, total);
      r.po.approvals ??= [];
      if (!r.po.approvals.some((a) => a.role.toLowerCase() === role.toLowerCase())) {
        r.po.approvals.push({ role, approvedAt: at });
        r.timeline.push({ at, text: `${role} signed off on ${r.po.number}` });
        appendAudit(s, {
          actor: "buyer",
          action: `${role} approved ${r.po.number}`,
          detail: `Signed off under "${rule.name}" policy tier.`,
          restockId,
          supplierId: r.po.supplierId,
        });
      }

      const signedRoles = new Set(r.po.approvals.map((a) => a.role.toLowerCase()));
      const allSigned = rule.autoApprove || rule.approvers.every((req) => signedRoles.has(req.toLowerCase()));

      if (allSigned) {
        r.po.status = "approved";
        r.po.approvedAt = at;
        r.timeline.push({ at, text: `All required approvals complete — sending ${r.po.number}` });
        const winner = supplierById(s, r.po.supplierId)?.name ?? r.po.supplierId;
        const needName = r.request?.need ?? itemById(s, r.itemId)?.name ?? r.itemId;
        recordPlaybookLesson(s, {
          source: "learned",
          category: "supplier",
          rule: `Approved ${winner} for ${needName} at ${s.company.currency} ${r.po.unitPrice.toFixed(2)}/unit (${r.po.payment}).`,
          supplierId: r.po.supplierId,
          restockId,
        });
      }

      return { poNumber: r.po.number, allSigned };
    });

    refresh();
    if (!outcome.allSigned) return { ok: true, fullyApproved: false };

    try {
      const out = await sendPurchaseOrder(restockId);
      refresh();
      if (out.kind === "sent") {
        await tellZeke(
          restockId,
          `[App] All policy approvals completed for ${outcome.poNumber} and the app sent it to the supplier${out.result.simulated ? ` (simulated: ${out.result.simulatedReason ?? "not sent"})` : ""}. Don't call send_po.`,
        );
        return { ok: true, fullyApproved: true };
      }
      return { ok: false, error: out.reason, fullyApproved: true };
    } catch (error) {
      refresh();
      return {
        ok: false,
        fullyApproved: true,
        error: error instanceof Error ? `Approved, but sending failed: ${error.message}` : "Approved, but sending failed.",
      };
    }
  });
}

/**
 * Mark a sent PO as received: automatically replenishes tracked stock onHand, updates lastUnitPrice,
 * updates the supplier's onTime & ordersThisYear metrics, and records any late/damage lesson in Context Memory.
 */
export async function markOrderReceived(
  restockId: string,
  input: { quantityReceived: number; onTime: boolean; conditionNote?: string },
): Promise<{ ok: boolean; stockUpdated?: boolean; error?: string }> {
  if (!Number.isInteger(input.quantityReceived) || input.quantityReceived <= 0) {
    return { ok: false, error: "Enter a whole number greater than 0 for quantity received." };
  }
  const note = input.conditionNote?.trim() || undefined;
  const result = { found: false, stockUpdated: false };

  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r?.po || r.status !== "sent") return;
    result.found = true;
    const at = nowIso();
    const alreadyReceived = Boolean(r.delivery);
    const item = itemById(s, r.itemId);
    let stockUpdated = false;

    if (item && !alreadyReceived) {
      item.onHand += input.quantityReceived;
      if (r.po.unitPrice > 0) item.lastUnitPrice = r.po.unitPrice;
      if (item.capacity < item.onHand) item.capacity = Math.max(item.capacity, Math.round(item.onHand * 1.25));
      stockUpdated = true;
    }

    const sup = supplierById(s, r.po.supplierId);
    if (sup && !alreadyReceived) {
      sup.ordersThisYear = (sup.ordersThisYear ?? 0) + 1;
      const parts = sup.onTime.split("/").map(Number);
      const done = Number.isFinite(parts[0]) ? parts[0]! : 0;
      const total = Number.isFinite(parts[1]) ? parts[1]! : 0;
      sup.onTime = `${done + (input.onTime ? 1 : 0)}/${total + 1}`;
      sup.history.unshift({
        channel: "po",
        title: `Delivered ${r.po.number}`,
        meta: `${input.quantityReceived} received · ${input.onTime ? "On time" : "Late"}${note ? ` · ${note}` : ""}`,
        at,
      });
    }

    r.delivery = {
      receivedAt: at,
      quantityReceived: input.quantityReceived,
      onTime: input.onTime,
      conditionNote: note,
      stockUpdated: alreadyReceived ? Boolean(r.delivery?.stockUpdated) : stockUpdated,
    };

    const summary = `Marked ${r.po.number} received (${input.quantityReceived} units, ${input.onTime ? "on time" : "late"})${stockUpdated && item ? ` — updated ${item.name} stock to ${item.onHand} ${item.unit}` : ""}`;
    r.timeline.push({ at, text: summary });
    appendAudit(s, {
      actor: "buyer",
      action: `Received ${r.po.number}`,
      detail: `${summary}${note ? `. Note: ${note}` : ""}`,
      restockId,
      supplierId: r.po.supplierId,
    });

    if (!input.onTime || input.quantityReceived < r.po.quantity || note) {
      recordPlaybookLesson(s, {
        source: "learned",
        category: "delivery",
        rule: `${sup?.name ?? r.po.supplierId} on ${r.po.number}: ${input.onTime ? "on time" : "delivered late"}${input.quantityReceived < r.po.quantity ? ` (short-shipped ${input.quantityReceived}/${r.po.quantity})` : ""}${note ? ` — ${note}` : ""}.`,
        supplierId: r.po.supplierId,
        restockId,
      });
    }

    result.stockUpdated = stockUpdated;
  });

  if (!result.found) return { ok: false, error: "Sent PO not found." };
  refresh();
  return { ok: true, stockUpdated: result.stockUpdated };
}

/**
 * Deterministic 3-way invoice check against the PO total incl. VAT (within 0.50 currency rounding tolerance).
 */
export async function checkOrderInvoice(
  restockId: string,
  input: { invoiceNumber: string; amountInclVat: number; note?: string },
): Promise<{ ok: boolean; status?: "matched" | "variance"; varianceAmount?: number; error?: string }> {
  const num = input.invoiceNumber.trim();
  if (!num) return { ok: false, error: "Enter the supplier's invoice number." };
  if (!Number.isFinite(input.amountInclVat) || input.amountInclVat <= 0) {
    return { ok: false, error: "Enter a valid invoice total greater than 0." };
  }

  const out: { found: boolean; status?: "matched" | "variance"; varianceAmount?: number } = { found: false };
  await updateState((s) => {
    const r = restockById(s, restockId);
    if (!r?.po) return;
    out.found = true;
    const at = nowIso();
    const expected = Math.round(poTotals(r.po, s.company.vatRate).total * 100) / 100;
    const actual = Math.round(input.amountInclVat * 100) / 100;
    const variance = Math.round((actual - expected) * 100) / 100;
    const status: "matched" | "variance" = Math.abs(variance) <= 0.5 ? "matched" : "variance";

    r.invoice = {
      number: num,
      amountInclVat: actual,
      expectedInclVat: expected,
      checkedAt: at,
      status,
      varianceAmount: variance,
      note: input.note?.trim() || undefined,
    };

    const desc =
      status === "matched"
        ? `Invoice ${num} matched ${r.po.number} (${s.company.currency} ${formatMoney(actual)} incl. VAT)`
        : `Invoice ${num} variance on ${r.po.number}: billed ${s.company.currency} ${formatMoney(actual)} vs PO ${s.company.currency} ${formatMoney(expected)} (${variance > 0 ? "+" : ""}${s.company.currency} ${formatMoney(variance)})`;

    r.timeline.push({ at, text: desc });
    appendAudit(s, {
      actor: "buyer",
      action: status === "matched" ? `Invoice matched (${num})` : `Invoice variance (${num})`,
      detail: desc,
      restockId,
      supplierId: r.po.supplierId,
    });

    if (status === "variance" && variance > 0) {
      const supName = supplierById(s, r.po.supplierId)?.name ?? r.po.supplierId;
      recordPlaybookLesson(s, {
        source: "learned",
        category: "pricing",
        rule: `${supName} billed +${s.company.currency} ${formatMoney(variance)} above ${r.po.number} on invoice ${num} — verify invoice totals before paying.`,
        supplierId: r.po.supplierId,
        restockId,
      });
    }

    out.status = status;
    out.varianceAmount = variance;
  });

  if (!out.found) return { ok: false, error: "Purchase order not found." };
  refresh();
  return { ok: true, status: out.status, varianceAmount: out.varianceAmount };
}

/**
 * Send a 1-click benchmark-backed counter-offer to a supplier via their preferred channel (Email / WhatsApp / Phone).
 */
export async function sendCounterOffer(
  restockId: string,
  supplierId: string,
  input: { targetPrice?: number; message: string },
): Promise<TellResult & { simulated?: boolean }> {
  const message = input.message.trim();
  if (!message) return { ok: false, error: "Counter-offer message cannot be empty." };

  const state = await readState();
  const r = restockById(state, restockId);
  const sup = supplierById(state, supplierId);
  if (!r || !sup) return { ok: false, error: "Purchase or supplier not found." };

  const channel = r.quotes.find((q) => q.supplierId === supplierId)?.channel ?? sup.preferredChannel;
  const itemName = r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId;
  let sent;
  try {
    sent = await sendFromZeke(sup, channel, message, state.company, {
      kind: "reply",
      about: `${itemName} × ${r.quantity}`,
      reference: restockId,
    });
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Could not send counter-offer." };
  }

  await updateState((s) => {
    const target = restockById(s, restockId);
    if (!target) return;
    const at = nowIso();
    target.emailReplies.push({
      id: newId("neg"),
      supplierId,
      channel,
      to: sent.to,
      text: message,
      sentAt: at,
      simulated: sent.simulated,
      providerMessageId: sent.providerMessageId,
    });
    const priceNote = input.targetPrice ? ` (target ${s.company.currency} ${input.targetPrice.toFixed(2)}/unit)` : "";
    target.timeline.push({
      at,
      text: `Sent counter-offer to ${sup.name}${priceNote} via ${channel}${sent.simulated ? " · simulated" : ""}`,
    });
    appendAudit(s, {
      actor: "buyer",
      action: "Sent counter-offer",
      detail: `Counter-offer to ${sup.name}${priceNote}: ${message.slice(0, 140)}`,
      restockId,
      supplierId,
    });
  });

  refresh();
  await tellZeke(
    restockId,
    `[App] The buyer sent a counter-offer to ${sup.name}${input.targetPrice ? ` targeting ${state.company.currency} ${input.targetPrice.toFixed(2)}/unit` : ""}. Watch for their revised quote and update the comparison when they reply.`,
  );
  return { ok: true, simulated: sent.simulated };
}
