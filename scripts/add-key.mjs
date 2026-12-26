#!/usr/bin/env node
/**
 * Saves API keys to .env.local without showing them.
 *
 *   npm run add-key -- cloudflare           this computer only
 *   npm run add-key -- cloudflare --live    also the live site, on Vercel
 *   npm run add-key -- SOME_API_KEY         any other setting
 *
 * Values are typed at a hidden prompt: they are never printed, never passed as a command argument
 * (other programs can read those) and never kept in shell history. Run it in your own terminal.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GROUPS = {
  cloudflare: ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_TOKEN"],
  google: ["GOOGLE_GENERATIVE_AI_API_KEY"],
  openrouter: ["OPENROUTER_API_KEY"],
};

function stop(message) {
  console.error(message);
  process.exit(1);
}

/** Reads one line with nothing echoed, not even dots, so the length stays private too. */
function askHidden(question) {
  return new Promise((done) => {
    const { stdin, stdout } = process;
    let value = "";
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.setEncoding("utf8");
    stdin.resume();
    const finish = (result) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
      if (result === null) stop("Cancelled. Nothing was saved.");
      done(result.trim());
    };
    const onData = (chunk) => {
      // Terminals wrap pasted text in these markers.
      for (const char of chunk.replace(/\x1b\[20[01]~/g, "")) {
        if (char === "\r" || char === "\n") return finish(value);
        if (char === "\x03" || char === "\x04") return finish(null);
        if (char === "\x7f" || char === "\b") value = value.slice(0, -1);
        else value += char;
      }
    };
    stdin.on("data", onData);
  });
}

function problemWith(name, value) {
  if (!value) return "Nothing was entered.";
  // Quotes, spaces, $ and # mean different things to different .env readers.
  if (!/^[A-Za-z0-9_\-.:/+=@~%,]+$/.test(value)) return "That has a space or symbol keys don't normally have. Copy the key on its own.";
  if (name === "CLOUDFLARE_ACCOUNT_ID" && !/^[0-9a-f]{32}$/i.test(value)) return "A Cloudflare account ID is 32 letters and numbers.";
  if (/(_KEY|_TOKEN|_SECRET)$/.test(name) && value.length < 16) return "That looks too short to be a key.";
  return undefined;
}

function saveLocal(entries) {
  const link = join(ROOT, ".env.local");
  const file = existsSync(link) ? realpathSync(link) : link;
  let text = existsSync(file) ? readFileSync(file, "utf8") : "";
  for (const [name, value] of entries) {
    const line = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=.*$`, "gm");
    let placed = false;
    text = text.replace(line, () => {
      if (placed) return "";
      placed = true;
      return `${name}=${value}`;
    });
    if (!placed) text += `${text && !text.endsWith("\n") ? "\n" : ""}${name}=${value}\n`;
  }
  // Written beside the file, then swapped in, so a crash can't leave it half written.
  const temp = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temp, text, { mode: 0o600, flag: "wx" });
    chmodSync(temp, 0o600);
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function saveLive(name, value) {
  const result = spawnSync("vercel", ["env", "add", name, "--environment", "production", "--type", "secret", "--force", "--yes"], {
    cwd: ROOT,
    input: value,
    encoding: "utf8",
  });
  if (result.status === 0) return true;
  const reason = (result.stderr || result.error?.message || "unknown error").replaceAll(value, "[hidden]").trim();
  console.error(`Vercel didn't save ${name}: ${reason.split("\n").slice(-3).join(" ")}`);
  return false;
}

const args = process.argv.slice(2);
const live = args.includes("--live");
const [target, extra] = args.filter((a) => a !== "--live");
if (!target || extra || target.startsWith("-")) {
  stop(`Say which key to add: ${Object.keys(GROUPS).join(", ")}, or a setting name like SOME_API_KEY.\nPut only the name here, never the key itself.`);
}
const names = GROUPS[target.toLowerCase()] ?? [target];
// The bad name isn't repeated back: it may be a key pasted in the wrong place.
if (!names.every((n) => /^[A-Z][A-Z0-9_]{2,63}$/.test(n))) stop("That isn't a setting name. If you pasted a key there, clear it from your shell history.");
if (names.some((n) => n.startsWith("NEXT_PUBLIC_"))) stop("NEXT_PUBLIC_ settings are sent to every visitor's browser, so a key can't go there.");
if (!process.stdin.isTTY || !process.stdout.isTTY) stop("Run this in your own terminal: it needs a hidden prompt.");

console.log(`Saving to .env.local${live ? " and the live site" : ""}. Paste each value and press Enter; nothing will appear.`);
const entries = [];
for (const name of names) {
  const value = await askHidden(`${name}: `);
  const problem = problemWith(name, value);
  if (problem) stop(`${problem} Nothing was saved.`);
  entries.push([name, value]);
}

saveLocal(entries);
console.log(`Saved ${names.join(" and ")} to .env.local. Only your account can read that file.`);
if (live) {
  const saved = entries.filter(([name, value]) => saveLive(name, value)).map(([name]) => name);
  if (saved.length) console.log(`Saved ${saved.join(" and ")} to the live site. It takes effect on the next deploy.`);
  if (saved.length < entries.length) process.exit(1);
}
