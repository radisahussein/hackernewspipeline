// Puts the published database where the build reads it. Set HN_DB_PATH to use a local copy.
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const url = process.env.HN_DB_URL ?? "https://github.com/radisahussein/hackernewspipeline/releases/download/v1.0.0/hn.duckdb";
const target = resolve(here, "..", ".data", "hn.duckdb");

if (process.env.HN_DB_PATH) {
  if (!existsSync(process.env.HN_DB_PATH)) throw new Error(`HN_DB_PATH ${process.env.HN_DB_PATH} does not exist`);
  console.log(`Using ${process.env.HN_DB_PATH}`);
} else {
  mkdirSync(dirname(target), { recursive: true });
  const response = await fetch(url, { redirect: "follow" });
  if (!response.ok || !response.body) throw new Error(`Download of ${url} failed: HTTP ${response.status}`);
  // A partial file must never sit under the name the build opens.
  const part = `${target}.part`;
  await pipeline(Readable.fromWeb(response.body), createWriteStream(part));
  renameSync(part, target);
  console.log(`Downloaded ${(statSync(target).size / 1e6).toFixed(0)} MB to ${target}`);
}
