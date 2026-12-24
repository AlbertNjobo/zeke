"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "@/utils/cx";

const TABS = [
  { href: "/settings", label: "Company & sending" },
  { href: "/settings/zeke", label: "Channels & test mode" },
  { href: "/settings/policies", label: "Policies & digests" },
  { href: "/settings/agents", label: "Agents" },
  { href: "/settings/playbook", label: "Context memory" },
  { href: "/settings/audit", label: "Audit log" },
  { href: "/settings/appearance", label: "Appearance" },
] as const;

/** Settings sections as underline tabs, the way Omnea's records switch views. */
export function SettingsNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Settings sections" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-separator-border px-5 md:px-8">
      {TABS.map((t) => {
        const active = t.href === "/settings" ? pathname === "/settings" : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "-mb-px whitespace-nowrap border-b-2 px-2.5 py-2.5 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
              active ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
