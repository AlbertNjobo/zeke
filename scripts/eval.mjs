import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

// Belt-and-braces isolation in addition to evals.config.ts setup().
const env = { ...process.env };
// Set empty rather than deleting: eve loads .env.local, and dotenv does not
// override keys that already exist in the environment.
env.DATABASE_URL = "";
env.ZEKE_STATE_FILE = resolve(process.cwd(), ".zeke/eval-state.json");
env.ZEKE_ATTACHMENT_DIR = resolve(process.cwd(), ".zeke/eval-attachments");
env.BLOB_READ_WRITE_TOKEN = "";
env.ZEKE_EMAIL_ENABLED = "";
env.ZEKE_WHATSAPP_ENABLED = "";

const args = ["eval", ...process.argv.slice(2)];
const result = spawnSync("npx", ["eve", ...args], { stdio: "inherit", env });
process.exit(result.status ?? 1);
