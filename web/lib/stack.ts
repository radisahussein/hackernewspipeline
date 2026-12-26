import { readFileSync } from "node:fs";
import { join } from "node:path";
import stack from "../data/stack.json";

export type StackItem = { name: string; version: string; role: string };
export type StackGroup = { title: string; items: StackItem[] };

type Lock = { packages: Record<string, { version: string }> };

/** The site's own packages read from its lock file, so the page cannot drift from what the build uses.
 * The Python side lives in data/stack.json because the build sees only web/; a test keeps it equal to uv.lock. */
export function loadStack(webDir = process.cwd()): StackGroup[] {
  const lock = JSON.parse(readFileSync(join(webDir, "package-lock.json"), "utf8")) as Lock;
  const js = (pkg: string) => lock.packages[`node_modules/${pkg}`].version;
  const py = stack.python;
  return [
    {
      title: "Pipeline",
      items: [
        { name: "Python", version: py.python, role: "language" },
        { name: "httpx", version: py.httpx, role: "fetches stories from the Hacker News search API" },
        { name: "DuckDB", version: py.duckdb, role: "stores the stories and every derived table" },
        { name: "pandas", version: py.pandas, role: "data frames in the keyword step" },
        { name: "Prefect", version: py.prefect, role: "runs the daily flow and its quality checks" },
        { name: "pytest", version: py.pytest, role: "tests" },
      ],
    },
    {
      title: "Site",
      items: [
        { name: "Next.js", version: js("next"), role: "builds static pages" },
        { name: "React", version: js("react"), role: "the interactive charts and tables" },
        { name: "Tailwind CSS", version: js("tailwindcss"), role: "styling" },
        { name: "DuckDB Node client", version: js("@duckdb/node-api"), role: "reads the database at build time" },
        { name: "TypeScript", version: js("typescript"), role: "types" },
        { name: "Vitest", version: js("vitest"), role: "tests" },
      ],
    },
  ];
}
