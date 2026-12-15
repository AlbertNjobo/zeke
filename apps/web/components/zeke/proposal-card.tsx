"use client";

import { RiCheckLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { approveRestock, skipRestock } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";

interface ProposalCardProps {
  restockId: string;
  itemName: string;
  onHand: number;
  reorderPoint: number;
  unit: string;
  quantity: number;
  supplierCount: number;
  estimate: string;
}

/** A restock proposal answered right on Overview. Asking for quotes spends nothing; the PO still waits for its own review. */
export function ProposalCard(p: ProposalCardProps) {
  const [pending, start] = useTransition();
  const [busyAction, setBusyAction] = useState<"approve" | "skip" | null>(null);
  const [done, setDone] = useState<string>();
  const [error, setError] = useState<string>();

  function act(kind: "approve" | "skip") {
    setError(undefined);
    setBusyAction(kind);
    start(async () => {
      try {
        const result = kind === "approve" ? await approveRestock(p.restockId) : await skipRestock(p.restockId);
        if (!result.ok) {
          setError(result.error ?? "Action failed. Try again.");
        } else {
          setDone(kind === "approve" ? "Approved — Zeke is preparing the shortlist." : "Skipped. Nothing was sent.");
        }
      } catch {
        setError("Could not save your decision. Try again.");
      } finally {
        setBusyAction(null);
      }
    });
  }

  return (
    <TrayCard
      attention={!done}
      footer={
        done ? (
          <p className="flex items-center gap-1.5 text-body-2-medium text-state-success-text" role="status" aria-live="polite">
            <RiCheckLine className="size-4 text-state-success-mark" aria-hidden />
            {done}
          </p>
        ) : (
          <>
            <span className="text-caption-1-regular text-text-secondary">Asking costs nothing · PO waits for approval</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="small" disabled={pending} isLoading={busyAction === "skip"} onClick={() => act("skip")}>
                {busyAction === "skip" ? "Skipping…" : "Skip"}
              </Button>
              <Button size="small" disabled={pending} isLoading={busyAction === "approve"} onClick={() => act("approve")}>
                {busyAction === "approve" ? "Approving…" : "Ask for quotes"}
              </Button>
            </div>
          </>
        )
      }
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="truncate text-headline-medium text-text-primary">{p.itemName}</h3>
          <p className="text-body-2-regular text-text-secondary">
            Restock {p.quantity} {p.unit} from {p.supplierCount} {p.supplierCount === 1 ? "supplier" : "suppliers"}.
          </p>
        </div>
        <ReviewBadge tone={done ? "success" : "attention"}>{done ? "Handled" : "To review"}</ReviewBadge>
      </div>

      <div className="flex flex-col">
        <StatRow first label="On hand" value={`${p.onHand} ${p.unit}`} dot="attention" />
        <StatRow label="Reorder point" value={`${p.reorderPoint} ${p.unit}`} />
        <StatRow label="Est. total" value={p.estimate} />
      </div>

      {error ? (
        <p role="alert" className="text-body-2-regular text-text-error-primary">
          {error}
        </p>
      ) : null}
    </TrayCard>
  );
}
