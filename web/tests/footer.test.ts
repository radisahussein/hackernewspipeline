// Source: the captain's ask for a copyright and contact footer on every site (SCR-109 plan).
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Footer } from "@/components/Footer";

describe("Footer", () => {
  const html = renderToStaticMarkup(createElement(Footer));

  it("shows the copyright line with the owner's name", () => {
    expect(html).toContain("© 2026 Radisa Rachmadi");
  });

  it("links the email, GitHub and LinkedIn", () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([
      "mailto:radisahrachmadi@gmail.com",
      "https://github.com/radisahussein",
      "https://www.linkedin.com/in/radisarachmadi",
    ]);
  });
});
