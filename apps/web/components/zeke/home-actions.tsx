"use client";

import { RiRefreshLine, RiSearchEyeLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { resetDemo, runStockCheck } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";

export function HomeActions() {
  const [pending, start] = useTransition();
  const [busyAction, setBusyAction] = useState<"reset" | "stock" | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string }>();

  function handleResetClick() {
    if (!confirmReset) {
      setConfirmReset(true);
      setNotice(undefined);
      return;
    }
    setConfirmReset(false);
    setBusyAction("reset");
    start(async () => {
      try {
        await resetDemo();
        setNotice({ tone: "ok", text: "Demo data reset." });
      } catch (e) {
        setNotice({ tone: "error", text: e instanceof Error ? e.message : "Could not reset demo. Try again." });
      } finally {
        setBusyAction(null);
      }
    });
  }

  function handleStockCheck() {
    setConfirmReset(false);
    setBusyAction("stock");
    start(async () => {
      try {
        const result = await runStockCheck();
        setNotice(
          result.ok
            ? { tone: "ok", text: "Stock check started." }
            : { tone: "error", text: result.error ?? "Stock check failed. Try again." },
        );
      } catch (e) {
        setNotice({ tone: "error", text: e instanceof Error ? e.message : "Stock check failed. Try again." });
      } finally {
        setBusyAction(null);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {notice ? (
        <span
          role={notice.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          className={
            notice.tone === "error"
              ? "text-body-2-regular text-text-error-primary"
              : "text-body-2-regular text-state-success-text"
          }
        >
          {notice.text}
        </span>
      ) : null}
      <Button
        variant="secondary"
        size="small"
        leadingIcon={RiRefreshLine}
        disabled={pending}
        onClick={handleResetClick}
        onBlur={() => setConfirmReset(false)}
      >
        {busyAction === "reset" ? "Resetting…" : confirmReset ? "Confirm reset?" : "Reset demo"}
      </Button>
      <Button
        variant="secondary"
        size="small"
        leadingIcon={RiSearchEyeLine}
        disabled={pending}
        onClick={handleStockCheck}
      >
        {busyAction === "stock" ? "Checking…" : "Run stock check"}
      </Button>
    </div>
  );
}
