"use client";

import { RiArrowDownSLine, RiCalendarCheckLine, RiFlaskLine, RiRefreshLine, RiSearchEyeLine } from "@remixicon/react";
import { useState, useTransition } from "react";
import { refreshDemoDates, resetDemo, runStockCheck } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { Popover, PopoverHeader, PopoverTrigger } from "@/components/base/popover/popover";

export function HomeActions() {
  const [pending, start] = useTransition();
  const [busyAction, setBusyAction] = useState<"reset" | "stock" | "dates" | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmDates, setConfirmDates] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string }>();

  function handleResetClick() {
    setConfirmDates(false);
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

  function handleRefreshDates() {
    // A re-dated demo purchase starts over from its demo state, so ask once before doing it.
    if (!confirmDates) {
      setConfirmReset(false);
      setConfirmDates(true);
      setNotice({ tone: "ok", text: "Demo purchases that are past their deadline start over from their demo state, dated from today. Your own purchases aren't touched." });
      return;
    }
    setConfirmDates(false);
    setConfirmReset(false);
    setBusyAction("dates");
    start(async () => {
      const result = await refreshDemoDates();
      setNotice(
        !result.ok
          ? { tone: "error", text: result.error ?? "Couldn't refresh the demo." }
          : result.refreshed
            ? { tone: "ok", text: `Restarted ${result.refreshed} overdue demo purchase${result.refreshed === 1 ? "" : "s"}, dated from today.` }
            : { tone: "ok", text: "No demo purchase is past its deadline, so nothing changed." },
      );
      setBusyAction(null);
    });
  }

  function handleStockCheck() {
    setConfirmReset(false);
    setConfirmDates(false);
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

  // Demo tools live behind one "Demo" button, so the page's one starting point stays the box below.
  return (
    <PopoverTrigger onOpenChange={(open) => !open && (setConfirmReset(false), setConfirmDates(false))}>
      <Button variant="secondary" size="small" leadingIcon={RiFlaskLine} trailingIcon={RiArrowDownSLine}>
        Demo
      </Button>
      <Popover placement="bottom end" className="w-72">
        <PopoverHeader title="Demo tools" description="For trying Zeke out with sample data." />
        <div className="flex flex-col gap-1.5">
          <Button variant="secondary" size="small" leadingIcon={RiSearchEyeLine} disabled={pending} onClick={handleStockCheck}>
            {busyAction === "stock" ? "Checking…" : "Run stock check"}
          </Button>
          <Button variant="secondary" size="small" leadingIcon={RiCalendarCheckLine} disabled={pending} onClick={handleRefreshDates}>
            {busyAction === "dates" ? "Refreshing…" : confirmDates ? "Confirm refresh?" : "Refresh demo dates"}
          </Button>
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
        </div>
        {notice ? (
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            aria-live="polite"
            className={notice.tone === "error" ? "text-body-2-regular text-text-error-primary" : "text-body-2-regular text-text-secondary"}
          >
            {notice.text}
          </p>
        ) : null}
      </Popover>
    </PopoverTrigger>
  );
}
