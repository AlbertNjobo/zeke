import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge } from "@/components/zeke/orchestra";
import { StockManager } from "@/components/zeke/stock-manager";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export default async function StockPage() {
  // One-off requested items live in the catalog but aren't stock Zeke watches.
  const stock = (await getState()).items.filter((i) => i.tracked !== false);
  const low = stock.filter((i) => i.onHand < i.reorderPoint).length;

  return (
    <AppShell>
      <PageHeader actions={<NewRequestButton />}>
        <h1 className="text-title-2-semibold tracking-tight text-text-primary">Stock</h1>
        {low > 0 ? (
          <ReviewBadge>{low} below reorder</ReviewBadge>
        ) : (
          <ReviewBadge tone="success">All stocked</ReviewBadge>
        )}
        <span className="text-body-2-regular text-text-secondary">Checked daily at 06:00 Dubai time</span>
      </PageHeader>

      <div className="flex w-full max-w-320 flex-col gap-5 px-5 py-6 md:px-8">
        <StockManager items={stock} />
      </div>
    </AppShell>
  );
}
