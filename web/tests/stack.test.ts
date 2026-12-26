// Source: SCR-145 approved plan: the stack's versions are read from the code, so the page stays true.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadStack } from "@/lib/stack";

const uvLock = readFileSync(new URL("../../uv.lock", import.meta.url), "utf8");
const locked = (name: string) => uvLock.match(new RegExp(`\\[\\[package\\]\\]\\nname = "${name}"\\nversion = "([^"]+)"`))?.[1];

describe("loadStack", () => {
  const items = Object.fromEntries(loadStack().flatMap((g) => g.items.map((i) => [i.name, i.version])));

  it.each([["httpx", "httpx"], ["DuckDB", "duckdb"], ["pandas", "pandas"], ["Prefect", "prefect"], ["pytest", "pytest"]])(
    "lists %s at the version uv.lock pins",
    (name, pkg) => expect(items[name]).toBe(locked(pkg)),
  );

  it("lists Python at the minor version the project pins", () => {
    expect(items.Python).toBe(readFileSync(new URL("../../.python-version", import.meta.url), "utf8").trim());
  });

  it("lists Next.js at the installed major version of web/package.json", () => {
    const wanted = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).dependencies.next;
    expect(items["Next.js"].split(".")[0]).toBe(wanted.replace(/^\D+/, "").split(".")[0]);
  });
});
