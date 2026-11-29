import { AppShell, PageHeader } from "@/components/zeke/app-shell";
import { NewRequestButton, ReviewBadge, StatRow, TrayCard } from "@/components/zeke/orchestra";
import { StockBar } from "@/components/zeke/stock-bar";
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {stock.map((item) => {
            const isLow = item.onHand < item.reorderPoint;
            return (
              <TrayCard
                key={item.id}
                attention={isLow}
                footer={
                  <>
                    <span className="font-mono text-caption-1-regular tabular-nums">{item.sku}</span>
                    <span className="text-caption-1-regular">{item.unit}</span>
                  </>
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <h2 className="truncate text-headline-medium text-text-primary">{item.name}</h2>
                  <ReviewBadge tone={isLow ? "attention" : "success"}>{isLow ? "Low Stock" : "Healthy"}</ReviewBadge>
                </div>

                <StockBar item={item} />

                <div className="flex flex-col">
                  <StatRow
                    first
                    label="On hand"
                    value={`${item.onHand} ${item.unit}`}
                    dot={isLow ? "attention" : "success"}
                  />
                  <StatRow label="Reorder point" value={`${item.reorderPoint} ${item.unit}`} />
                </div>
              </TrayCard>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}
