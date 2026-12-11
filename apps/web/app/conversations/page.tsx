import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge } from "@/components/zeke/orchestra";
import { PurchasesWorkspace, type PurchaseRowItem } from "@/components/zeke/purchases-workspace";
import { getState } from "@/lib/zeke/server";
import { formatDeadline, formatMoney, itemById, needsBuyer, pendingDecisions, purchaseCounts, purchaseProgress, purchaseRisk, quoteCounts, supplierById, type Channel } from "@/lib/zeke/views";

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
    const baseStatus =
      r.status === "approved" && r.shortlist?.status === "proposed"
        ? { label: "Shortlist ready", tone: "attention" as const }
        : (STATUS_LABEL[r.status] ?? { label: r.status, tone: "neutral" as const });
    const needsAction = needsBuyer(r);
    const failedSend = pendingDecisions(r).some((d) => d.kind === "retry");
    const quotes = quoteCounts(r);
    const steps = purchaseProgress(state, r);
    const activeIdx = steps.findIndex((s) => s.state !== "done");
    const stepPos = activeIdx >= 0 ? activeIdx + 1 : steps.length;
    const stepLabel = activeIdx >= 0 ? steps[activeIdx]?.label : "Completed";
    const title = r.request?.need ?? item?.name ?? r.itemId;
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
      stepText: steps.length > 0 ? `Step ${stepPos}/${steps.length} · ${stepLabel}` : baseStatus.label,
      quotesText: quotes.expected
        ? `${quotes.received}/${quotes.expected} quotes${quotes.failed ? ` · ${quotes.failed} failed` : ""}`
        : quotes.failed
          ? `${quotes.failed} failed`
          : "Not asked yet",
      quotesTone: quotes.failed ? "attention" : quotes.received > 0 ? "success" : "neutral",
      amountText: r.estimate > 0 ? `AED ${formatMoney(r.estimate)}` : "After quotes",
      dueText: r.status === "sent" || r.status === "skipped" ? "—" : formatDeadline(r.deadline, r.createdAt),
      channels,
      actionLabel: needsAction ? "Review" : "Open",
    };
  });

  return (
    <AppShell>
      <PageHeader actions={<NewRequestButton />}>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Purchases</h1>
        {counts.needsYou ? (
          <ReviewBadge tone="attention">
            {counts.needsYou} need{counts.needsYou === 1 ? "s" : ""} you
          </ReviewBadge>
        ) : null}
        <span className="text-body-2-regular text-text-secondary">
          Track every purchase step-by-step across email, WhatsApp, and phone
        </span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-6 px-5 py-6 md:px-8">
        <PurchasesWorkspace
          rows={rows}
          savedViews={(state.savedViews ?? []).filter((v) => v.scope === "purchases")}
        />
      </div>
    </AppShell>
  );
}
