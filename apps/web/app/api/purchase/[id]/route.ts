import { NextResponse } from "next/server";
import { getState } from "@/lib/zeke/server";
import { purchaseView } from "@/lib/zeke/purchase-view";

export const dynamic = "force-dynamic";

/** Read-only: where one purchase stands, for live agent cards in chat and the Zeke panel. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await getState();
  const r = state.restocks.find((x) => x.id === id);
  if (!r) return NextResponse.json({ error: "No such purchase." }, { status: 404 });
  return NextResponse.json(purchaseView(state, r), { headers: { "cache-control": "no-store" } });
}
