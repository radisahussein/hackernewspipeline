import { describe, expect, test } from "vitest";
import { Fixture, WEEK } from "./db";

// Intents ported from the retired Streamlit dashboard's test_dashboard.py.

describe("flags", () => {
  test("every flagged keyword is listed once, most unusual first", async () => {
    const f = await Fixture.create();
    const names = ["Rust", "Zig", "Go", "Kotlin", "Swift", "Ruby"];
    for (const [i, name] of names.entries()) {
      await f.week(name, 0, 5, { z: 10 - i, trending: true });
      for (let j = 0; j < 2; j++) await f.story(100 * i + j + 10, name, `2024-01-${16 + j} 10:00:00`, j);
    }
    const site = await f.site();
    expect(site.flags[WEEK].map((x) => x.keyword)).toEqual(names);
  });

  test("the top story comes from that week, not the Sunday before or after", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 2, 5, { z: 5, trending: true });
    await f.story(11, "Rust", "2024-01-14 23:00:00", 900);
    await f.story(12, "Rust", "2024-01-21 23:00:00", 50);
    await f.story(13, "Rust", "2024-01-15 00:00:00", 40);
    await f.story(14, "Rust", "2024-01-22 00:00:00", 700);
    const site = await f.site();
    expect(site.flags[WEEK][0].story).toBe(12);
  });

  test("a crashing keyword with no stories is listed with no story", async () => {
    const f = await Fixture.create();
    await f.week("Swift", 9, 0, { z: -3, crashing: true });
    const site = await f.site();
    expect(site.flags[WEEK]).toMatchObject([{ keyword: "Swift", story: null }]);
  });
});

describe("weeks", () => {
  test("the scored weeks end at the latest complete week, not the week in progress", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 2, 5);
    await f.inProgress("Rust", 1);
    const site = await f.site();
    expect([site.scored.at(-1), site.weeks.at(-1)]).toEqual([WEEK, "2024-01-22"]);
  });

  test("a keyword missing from the weekly table is refused, not shown without a category", async () => {
    const f = await Fixture.create();
    await f.week("NotInTheTaxonomy", 2, 5);
    await expect(f.site()).rejects.toThrow(/categories\.json/);
  });
});

describe("top stories", () => {
  test("a keyword's top stories in a period leave out older stories", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 2, 5);
    await f.story(21, "Rust", "2020-01-01 00:00:00", 5000);
    await f.story(22, "Rust", "2024-01-16 00:00:00", 30);
    const site = await f.site();
    expect([site.top.Rust["3m"], site.top.Rust.all]).toEqual([[22], [21, 22]]);
  });
});
