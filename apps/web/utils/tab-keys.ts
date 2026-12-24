import type { KeyboardEvent } from "react";

/**
 * Arrow keys, Home and End for a hand-built `role="tablist"`: put it on the list as `onKeyDown` and give
 * only the selected tab `tabIndex={0}`. Moving selects the tab, and the arrows follow the reading direction.
 */
export function onTabListKeyDown(event: KeyboardEvent<HTMLElement>) {
  // Alt+Left is the browser's Back, and so on: leave shortcuts alone.
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  const tabs = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]')];
  const index = tabs.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  const forward = getComputedStyle(event.currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
  const back = forward === "ArrowRight" ? "ArrowLeft" : "ArrowRight";
  const to =
    event.key === forward
      ? (index + 1) % tabs.length
      : event.key === back
        ? (index - 1 + tabs.length) % tabs.length
        : event.key === "Home"
          ? 0
          : event.key === "End"
            ? tabs.length - 1
            : -1;
  if (to < 0) return;
  event.preventDefault();
  tabs[to]!.focus();
  tabs[to]!.click();
}
