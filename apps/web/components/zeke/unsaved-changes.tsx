"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AlertDialog } from "@/components/base/modal/modal";

/**
 * Asks before unsaved edits are lost: on reload or closing the tab (the browser's own prompt), on a
 * link to another page, and, for a drawer, when `closing` says it is being dismissed.
 * A link that carries the work along can opt out with `data-keeps-changes`.
 */
export function UnsavedChangesGuard({
  dirty,
  closing = false,
  onStay,
  onDiscard,
}: {
  dirty: boolean;
  closing?: boolean;
  onStay?: () => void;
  onDiscard?: () => void;
}) {
  const router = useRouter();
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.hasAttribute("data-keeps-changes") || link.hasAttribute("download")) return;
      if (link.target && link.target !== "_self") return;
      const url = new URL(link.href);
      // Another site unloads the page, so the browser asks. A jump within the page loses nothing.
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      event.preventDefault();
      event.stopPropagation();
      setHref(`${url.pathname}${url.search}${url.hash}`);
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    // Capture on window: runs before the link's own handler starts the navigation.
    window.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  return (
    <AlertDialog
      isOpen={closing || href !== null}
      onOpenChange={(open) => {
        if (open) return;
        setHref(null);
        onStay?.();
      }}
      title="Discard your changes?"
      description="You have changes that aren't saved yet."
      confirmLabel="Discard changes"
      cancelLabel="Keep editing"
      onConfirm={() => {
        if (href) router.push(href);
        else onDiscard?.();
      }}
    />
  );
}
