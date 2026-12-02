// Tidy the demo data the 2 Dec 2026 UX retest flagged, in whichever store the env points at
// (Neon when DATABASE_URL is set, else the local state file).
//
// Dry run by default: prints what would change and writes nothing. Pass --apply to write; a backup
// of the current state is saved first.
//
//   node scripts/tidy-demo-data.mjs \
//     --remove nitrile-gloves-mx36ndp9 \
//     --hide wrun_A,wrun_B \
//     --allow you@example.com,tester@example.com \
//     --refresh-seed [--apply]
//
// Supplier records are never edited. Hidden chats stay in storage and can be un-hidden by removing
// their ids from state.hiddenChats.
import { mkdirSync, writeFileSync } from "node:fs";
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@zeke": new URL("../agent/lib/zeke", import.meta.url).pathname } });
const { readState, updateState } = await jiti.import("../agent/lib/zeke/store.ts");
const { tidyDemoData } = await jiti.import("../agent/lib/zeke/demo-tidy.ts");

const args = process.argv.slice(2);
const list = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1].split(",").map((x) => x.trim()).filter(Boolean) : [];
};
const plan = {
  removeRestocks: list("--remove"),
  hideChats: list("--hide"),
  allowEmails: list("--allow"),
  refreshSeed: args.includes("--refresh-seed"),
};
const apply = args.includes("--apply");

const before = await readState();
console.log(`Store: ${process.env.DATABASE_URL ? "Neon (DATABASE_URL)" : "local state file"}`);
console.log("Plan:", JSON.stringify(plan, null, 2));
for (const id of plan.removeRestocks) {
  const r = before.restocks.find((x) => x.id === id);
  console.log(r ? `  remove purchase ${id}: ${r.request?.need ?? r.itemId}, ${r.status}` : `  (no purchase ${id})`);
}

if (!apply) {
  const preview = structuredClone(before);
  const report = tidyDemoData(preview, plan);
  console.log("Dry run, nothing written. Would change:", JSON.stringify(report, null, 2));
  process.exit(0);
}

mkdirSync(".zeke", { recursive: true });
const backup = `.zeke/state-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
writeFileSync(backup, JSON.stringify(before, null, 2));
console.log(`Backup written to ${backup}`);
const report = await updateState((s) => tidyDemoData(s, plan));
console.log("Applied:", JSON.stringify(report, null, 2));
