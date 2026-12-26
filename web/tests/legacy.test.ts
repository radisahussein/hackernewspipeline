// Source: SCR-145 approved plan: old dashboard links at the root forward to /dashboard with their view.
import { describe, expect, it } from "vitest";
import { dashboardTarget } from "@/lib/legacy";

describe("dashboardTarget", () => {
  it("forwards a link carrying the dashboard's picks, keeping them", () => {
    expect(dashboardTarget("?cat=Languages&kw=Rust,Go&period=1y&week=2026-12-07", "")).toBe(
      "/dashboard?cat=Languages&kw=Rust,Go&period=1y&week=2026-12-07",
    );
  });

  it("forwards a link to a dashboard section, keeping the hash", () => {
    expect(dashboardTarget("", "#how")).toBe("/dashboard#how");
  });

  it("forwards a link with both picks and a section", () => {
    expect(dashboardTarget("?period=3m", "#trends")).toBe("/dashboard?period=3m#trends");
  });

  it("leaves a plain visit on the project page", () => {
    expect(dashboardTarget("", "")).toBeNull();
  });

  it("leaves a link with unrelated parameters or a section of the project page alone", () => {
    expect(dashboardTarget("?utm_source=news", "#stack")).toBeNull();
  });
});
