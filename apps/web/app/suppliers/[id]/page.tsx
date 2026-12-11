import { notFound } from "next/navigation";
import Link from "next/link";
import { AppShell } from "@/components/zeke/app-shell";
import { channelIcon } from "@/components/zeke/channel";
import { SupplierApproval } from "@/components/zeke/supplier-approval";
import { DeleteSupplierButton, SupplierEditor } from "@/components/zeke/supplier-editor";
import { SupplierHistory } from "@/components/zeke/supplier-history";
import { SupplierIntelligenceGrid } from "@/components/zeke/supplier-intelligence-grid";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { getState } from "@/lib/zeke/server";
import { isOpen } from "@zeke/logic";
import { supplierLanes } from "@zeke/timeline";
import { ReviewBadge } from "@/components/zeke/orchestra";
import { formatDeadline, formatMoney, humanizeDates, itemById, poTotals, supplierById } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

export const dynamic = "force-dynamic";

const GLOVE_PRICES = [70, 74, 80, 78, 86, 84];

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "activity", label: "Activity" },
  { id: "purchases", label: "Purchases" },
  { id: "notes", label: "Notes" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export default async function SupplierPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string }> }) {
  const { id } = await params;
  const { tab: raw } = await searchParams;
  const tab: Tab = (TABS.map((t) => t.id) as string[]).includes(raw ?? "") ? (raw as Tab) : "overview";
  const state = await getState();
  const supplier = supplierById(state, id);
  if (!supplier) notFound();
  // Where this supplier stands on every open purchase, and why, from the same rules as the thread view.
  const onOpen = state.restocks
    .filter(isOpen)
    .flatMap((r) => {
      const lane = supplierLanes(state, r).find((l) => l.supplierId === supplier.id);
      return lane ? [{ restockId: r.id, item: itemById(state, r.itemId)?.name ?? r.itemId, lane }] : [];
    });

  const contacts = [
    { icon: channelIcon.email, label: supplier.email, key: "email" },
    { icon: channelIcon.whatsapp, label: supplier.phone, key: "whatsapp" },
  ];
  // Every purchase this supplier was asked, quoted or ordered on, newest first.
  const purchases = state.restocks
    .filter((r) => r.supplierIds.includes(supplier.id) || r.rfqs.some((q) => q.supplierId === supplier.id) || r.quotes.some((q) => q.supplierId === supplier.id) || r.po?.supplierId === supplier.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const spend = state.restocks
    .filter((r) => r.po?.status === "sent" && r.po.supplierId === supplier.id)
    .reduce((sum, r) => sum + poTotals(r.po!, state.company.vatRate).total, 0);

  return (
    <AppShell>
      <div className="flex flex-col gap-5.5 px-5 py-6 md:px-9">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-body-medium text-text-secondary">
          <Link href="/suppliers" className="hover:text-text-primary">
            Suppliers
          </Link>
          <span className="text-text-tertiary" aria-hidden>
            /
          </span>
          <span className="text-text-primary">{supplier.name}</span>
        </nav>

        <div className="flex flex-wrap items-center gap-4.5">
          <span className="flex size-16 items-center justify-center rounded-[20px] bg-text-primary text-title-2-semibold text-background-primary-default">{supplier.initials}</span>
          <div className="flex flex-col gap-1">
            <h1 className="flex flex-wrap items-center gap-2.5 text-display-4-semibold tracking-tight">
              {supplier.name}
              <ReviewBadge tone={supplier.approved ? "success" : "attention"}>{supplier.approved ? "Approved" : "New"}</ReviewBadge>
            </h1>
            <span className="text-body-regular text-text-secondary">
              {supplier.contact} · {supplier.categories}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 md:ms-auto">
            <ul className="flex flex-wrap gap-2">
              {contacts.map(({ icon: Icon, label, key }) => (
                <li key={key} className="flex h-8.5 items-center gap-1.5 rounded-full border border-border-button-default bg-background-primary-default px-3 text-body-2-regular">
                  <Icon className="size-3.5 text-foreground-icon-primary" aria-hidden />
                  <bdi dir="ltr">{label}</bdi>
                </li>
              ))}
            </ul>
            <SupplierEditor supplier={supplier} />
            <DeleteSupplierButton supplierId={supplier.id} name={supplier.name} redirectToList />
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-2.5 md:grid-cols-4">
          {[
            ["Orders this year", String(supplier.ordersThisYear)],
            ["On time", supplier.onTime],
            ["Replies in", supplier.repliesIn],
            ["Spent via Zeke", spend ? `AED ${formatMoney(spend)}` : "—"],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1 rounded-xl border border-border-button-default bg-background-primary-default p-3.5 shadow-card">
              <dt className="text-caption-1-regular text-text-secondary">{label}</dt>
              <dd className="text-title-3-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>

        <SupplierIntelligenceGrid supplier={supplier} />

        <nav aria-label="Supplier sections" className="-mx-5 flex gap-1 overflow-x-auto border-b border-separator-border px-5 md:-mx-9 md:px-9">
          {TABS.map((t) => (
            <Link
              key={t.id}
              href={t.id === "overview" ? `/suppliers/${supplier.id}` : `/suppliers/${supplier.id}?tab=${t.id}`}
              aria-current={t.id === tab ? "page" : undefined}
              scroll={false}
              className={cx(
                "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-body-2-medium outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                t.id === tab ? "border-text-primary text-text-primary" : "border-transparent text-text-secondary hover:text-text-primary",
              )}
            >
              {t.label}
              {t.id === "purchases" && purchases.length ? (
                <span className="rounded-full bg-background-tertiary-default px-1.5 text-caption-2-medium tabular-nums text-text-secondary">{purchases.length}</span>
              ) : null}
            </Link>
          ))}
        </nav>

        {tab === "overview" && onOpen.length > 0 ? (
          <section aria-label="On open purchases" className="flex flex-col gap-2">
            <h2 className="text-body-semibold">On open purchases</h2>
            <ul className="overflow-hidden rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
              {onOpen.map(({ restockId, item, lane }, i) => (
                <li key={restockId} className={i > 0 ? "border-t border-separator-border" : undefined}>
                  <Link
                    href={`/conversations/${restockId}`}
                    className="flex flex-col gap-0.5 px-4.5 py-3 outline-none hover:bg-background-primary-hover focus-visible:bg-background-primary-hover"
                  >
                    <span className="text-body-medium">{item}</span>
                    <span
                      className={
                        lane.state === "blocked" || lane.state === "late"
                          ? "text-body-2-regular text-text-error-primary"
                          : lane.state === "flagged"
                            ? "text-body-2-regular text-accent-700"
                            : "text-body-2-regular text-text-secondary"
                      }
                    >
                      {lane.reason}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {tab === "overview" && !supplier.approved ? (
          <div className="flex flex-col gap-2 rounded-xl border border-accent-300 bg-background-primary-default p-4.5 shadow-card">
            <span className="text-body-semibold">New supplier · not approved</span>
            <span className="text-body-2-regular text-text-secondary">{humanizeDates(supplier.vettingNote ?? "Check the source before letting Zeke contact them.")}</span>
            <SupplierApproval supplierId={supplier.id} name={supplier.name} />
          </div>
        ) : null}

        {tab === "overview" ? (
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {supplier.id === "gulf-medical" ? (
              <div className="flex flex-col gap-3 rounded-xl border border-border-button-default bg-background-primary-default shadow-card p-4.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-body-medium">Nitrile gloves (M), per box</span>
                  <span className="text-headline-regular tabular-nums">16.20</span>
                </div>
                <div className="flex h-15 items-end gap-1.5" role="img" aria-label="Glove price over six months, from 14.80 to 16.20">
                  {GLOVE_PRICES.map((h, i) => (
                    <span key={i} className={i === GLOVE_PRICES.length - 1 ? "flex-1 rounded-sm bg-chart-1" : "flex-1 rounded-sm bg-background-tertiary-default"} style={{ height: `${h}%` }} />
                  ))}
                </div>
                <span className="text-body-2-regular text-text-secondary">Up from 14.80 in June. Still the only one who reliably delivers in 3 days.</span>
              </div>
            ) : null}

          <section aria-label="What Zeke knows" className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
            <div className="flex items-center gap-2.5">
              <ZekeFace size={22} decorative />
              <h2 className="text-body-semibold">What Zeke knows about them</h2>
            </div>
            {supplier.notes.length ? (
              <ul className="flex list-disc flex-col gap-1.5 ps-4.5 text-body-regular text-text-primary">
                {supplier.notes.map((n) => (
                  <li key={n}>{humanizeDates(n)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-body-2-regular text-text-secondary">Nothing yet. Zeke adds notes as it learns from messages.</p>
            )}
            <span className="text-caption-1-regular text-text-tertiary">Learned from past messages. You can edit them with Edit details.</span>
          </section>
          </div>
        ) : null}

        {tab === "activity" ? <SupplierHistory supplier={supplier} /> : null}

        {tab === "purchases" ? (
          purchases.length ? (
            <ul className="divide-y divide-separator-border rounded-xl border border-border-button-default bg-background-primary-default shadow-card">
              {purchases.map((r) => {
                const quote = r.quotes.find((q) => q.supplierId === supplier.id);
                const won = r.po?.supplierId === supplier.id;
                return (
                  <li key={r.id}>
                    <Link href={`/conversations/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-border-focus-ring">
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-body-2-medium text-text-primary">{r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId}</span>
                        <span className="text-caption-1-regular text-text-secondary">
                          {r.quantity} · {formatDeadline(r.deadline, r.createdAt)}
                          {quote ? ` · quoted AED ${quote.perUnit.toFixed(2)}` : r.rfqs.some((q) => q.supplierId === supplier.id) ? " · asked, no quote yet" : " · on the list"}
                        </span>
                      </span>
                      {won && r.po ? (
                        <ReviewBadge tone={r.po.status === "sent" ? "success" : "attention"}>
                          {r.po.number} {r.po.status === "sent" ? "sent" : "drafted"}
                        </ReviewBadge>
                      ) : quote ? (
                        <ReviewBadge tone="neutral">Quoted</ReviewBadge>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-8 text-center text-body-2-regular text-text-secondary">No purchases with this supplier yet.</p>
          )
        ) : null}

        {tab === "notes" ? (
          <div className="flex flex-col gap-4">
          <section aria-label="What Zeke knows" className="flex flex-col gap-2.5 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
            <div className="flex items-center gap-2.5">
              <ZekeFace size={22} decorative />
              <h2 className="text-body-semibold">What Zeke knows about them</h2>
            </div>
            {supplier.notes.length ? (
              <ul className="flex list-disc flex-col gap-1.5 ps-4.5 text-body-regular text-text-primary">
                {supplier.notes.map((n) => (
                  <li key={n}>{humanizeDates(n)}</li>
                ))}
              </ul>
            ) : (
              <p className="text-body-2-regular text-text-secondary">Nothing yet. Zeke adds notes as it learns from messages.</p>
            )}
            <span className="text-caption-1-regular text-text-tertiary">Learned from past messages. You can edit them with Edit details.</span>
          </section>
            {supplier.vettingNote || supplier.sourceUrl ? (
              <section className="flex flex-col gap-1.5 rounded-xl border border-border-button-default bg-background-primary-default p-4.5 shadow-card">
                <h2 className="text-body-semibold">How Zeke found them</h2>
                {supplier.vettingNote ? <p className="text-body-2-regular text-text-secondary">{humanizeDates(supplier.vettingNote)}</p> : null}
                {supplier.sourceUrl ? (
                  <a href={supplier.sourceUrl} target="_blank" rel="noreferrer" className="text-caption-1-medium text-accent-700 hover:underline">
                    Source
                  </a>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
