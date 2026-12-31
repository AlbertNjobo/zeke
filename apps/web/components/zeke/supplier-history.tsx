"use client";

import { channelLabel } from "@/components/zeke/channel";
import { humanizeDates, longTime, type Channel, type Supplier } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";
import { useUrlParam } from "@/utils/use-url-param";

type Filter = "all" | Channel;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "phone", label: "Calls" },
];

const FILTER_KEYS = FILTERS.map((f) => f.key);

/** One history per supplier across every channel Zeke uses. POs go out by email, so they show under Email. */
export function SupplierHistory({ supplier }: { supplier: Supplier }) {
  const [filter, setFilter] = useUrlParam<Filter>("channel", FILTER_KEYS, "all");
  const matches = (key: Filter) => supplier.history.filter((e) => key === "all" || e.channel === key || (key === "email" && e.channel === "po"));
  // Only the ways this supplier has actually been in touch, and no filter at all when there is just one.
  const used = FILTERS.filter((f) => f.key === "all" || matches(f.key).length > 0);

  return (
    <div className="flex flex-col gap-3">
      {used.length > 2 ? (
        <div className="flex flex-wrap gap-4 text-body-2-medium" role="group" aria-label="Filter by channel">
          {used.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cx(
                "cursor-pointer rounded-sm py-1 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                filter === key ? "text-text-primary" : "text-text-tertiary hover:text-text-primary",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
      <ol className="flex flex-col gap-4">
        {matches(filter).map((e) => (
          <li key={`${e.at}-${e.title}`} className="flex flex-col gap-0.5">
            <span className="text-body-regular text-text-primary">{humanizeDates(e.title)}</span>
            <span className="text-body-2-regular text-text-secondary">{humanizeDates(e.meta)}</span>
            <span className="text-body-2-regular text-text-tertiary">
              {channelLabel[e.channel]} · {longTime(e.at)}
            </span>
          </li>
        ))}
        {matches(filter).length === 0 ? <li className="text-body-regular text-text-secondary">Nothing here yet.</li> : null}
      </ol>
    </div>
  );
}
