import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildOpenApiDocument } from "../apps/api/src/openapi/index.ts";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
await mkdir(resolve(root, "docs"), { recursive: true });
await writeFile(resolve(root, "docs/openapi.json"), `${JSON.stringify(buildOpenApiDocument(), null, 2)}\n`, "utf8");
