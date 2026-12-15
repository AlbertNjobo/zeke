import { newId, nowIso } from "./logic";
import type { AuditEvent, ZekeState } from "./types";

type NewEvent = Pick<AuditEvent, "actor" | "action" | "detail"> & Partial<Pick<AuditEvent, "restockId" | "supplierId">>;

const MAX_AUDIT = 300;

/**
 * Append one decision to the audit log. Mutates state inside the caller's updateState callback,
 * so the event is saved atomically with the change it describes. Events are never edited; only the
 * newest MAX_AUDIT are kept, so the single state row stays bounded.
 */
export function appendAudit(state: ZekeState, event: NewEvent) {
  if (!Array.isArray(state.auditLog)) state.auditLog = [];
  state.auditLog.unshift({ id: newId("audit"), at: nowIso(), ...event });
  if (state.auditLog.length > MAX_AUDIT) state.auditLog.length = MAX_AUDIT;
}
