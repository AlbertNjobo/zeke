import { redirect } from "next/navigation";

/** Supplier messages live on the purchase they are about. An old link to a thread still finds it. */
export default async function InboxPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const restockId = (await searchParams).t?.split(":")[0];
  redirect(restockId ? `/conversations/${encodeURIComponent(restockId)}#messages` : "/conversations");
}
