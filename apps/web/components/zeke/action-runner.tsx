"use client";

import { RiCloseLine } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useTransition } from "react";
import { Button } from "@/components/base/buttons/button";
import { EASE_OUT, INSTANT } from "@/components/zeke/motion-primitives";
import { cx } from "@/utils/cx";

export interface ActionNoticeState {
  tone: "ok" | "error";
  text: string;
}

/** How long a success notice stays before it fades. Errors stay until dismissed or the next action. */
const OK_NOTICE_MS = 4000;

/**
 * Runs the buyer's decisions one at a time and remembers which one is running, so only that
 * button changes its label ("Approving…") while the rest wait greyed. Server actions return
 * `{ ok, error }`; the error text is shown as is. A throw (network, crash) only gets a generic
 * line: production builds replace thrown messages with a digest.
 */
export function useActionRunner({ refreshOnSuccess = true }: { refreshOnSuccess?: boolean } = {}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [runningKey, setRunningKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<ActionNoticeState>();

  useEffect(() => {
    if (notice?.tone !== "ok") return;
    const t = setTimeout(() => setNotice(undefined), OK_NOTICE_MS);
    return () => clearTimeout(t);
  }, [notice]);

  const run = useCallback(
    <R extends { ok: boolean; error?: string }>(
      key: string,
      action: () => Promise<R>,
      okText?: string,
      on?: { ok?: (result: R) => void; error?: () => void },
    ) => {
      setNotice(undefined);
      setRunningKey(key);
      startTransition(async () => {
        try {
          const result = await action();
          if (!result.ok) {
            on?.error?.();
            setNotice({ tone: "error", text: result.error ?? "Zeke didn't get that." });
            return;
          }
          if (okText) setNotice({ tone: "ok", text: okText });
          on?.ok?.(result);
          if (refreshOnSuccess) router.refresh();
        } catch (error) {
          console.error("[zeke] action failed", error);
          on?.error?.();
          setNotice({ tone: "error", text: "That didn't work. Try again." });
        }
      });
    },
    [router, refreshOnSuccess],
  );

  /** The key of the action in flight, or null once it has settled. */
  const running = pending ? runningKey : null;
  const dismiss = useCallback(() => setNotice(undefined), []);

  return { pending, running, run, notice, setNotice, dismiss };
}

/** The result of the last decision, faded in beside the buttons that made it. */
export function ActionNotice({
  notice,
  onDismiss,
  className,
}: {
  notice: ActionNoticeState | undefined;
  onDismiss?: () => void;
  className?: string;
}) {
  const reduced = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {notice ? (
        <motion.div
          key={`${notice.tone}:${notice.text}`}
          initial={reduced ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? undefined : { opacity: 0, transition: { duration: 0.12, ease: EASE_OUT } }}
          transition={reduced ? INSTANT : { duration: 0.18, ease: EASE_OUT }}
          className={cx("flex items-start gap-1.5", className)}
        >
          <p
            role={notice.tone === "error" ? "alert" : "status"}
            className={cx(
              "min-w-0 flex-1 text-body-2-medium",
              notice.tone === "error" ? "text-text-error-primary" : "text-state-success-text",
            )}
          >
            {notice.text}
          </p>
          {notice.tone === "error" && onDismiss ? (
            <Button size="xs" variant="ghost" iconOnly leadingIcon={RiCloseLine} aria-label="Dismiss" onClick={onDismiss} />
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
