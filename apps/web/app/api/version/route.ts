import { readStateVersion } from "@zeke/store";

export const dynamic = "force-dynamic";

/** The state's change token only (no document read), polled by LiveRefresh to decide when to refresh. */
export async function GET() {
  const version = await readStateVersion();
  return Response.json({ version }, { headers: { "Cache-Control": "no-store" } });
}
