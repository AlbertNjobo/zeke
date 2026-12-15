import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { databaseEnabled, readVersion, readWithVersion, resetDatabase, writeIfVersion } from "./db";
import { seedState } from "./seed";
import type { ZekeState } from "./types";

/**
 * Zeke's state store. With DATABASE_URL set (production), one versioned JSON document in Neon is
 * shared by the agent and the web app. Without it, a local JSON file keeps `eve dev` self-contained.
 * The rest of the app only calls readState / updateState / resetState.
 */

function projectRoot() {
  let dir = process.cwd();
  for (let i = 0; i < 8; i++) {
    if (existsSync(join(dir, "agent", "agent.ts"))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return process.cwd();
}

function stateFile() {
  return process.env.ZEKE_STATE_FILE ? resolve(process.env.ZEKE_STATE_FILE) : join(projectRoot(), ".zeke", "state.json");
}

async function write(state: ZekeState) {
  const file = stateFile();
  await mkdir(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2));
  await rename(tmp, file);
}

/** Newest-first logs are trimmed on every save so the single state row cannot grow without bound. */
const MAX_ACTIVITY = 100;

/** Older state is still valid; fill in fields added after it was written. */
function normalize(state: ZekeState): ZekeState {
  if (!Array.isArray(state.auditLog)) state.auditLog = [];
  if (Array.isArray(state.activity) && state.activity.length > MAX_ACTIVITY) state.activity.length = MAX_ACTIVITY;
  if (!state.character) state.character = { state: "idle", expression: "attentif", at: new Date().toISOString() };
  if (!state.emailThreads) state.emailThreads = {};
  if (typeof state.company.maxChases !== "number") state.company.maxChases = 1;
  for (const r of state.restocks) {
    if (!Array.isArray(r.chases)) r.chases = [];
    if (!Array.isArray(r.inbound)) r.inbound = [];
    if (!Array.isArray(r.emailReplies)) r.emailReplies = [];
    // Older sends dropped a supplier whose provider refused (e.g. a WhatsApp 401), so the purchase
    // collected quotes while that supplier silently showed "Not asked". Restore it as a failed send.
    if (r.status === "collecting" && r.rfqs.length > 0) {
      for (const id of r.supplierIds) {
        if (r.rfqs.some((q) => q.supplierId === id)) continue;
        const supplier = state.suppliers.find((x) => x.id === id);
        if (!supplier) continue;
        r.rfqs.push({
          supplierId: id,
          channel: supplier.preferredChannel,
          sentAt: r.rfqs[0].sentAt,
          simulated: false,
          failed: true,
          error: "Zeke has no record of this request going out; the send most likely failed",
        });
      }
    }
  }
  return state;
}

/**
 * Test-supplier phone numbers from `ZEKE_SUPPLIER_PHONES` ("al-noor=+971501234567,fresh-pack=+44…"),
 * so a demo can reach consenting test numbers (e.g. the WhatsApp test number's allow-list) without
 * committing anyone's number to the seed. Applied on read; nothing else changes.
 */
export function applySupplierPhoneOverrides(state: ZekeState, raw = process.env.ZEKE_SUPPLIER_PHONES): ZekeState {
  if (!raw) return state;
  for (const pair of raw.split(",")) {
    const [id, phone] = pair.split("=").map((part) => part?.trim());
    const supplier = id && phone ? state.suppliers.find((s) => s.id === id) : undefined;
    if (supplier) supplier.phone = phone;
  }
  return state;
}

export async function readState(): Promise<ZekeState> {
  if (databaseEnabled()) return applySupplierPhoneOverrides(normalize((await readWithVersion()).state));
  try {
    return applySupplierPhoneOverrides(normalize(JSON.parse(await readFile(stateFile(), "utf8")) as ZekeState));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    const fresh = seedState();
    await write(fresh);
    return fresh;
  }
}

/**
 * A cheap token that changes whenever the state does, for clients polling for updates:
 * the row's version in the database, or the state file's modification time locally.
 */
export async function readStateVersion(): Promise<string> {
  if (databaseEnabled()) return String(await readVersion());
  try {
    return String((await stat(stateFile())).mtimeMs);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    return "0";
  }
}

/** Read, change and save in one step. Throw inside `change` to abort without saving. */
export async function updateState<T>(change: (state: ZekeState) => T): Promise<T> {
  if (databaseEnabled()) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const { state, version } = await readWithVersion();
      const result = change(state);
      if (await writeIfVersion(normalize(state), version)) return result;
    }
    throw new Error("Zeke's state changed while saving. Try again.");
  }
  // File mode has no version check, so serialize read-change-write within this process.
  // Hooks (character cues) update state while tools run; without this queue they collide.
  const run = fileQueue.then(async () => {
    const state = await readState();
    const result = change(state);
    await write(normalize(state));
    return result;
  });
  fileQueue = run.catch(() => undefined);
  return run;
}

let fileQueue: Promise<unknown> = Promise.resolve();

/** Replace the whole state with a fresh seed, or with a supplied fixture (used by evals). */
export async function resetState(state: ZekeState = seedState()) {
  const fresh = normalize(state);
  if (databaseEnabled()) await resetDatabase(fresh);
  else await write(fresh);
  return fresh;
}
