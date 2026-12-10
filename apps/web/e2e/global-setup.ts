import path from "node:path";
import { execSync } from "node:child_process";
import type { FullConfig } from "@playwright/test";

export default function globalSetup() {
  if (!process.env.SEED_PASSWORD) throw new Error("SEED_PASSWORD must be set before running e2e tests.");
  const repoRoot = path.resolve(__dirname, "../../..");
  const output = execSync("pnpm --filter api exec dotenv -e ../../.env -- tsx scripts/e2e-fixtures.ts", { cwd: repoRoot, encoding: "utf8", windowsHide: true });
  const line = output.trim().split(/\r?\n/).at(-1);
  if (!line) throw new Error("The e2e fixture script returned no JSON.");
  process.env.E2E_FIXTURES = JSON.stringify(JSON.parse(line));
}
