import { describe, expect, test } from "vitest";
import { spreadLabels } from "@/components/TrendChart";
import { tableHeadline, trendHeadline, weekHeadline, weekNumbers } from "@/lib/headlines";
import { Fixture, WEEK } from "./db";

describe("week headline", () => {
  test("names the most unusual keyword and says all flagged were up", async () => {
    const f = await Fixture.create();
    await f.week("HashiCorp", 0, 24, { z: 9, trending: true });
    await f.week("Terraform", 2, 21, { z: 5, trending: true });
    const { headline, summary } = weekHeadline(await f.site(), WEEK, "All");
    expect([headline, summary]).toEqual([
      "HashiCorp: 24 stories, against about 1 in a typical week",
      "2 keywords were unusual that week, all of them up.",
    ]);
  });

  test("a week with no flags says nothing was unusual", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 10, 11);
    expect(weekHeadline(await f.site(), WEEK, "All").headline).toBe("Nothing unusual that week");
  });

  test("a mixed week counts the ups and downs", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 10, 40, { z: 4, trending: true });
    await f.week("Zig", 10, 30, { z: 3, trending: true });
    await f.week("Perl", 40, 10, { z: -4, crashing: true });
    expect((weekHeadline(await f.site(), WEEK, "All")).summary).toBe("3 keywords were unusual that week, 2 up and 1 down.");
  });
});

describe("week numbers", () => {
  test("count all stories, the ones naming a keyword and the keywords mentioned", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 1, 2);
    await f.week("Perl", 0, 0);
    await f.story(10, "Rust", "2024-01-16");
    await f.story(11, "Rust", "2024-01-17");
    await f.con.run("INSERT INTO raw_stories (story_id, title, created_at) VALUES (12, 'no keyword', '2024-01-18')");
    const n = weekNumbers(await f.site(), WEEK, "All");
    expect([n.stories, n.named, n.mentioned, n.keywords]).toEqual([3, 2, 1, 2]);
  });

  test("the share is the named stories as a percentage of all stories", async () => {
    const f = await Fixture.create();
    await f.week("Rust", 1, 1);
    await f.story(10, "Rust", "2024-01-16");
    await f.con.run("INSERT INTO raw_stories (story_id, title, created_at) VALUES (12, 'none', '2024-01-18'), (13, 'none', '2024-01-18'), (14, 'none', '2024-01-18')");
    expect(weekNumbers(await f.site(), WEEK, "All").share).toBe(25);
  });
});

describe("trend headline", () => {
  const weeks = ["2024-06-03", "2024-06-10", "2024-06-17"];
  const s = (keyword: string, stories: number[]) => ({ keyword, stories, hype: [0, 0, 0] });

  test("picks the keyword that changed most", () => {
    expect(trendHeadline(weeks, [s("Go", [10, 11, 12]), s("Rust", [41, 80, 119])], "2024-06-17"))
      .toBe("Rust went from 41 stories a week in June to 119");
  });

  test("a keyword that did not change is said to have held", () => {
    expect(trendHeadline(weeks, [s("Go", [7, 9, 7])], "2024-06-17")).toBe("Go held at 7 stories a week since June");
  });
});

describe("table headline", () => {
  test("names the leader and counts the keywords mentioned", () => {
    expect(tableHeadline([{ keyword: "Python", stories: 1 }, { keyword: "Zig", stories: 1 }, { keyword: "Perl", stories: 0 }]))
      .toBe("Python led with 1 story; 2 of 3 keywords were mentioned");
  });
});

describe("line-end names", () => {
  test("names whose lines end close together are pushed apart by the gap", () => {
    expect(spreadLabels([100, 102, 160], 14, 0, 300)).toEqual([100, 114, 160]);
  });

  test("each name keeps its own position in the result", () => {
    expect(spreadLabels([160, 100], 14, 0, 300)).toEqual([160, 100]);
  });

  test("names that would pass the bottom are shifted up to stay inside it", () => {
    expect(spreadLabels([310, 310, 310], 14, 0, 300)).toEqual([272, 286, 300]);
  });

  test("a name near the top is kept at the top limit", () => {
    expect(spreadLabels([5], 14, 16, 300)).toEqual([16]);
  });
});
