import { effectiveNotificationPrefs } from "@zeke/policies";
import { isLow, itemById, openQuestions, pendingDecisions, supplierById } from "@zeke/logic";
import { getState } from "@/lib/zeke/server";

export const dynamic = "force-dynamic";

export interface NotificationItem {
  id: string;
  kind: "poReady" | "overCap" | "supplierReply" | "lowStock";
  title: string;
  detail: string;
  href: string;
  at: string;
  unread: boolean;
}

/** `?count=1` returns only the unread count (the bell's badge); the full list is fetched when it opens. */
export async function GET(request: Request) {
  const countOnly = new URL(request.url).searchParams.has("count");
  const state = await getState();
  const prefs = effectiveNotificationPrefs(state.company);
  const readAtMs = state.notificationsReadAt ? Date.parse(state.notificationsReadAt) : 0;
  const items: NotificationItem[] = [];

  for (const r of state.restocks) {
    if (r.status === "sent" || r.status === "skipped") continue;
    const title = r.request?.need ?? itemById(state, r.itemId)?.name ?? r.itemId;
    const decisions = pendingDecisions(r);

    if (prefs.poReady !== "off" && decisions[0]?.kind === "po" && r.po) {
      const sup = supplierById(state, r.po.supplierId)?.name ?? r.po.supplierId;
      const at = r.po.draftedAt;
      items.push({
        id: `po-${r.id}`,
        kind: "poReady",
        title: `${r.po.number} ready for approval`,
        detail: `${title} · ${sup}`,
        href: `/conversations/${r.id}#decision-po`,
        at,
        unread: Date.parse(at) > readAtMs,
      });
    }

    if (prefs.overCap !== "off" && decisions.some((d) => d.kind === "blocked") && r.block) {
      const at = r.timeline.at(-1)?.at ?? r.createdAt;
      items.push({
        id: `cap-${r.id}`,
        kind: "overCap",
        title: `Over spend cap · ${title}`,
        detail: r.block.reason,
        href: `/conversations/${r.id}#decision-blocked`,
        at,
        unread: Date.parse(at) > readAtMs,
      });
    }

    if (prefs.supplierReply !== "off") {
      const question = openQuestions(r)[0];
      if (question) {
        items.push({
          id: `question-${question.id}`,
          kind: "supplierReply",
          title: `Needs your answer · ${title}`,
          detail: question.text,
          href: `/conversations/${r.id}#decision-question`,
          at: question.askedAt,
          unread: Date.parse(question.askedAt) > readAtMs,
        });
      }
      const unreadInbound = r.inbound.filter((m) => !m.readAt);
      for (const msg of unreadInbound.slice(0, 2)) {
        items.push({
          id: `msg-${msg.id}`,
          kind: "supplierReply",
          title: `Supplier reply · ${title}`,
          detail: `${msg.from}: ${msg.text.slice(0, 80)}`,
          href: `/inbox`,
          at: msg.receivedAt,
          unread: Date.parse(msg.receivedAt) > readAtMs,
        });
      }
    }
  }

  if (prefs.lowStock !== "off") {
    for (const item of state.items.filter((i) => i.tracked !== false && isLow(i)).slice(0, 3)) {
      const at = state.activity[0]?.at ?? new Date().toISOString();
      items.push({
        id: `stock-${item.id}`,
        kind: "lowStock",
        title: `Low stock · ${item.name}`,
        detail: `${item.onHand} ${item.unit} left (reorder at ${item.reorderPoint})`,
        href: "/stock",
        at,
        unread: Date.parse(at) > readAtMs,
      });
    }
  }

  items.sort((a, b) => b.at.localeCompare(a.at));
  const unreadCount = items.filter((i) => i.unread).length;
  if (countOnly) return Response.json({ unreadCount });
  return Response.json({ items: items.slice(0, 12), unreadCount, prefs });
}
