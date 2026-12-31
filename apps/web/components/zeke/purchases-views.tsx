import Link from "next/link";
import { cx } from "@/utils/cx";

const VIEWS = [
  { id: "list", href: "/conversations", label: "List" },
  { id: "calendar", href: "/conversations?view=calendar", label: "Calendar" },
  { id: "spending", href: "/insights", label: "Spending" },
] as const;

/** Three ways to look at the same purchases, beside the page title. */
export function PurchasesViews({ current }: { current: (typeof VIEWS)[number]["id"] }) {
  return (
    <nav aria-label="Purchases views" className="ms-2 flex items-center gap-4 text-body-2-medium">
      {VIEWS.map((v) => (
        <Link
          key={v.id}
          href={v.href}
          aria-current={v.id === current ? "page" : undefined}
          className={cx(
            "rounded-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
            v.id === current ? "text-text-primary" : "text-text-tertiary hover:text-text-primary",
          )}
        >
          {v.label}
        </Link>
      ))}
    </nav>
  );
}
