import Link from "next/link";
import type { ReactNode } from "react";
import { BarFill } from "@/components/zeke/motion-primitives";
import type { SpendRow, SpendSummary } from "@/lib/zeke/spend";
import { formatMoney } from "@/lib/zeke/views";

/** The figures Insights opens on: what has been spent, with whom, on what, and what is still open. */
export function SpendOverview({
  spend,
  currency,
  open,
  overCap,
  late,
}: {
  spend: SpendSummary;
  currency: string;
  open: number;
  overCap: number;
  late: number;
}) {
  const cap = (n: number) => `${currency} ${formatMoney(n)}`;
  return (
    <section aria-label="Spend so far" className="flex flex-col rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 p-5 @3xl:grid-cols-[2fr_1fr_1fr_1fr]">
        <Figure label="Spent via Zeke, incl. VAT" className="col-span-2 @3xl:col-span-1">
          <span className="text-title-1-semibold tabular-nums">{cap(spend.spent)}</span>
          <span className="text-body-2-regular text-text-secondary">
            {spend.orderCount} order{spend.orderCount === 1 ? "" : "s"} sent
          </span>
        </Figure>
        <Figure label="Open purchases">
          <Link href="/conversations" className="w-fit rounded-sm text-title-3-semibold tabular-nums outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
            {open}
          </Link>
        </Figure>
        <Figure label="Over your cap">
          <span className="text-title-3-semibold tabular-nums">{overCap}</span>
        </Figure>
        <Figure label="Past their date">
          <span className="text-title-3-semibold tabular-nums">{late}</span>
        </Figure>
      </dl>
      {spend.orderCount > 0 ? (
        <div className="grid gap-x-10 gap-y-6 border-t border-separator-border p-5 @3xl:grid-cols-2">
          <Breakdown title="By supplier" rows={spend.suppliers} total={spend.spent} money={cap} href={(id) => `/suppliers/${id}`} />
          <Breakdown title="By item" rows={spend.items} total={spend.spent} money={cap} />
        </div>
      ) : (
        <p className="border-t border-separator-border p-5 text-body-2-regular text-text-secondary">
          No orders sent yet. Spend by supplier and item shows here after your first one.
        </p>
      )}
    </section>
  );
}

function Figure({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={className}>
      <dt className="text-body-2-regular text-text-secondary">{label}</dt>
      <dd className="mt-1 flex flex-col gap-0.5 text-text-primary">{children}</dd>
    </div>
  );
}

const SHOWN = 5;

/** Each bar is that row's share of all spend, so the bars in a list add up to the whole. */
function Breakdown({ title, rows, total, money, href }: { title: string; rows: SpendRow[]; total: number; money: (n: number) => string; href?: (id: string) => string }) {
  const rest = rows.slice(SHOWN).reduce((sum, r) => sum + r.spent, 0);
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <h2 className="text-body-semibold text-text-primary">{title}</h2>
      <ul className="flex flex-col gap-3">
        {rows.slice(0, SHOWN).map((row) => {
          const share = total > 0 ? (row.spent / total) * 100 : 0;
          return (
            <li key={row.id} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3 text-body-2-regular">
                {href ? (
                  <Link href={href(row.id)} className="truncate rounded-sm text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-border-focus-ring">
                    <bdi dir="auto">{row.name}</bdi>
                  </Link>
                ) : (
                  <bdi dir="auto" className="truncate text-text-primary">{row.name}</bdi>
                )}
                <span className="shrink-0 tabular-nums text-text-secondary">
                  <b className="text-body-2-semibold text-text-primary">{money(row.spent)}</b> · {Math.round(share)}%
                </span>
              </div>
              <div className="relative h-1.5 rounded-full bg-chart-track" aria-hidden>
                <BarFill pct={share} className="bg-chart-1" />
              </div>
            </li>
          );
        })}
      </ul>
      {rest > 0 ? <p className="text-body-2-regular tabular-nums text-text-secondary">Everything else: {money(rest)}</p> : null}
    </div>
  );
}
