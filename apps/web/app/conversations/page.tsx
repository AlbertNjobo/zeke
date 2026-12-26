import type { Metadata } from "next";
import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge } from "@/components/zeke/orchestra";
import { PurchasesWorkspace, type PurchaseRowItem } from "@/components/zeke/purchases-workspace";
import { getState } from "@/lib/zeke/server";
import { daysLate, formatDeadlineShort, formatMoney, itemById, needsBuyer, pendingDecisions, poTotals, purchaseCounts, lateLabel, purchaseProgress, purchaseRisk, quoteCounts, supplierById, type Channel } from "@/lib/zeke/views";

export const metadata: Metadata = { title: "Purchases" };

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, { label: string; tone: "attention" | "error" | "success" | "neutral" }> = {
  proposed: { label: "Needs approval", tone: "attention" },
  approved: { label: "Finding suppliers", tone: "neutral" },
  collecting: { label: "Collecting quotes", tone: "success" },
  "po-review": { label: "PO ready", tone: "attention" },
  blocked: { label: "Over cap", tone: "error" },
  sent: { label: "PO sent", tone: "success" },
  skipped: { label: "Dropped", tone: "neutral" },
};

export default async function ConversationsPage() {
  const state = await getState();
  const purchases = [...state.restocks].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  // The same counts the rail badge and Overview read, so every number about purchases agrees.
  const counts = purchaseCounts(state);

  const rows: PurchaseRowItem[] = purchases.map((r) => {
    const item = itemById(state, r.itemId);
    const risk = purchaseRisk(state, r);
    const decisions = pendingDecisions(r);
    const baseStatus =
      r.status === "approved" && r.shortlist?.status === "proposed"
        ? { label: "Shortlist ready", tone: "attention" as const }
        : // An open supplier question comes before the PO, as it does on Overview.
          decisions[0]?.kind === "question"
          ? { label: "Question", tone: "attention" as const }
        : (STATUS_LABEL[r.status] ?? { label: r.status, tone: "neutral" as const });
    const needsAction = needsBuyer(r);
    const failedSend = decisions.some((d) => d.kind === "retry");
    const late = daysLate(r);
    const quotes = quoteCounts(r);
    const steps = purchaseProgress(state, r);
    const activeIdx = steps.findIndex((s) => s.state !== "done");
    const stepPos = activeIdx >= 0 ? activeIdx + 1 : steps.length;
    const stepLabel = activeIdx >= 0 ? steps[activeIdx]?.label : "Completed";
    const title = r.request?.need ?? item?.name ?? "Item";
    const unit = r.request?.unit ?? item?.unit ?? "units";
    const channels: Channel[] =
      r.rfqs.length > 0
        ? r.rfqs.filter((q) => !q.failed).map((q) => q.channel)
        : r.supplierIds
            .map((id) => supplierById(state, id)?.preferredChannel)
            .filter((c): c is Channel => Boolean(c));

    const bucket: PurchaseRowItem["bucket"] =
      r.status === "sent" || r.status === "skipped" ? "done" : needsAction ? "needs" : "zeke";

    return {
      id: r.id,
      href: `/conversations/${r.id}`,
      title,
      subtitle: `${r.quantity} ${unit} · ${r.origin === "request" ? "Request" : "Reorder"}`,
      origin: r.origin ?? "stock",
      bucket,
      statusLabel: failedSend ? "Send failed" : risk.atRisk ? "At risk" : baseStatus.label,
      statusTone: failedSend ? "error" : risk.atRisk ? "attention" : baseStatus.tone,
      stepText: activeIdx < 0 ? (r.status === "skipped" ? "Nothing was sent" : "All steps done") : steps.length > 0 ? `Step ${stepPos}/${steps.length} · ${stepLabel}` : baseStatus.label,
      quotesText: quotes.expected
        ? `${quotes.received}/${quotes.expected} quotes${quotes.failed ? ` · ${quotes.failed} failed` : ""}`
        : quotes.failed
          ? `${quotes.failed} failed`
          : r.status === "sent"
            ? "No quotes"
            : r.status === "skipped"
              ? "Not asked"
              : "Not asked yet",
      quotesTone: quotes.failed ? "attention" : quotes.received > 0 ? "success" : "neutral",
      // The real figure once there is one; before that, an estimate that says so.
      amountText:
        r.status === "blocked" && r.block
          ? `AED ${formatMoney(r.block.total)}`
          : r.po
            ? `AED ${formatMoney(poTotals(r.po, state.company.vatRate).total)}`
            : r.estimate > 0
              ? `~AED ${formatMoney(r.estimate)}`
              : "After quotes",
      dueText:
        r.status === "sent" && r.po && !r.delivery
          ? formatDeadlineShort(r.po.deliverBy, r.po.draftedAt)
          : r.status === "sent" || r.status === "skipped"
            ? "—"
            : formatDeadlineShort(r.deadline, r.createdAt),
      lateText: late ? lateLabel(late) : undefined,
      channels,
      actionLabel: needsAction ? "Review" : "Open",
    };
  });

  return (
    <AppShell>
      <PageHeader title="Purchases" actions={<NewRequestButton />}>
        {counts.needsYou ? (
          <ReviewBadge tone="attention">
            {counts.needsYou} need{counts.needsYou === 1 ? "s" : ""} you
          </ReviewBadge>
        ) : null}
        <span className="text-body-2-regular text-text-secondary max-md:hidden">
          Track every purchase step-by-step across email, WhatsApp, and phone
        </span>
      </PageHeader>

      <div className="mx-auto flex w-full max-w-320 flex-col gap-6 px-5 py-6 md:px-8">
        <PurchasesWorkspace
          rows={rows}
          savedViews={(state.savedViews ?? []).filter((v) => v.scope === "purchases")}
        />
      </div>
    </AppShell>
  );
}
