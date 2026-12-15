"use client";

import type { ComponentProps, ReactNode } from "react";
import { cx } from "@/utils/cx";
import { Button as AriaButton, Disclosure as AriaDisclosure, DisclosurePanel as AriaDisclosurePanel } from "react-aria-components";

/**
 * A single show/hide region, built on React Aria's Disclosure (like BoardUI's accordion). The trigger
 * carries aria-expanded, so `group-aria-expanded/...` styles still work.
 */
function Collapsible({
  open,
  defaultOpen,
  onOpenChange,
  className,
  children,
}: {
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  readonly className?: string;
  readonly children?: ReactNode;
}) {
  return (
    <AriaDisclosure
      data-slot="collapsible"
      isExpanded={open}
      defaultExpanded={defaultOpen}
      onExpandedChange={onOpenChange}
      className={className}
    >
      {children}
    </AriaDisclosure>
  );
}

function CollapsibleTrigger({ className, children, ...props }: Omit<ComponentProps<typeof AriaButton>, "slot" | "className" | "children"> & { readonly className?: string; readonly children?: ReactNode }) {
  return (
    <AriaButton slot="trigger" data-slot="collapsible-trigger" className={className} {...props}>
      {children}
    </AriaButton>
  );
}

/**
 * The panel eases its height open and shut (~180ms). React Aria measures the panel into
 * `--disclosure-panel-height` and keeps it in the DOM until the closing transition ends; reduced
 * motion snaps it.
 */
function CollapsibleContent({ className, children }: { readonly className?: string; readonly children?: ReactNode }) {
  return (
    <AriaDisclosurePanel
      data-slot="collapsible-content"
      className={cx(
        "h-(--disclosure-panel-height) overflow-clip transition-[height] duration-180 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        className,
      )}
    >
      {children}
    </AriaDisclosurePanel>
  );
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
