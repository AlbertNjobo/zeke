import { newId, nowIso } from "./logic";
import type { PlaybookLesson, ZekeState } from "./types";

/**
 * Zeke Context Engine (Playbook Memory):
 * Learns from everyday buyer approvals, holds, edits, and explicit rules — and surfaces only the
 * top 3 relevant lessons for any purchase so Zeke stays focused instead of dumping everything.
 */
export function recordPlaybookLesson(
  state: ZekeState,
  input: Omit<PlaybookLesson, "id" | "at"> & { at?: string },
): PlaybookLesson {
  const rule = input.rule.trim();
  state.playbook ??= [];
  const existing = state.playbook.find(
    (entry) => entry.rule.toLowerCase() === rule.toLowerCase() && entry.supplierId === input.supplierId,
  );
  if (existing) {
    existing.at = input.at ?? nowIso();
    return existing;
  }
  const lesson: PlaybookLesson = {
    id: newId("pb"),
    at: input.at ?? nowIso(),
    source: input.source,
    category: input.category,
    rule,
    supplierId: input.supplierId,
    restockId: input.restockId,
  };
  state.playbook.unshift(lesson);
  if (state.playbook.length > 60) state.playbook = state.playbook.slice(0, 60);
  return lesson;
}

/**
 * Return at most `limit` (default 3) context lessons most relevant to a purchase or supplier.
 */
export function relevantPlaybook(
  state: ZekeState,
  opts: { supplierIds?: string[]; itemName?: string; limit?: number } = {},
): PlaybookLesson[] {
  const lessons = state.playbook ?? [];
  if (lessons.length === 0) return [];
  const supplierSet = new Set(opts.supplierIds ?? []);
  const keywords = (opts.itemName ?? "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3);

  const scored = lessons.map((lesson, idx) => {
    let score = 0;
    if (lesson.supplierId && supplierSet.has(lesson.supplierId)) score += 10;
    if (lesson.source === "manual") score += 4;
    if (lesson.category === "policy") score += 2;
    const lower = lesson.rule.toLowerCase();
    for (const kw of keywords) {
      if (lower.includes(kw)) score += 3;
    }
    // Slight recency tie-breaker (newer lessons sit earlier in state.playbook)
    score += Math.max(0, 1 - idx * 0.02);
    return { lesson, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, opts.limit ?? 3).map((s) => s.lesson);
}
