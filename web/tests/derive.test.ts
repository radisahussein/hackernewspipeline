import { describe, expect, test } from "vitest";
import { keywordsOf, movers, topStories, trend, weekTable } from "@/lib/derive";
import { colourSlots } from "@/lib/slots";
import { parseView, viewSearch } from "@/lib/urlstate";
import { Fixture, WEEK } from "./db";

async function site(rows: [string, number, number][]) {
  const f = await Fixture.create();
  for (const r of rows) await f.week(...r);
  return { f, data: await f.site() };
}

describe("movers", () => {
  test("companies list each keyword once with a signed change", async () => {
    const { data } = await site([["HashiCorp", 0, 19], ["Anthropic", 52, 61], ["Databricks", 5, 0], ["OpenAI", 71, 50], ["Snowflake", 7, 7], ["Python", 10, 30]]);
    expect(movers(data, WEEK, "Companies").map((m) => [m.keyword, m.label])).toEqual([
      ["HashiCorp", "+19 (0 → 19)"], ["Anthropic", "+9 (52 → 61)"], ["Databricks", "-5 (5 → 0)"], ["OpenAI", "-21 (71 → 50)"],
    ]);
  });

  test("a keyword under five stories in both weeks is left out", async () => {
    const { data } = await site([["Posit", 2, 4], ["Confluent", 5, 1]]);
    expect(movers(data, WEEK, "All").map((m) => m.keyword)).toEqual(["Confluent"]);
  });

  test("the six biggest in each direction are kept", async () => {
    const up = ["Python", "Rust", "Go", "Zig", "Kotlin", "Swift", "Ruby", "Java"];
    const down = ["Docker", "Kubernetes", "Terraform", "Kafka", "Airflow", "Helm", "Ansible", "Pulumi"];
    const rows: [string, number, number][] = [];
    up.forEach((k, i) => rows.push([k, 20, 21 + i]));
    down.forEach((k, i) => rows.push([k, 20, 19 - i]));
    const { data } = await site(rows);
    expect(movers(data, WEEK, "All").map((m) => m.keyword)).toEqual([
      "Java", "Ruby", "Swift", "Kotlin", "Zig", "Go", "Terraform", "Kafka", "Airflow", "Helm", "Ansible", "Pulumi",
    ]);
  });
});

describe("keywords and tables", () => {
  test("a category lists its keywords with most stories first", async () => {
    const { data } = await site([["Python", 5, 10], ["Rust", 5, 30], ["Claude", 90, 90]]);
    expect(keywordsOf(data, "Languages")).toEqual(["Rust", "Python"]);
  });

  test("the week table has the week's stories, change, weeks of stories up to it and the hype", async () => {
    const { data } = await site([["Rust", 5, 30]]);
    expect(weekTable(data, WEEK, "All")).toMatchObject([{ keyword: "Rust", stories: 30, change: 25, trend: [5, 30], hype: 50 }]);
  });
});

describe("trend", () => {
  test("a sparse keyword has every week of the period with zeros", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 2, 5);
    await f.week("Zig", 0, 1);
    const data = await f.site();
    expect(trend(data, ["Zig"], "all").series[0].stories).toEqual([0, 1]);
  });

  test("top stories merge the picked keywords, most points first, each story once", async () => {
    const { f } = await site([["Rust", 2, 5], ["Zig", 2, 5]]);
    await f.story(31, "Rust", "2024-01-16 00:00:00", 10);
    await f.story(32, "Zig", "2024-01-16 00:00:00", 90);
    await f.con.run("INSERT INTO keyword_events VALUES (31, 'Zig')");
    const data = await f.site();
    expect(topStories(data, ["Rust", "Zig"], "3m").map((s) => [s.id, s.keywords])).toEqual([[32, ["Zig"]], [31, ["Rust", "Zig"]]]);
  });
});

describe("colours and address", () => {
  test("adding a keyword keeps the existing colours", () => {
    expect(colourSlots({ Rust: 0, Go: 1 }, ["Rust", "Go", "Zig"], 6)).toEqual({ Rust: 0, Go: 1, Zig: 2 });
  });

  test("removing a keyword keeps the others and frees its slot", () => {
    expect(colourSlots({ Rust: 0, Go: 1, Zig: 2 }, ["Rust", "Zig", "C++"], 6)).toEqual({ Rust: 0, Zig: 2, "C++": 1 });
  });

  test("picks survive a round trip through the address", () => {
    const view = { week: "2024-01-08", category: "Tools", keywords: ["Docker", "C++"], period: "1y" as const };
    const parsed = parseView(viewSearch(view), ["2024-01-08"], ["Tools"], () => true);
    expect(parsed).toEqual(view);
  });

  test("an address with an unknown week or category falls back to the defaults", () => {
    const parsed = parseView("?week=1999-01-01&cat=Nope&period=zz", ["2024-01-08"], ["Tools"], () => true);
    expect(parsed).toEqual({ week: null, category: "All", keywords: null, period: "6m" });
  });
});
