import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, test } from "vitest";

import {
  formatChartValue,
  niceTicks,
  parseBlogChartSpec,
} from "@/components/blog/BlogChart";
import { parseHouseholdSpec } from "@/components/blog/BlogHousehold";
import {
  CHART_FENCE,
  HOUSEHOLD_FENCE,
  chartBlocksAsProse,
  readingTimeLabel,
} from "@/components/blog/chartReadingText";

const ARTICLES = join(__dirname, "../../../../app/src/data/posts/articles");

function chartFences(markdown: string): string[] {
  return [...markdown.matchAll(CHART_FENCE)].map((m) => m[1]);
}

const posts = readdirSync(ARTICLES)
  .filter((f) => f.endsWith(".md"))
  .map((f) => ({ file: f, markdown: readFileSync(join(ARTICLES, f), "utf8") }));

describe("chart blocks in posts", () => {
  test("every household block in every post parses", () => {
    const blocks = posts.flatMap(({ file, markdown }) =>
      [...markdown.matchAll(HOUSEHOLD_FENCE)].map((m) => ({ file, raw: m[1] })),
    );
    for (const { file, raw } of blocks) {
      expect(parseHouseholdSpec(raw), file).not.toBeNull();
    }
  });

  // An invalid spec renders nothing, so a broken block would vanish silently.
  test("every chart block in every post parses", () => {
    const blocks = posts.flatMap(({ file, markdown }) =>
      chartFences(markdown).map((raw) => ({ file, raw })),
    );
    expect(blocks.length).toBeGreaterThan(0);
    for (const { file, raw } of blocks) {
      expect(parseBlogChartSpec(raw), file).not.toBeNull();
    }
  });

  test("the 2025 SPM post draws its three figures as charts", () => {
    const post = posts.find(
      (p) => p.file === "2025-supplemental-poverty-measure.md",
    );
    const specs = chartFences(post?.markdown ?? "").map(parseBlogChartSpec);
    expect(specs.map((s) => s?.type)).toEqual([
      "stateMap",
      "waterfall",
      "stateMap",
    ]);
    for (const spec of specs) {
      if (spec?.type === "stateMap") expect(spec.data).toHaveLength(51);
      if (spec?.type === "waterfall") expect(spec.data).toHaveLength(4);
    }
    expect(post?.markdown).not.toMatch(
      /2025-supplemental-poverty-measure\/.*\.png/,
    );
  });
});

describe("SPM post figures", () => {
  const post = posts.find(
    (p) => p.file === "2025-supplemental-poverty-measure.md",
  );
  const [statesAvg, waterfall, effect] = chartFences(post?.markdown ?? "").map(
    parseBlogChartSpec,
  );
  const rows = (spec: typeof statesAvg) =>
    spec?.type === "stateMap"
      ? Object.fromEntries(
          spec.data.map((r) => [r[spec.stateKey], r[spec.valueKey ?? ""]]),
        )
      : {};

  // Spot checks against spm-threshold-paper's result files, so an edit to a
  // published figure fails here as well as in review.
  test("keeps the published values", () => {
    expect(rows(statesAvg)).toMatchObject({ LA: 19.0, ME: 6.4, CA: 17.8 });
    expect(rows(effect)).toMatchObject({ AL: 1.71, NE: 0.0, NY: 1.5 });
    expect(waterfall?.type === "waterfall" && waterfall.data[0]).toEqual({
      group: "All people",
      y2024_census: 13.04,
      resources_step: -0.7311,
      threshold_step: 0.8028,
      published_2025: 13.1117,
    });
  });
});

describe("California billionaire tax post figures", () => {
  const markdown =
    posts.find((p) => p.file === "california-billionaire-tax-marginal-rates.md")
      ?.markdown ?? "";
  const [phaseIn, liability, marginal] =
    chartFences(markdown).map(parseBlogChartSpec);

  // Initiative 25-0024, Section 50301(b), as the post reads it: the 5% rate
  // falls 0.1 point for each full $2 million by which net worth is below
  // $1.1 billion, not below zero. Counting net worth in $100,000 units keeps
  // the $2 million breakpoints exact. Net worth is in $ billions, tax in
  // $ millions, rates in percent.
  const ratePct = (billions: number) => {
    const shortfall = 11_000 - Math.round(billions * 10_000);
    if (shortfall <= 0) return 5;
    return Math.max(0, 50 - Math.floor(shortfall / 20)) / 10;
  };
  const taxM = (billions: number) => billions * 10 * ratePct(billions);
  const rows = (spec: typeof phaseIn) =>
    spec?.type === "line"
      ? (spec.data ?? []).map((r) => r as Record<string, number>)
      : [];
  /** The value a series draws at net worth `x`: a step series holds the last
   * row at or before `x` (Recharts' stepAfter), others join rows linearly. */
  const drawn = (spec: typeof phaseIn, key: string, x: number) => {
    const data = rows(spec);
    const step =
      spec?.type === "line" && spec.series.find((s) => s.key === key)?.step;
    const next = data.findIndex((r) => r.netWorth > x);
    const a = data[(next === -1 ? data.length : next) - 1];
    const b = data[next];
    if (step || !b || a.netWorth === x) return a[key];
    return (
      a[key] +
      ((x - a.netWorth) / (b.netWorth - a.netWorth)) * (b[key] - a[key])
    );
  };
  /** Every $100,000 of net worth the chart spans where it draws something
   * other than `rule`. A dropped or moved row shows up here. */
  const misses = (
    spec: typeof phaseIn,
    key: string,
    rule: (billions: number) => number,
  ) => {
    const data = rows(spec);
    const [lo, hi] = [data[0].netWorth, data[data.length - 1].netWorth].map(
      (v) => Math.round(v * 10_000),
    );
    const out: string[] = [];
    for (let u = lo; u <= hi; u++) {
      const x = u / 10_000;
      const [got, want] = [drawn(spec, key, x), rule(x)];
      if (Math.abs(got - want) > 1e-9) out.push(`$${x}B: ${got} vs ${want}`);
    }
    return out;
  };
  /** The marginal rate over the $2 million step, counted from $1.0 billion,
   * that net worth falls in: the change in tax over the step divided by it. */
  const stepRatePct = (billions: number) => {
    const units = Math.round(billions * 10_000);
    const start = (10_000 + 20 * Math.floor((units - 10_000) / 20)) / 10_000;
    return ((taxM(start + 0.002) - taxM(start)) / 2) * 100;
  };

  test("draws its three figures as line charts, not iframes", () => {
    expect([phaseIn, liability, marginal].map((s) => s?.type)).toEqual([
      "line",
      "line",
      "line",
    ]);
    expect(markdown).not.toMatch(/<iframe|\/charts\//);
  });

  test("the phase-in chart draws the initiative's rate at every $100,000", () => {
    expect(misses(phaseIn, "rate", ratePct)).toEqual([]);
  });

  test("the liability chart draws net worth times the rate at every $100,000", () => {
    expect(misses(liability, "tax", taxM)).toEqual([]);
  });

  test("the marginal rate chart draws each $2 million step's rate", () => {
    expect(misses(marginal, "marginal", stepRatePct)).toEqual([]);
    expect(misses(marginal, "statutory", () => 5)).toEqual([]);
  });

  test("matches the table and text beside the charts", () => {
    expect(
      [1, 1.002, 1.098, 1.1].map((x) => drawn(phaseIn, "rate", x)),
    ).toEqual([0, 0.1, 4.9, 5]);
    expect(
      [1, 1.002, 1.098, 1.1, 1.102, 2].map((x) =>
        drawn(liability, "tax", x).toFixed(1),
      ),
    ).toEqual(["0.0", "1.0", "53.8", "55.0", "55.1", "100.0"]);
    const steps = rows(marginal).filter(
      (r) => r.netWorth >= 1 && r.netWorth < 1.1,
    );
    expect(steps).toHaveLength(50);
    expect(Math.round(steps[0].marginal)).toBe(50);
    expect(Math.round(steps[49].marginal)).toBe(60);
    const mean = steps.reduce((sum, r) => sum + r.marginal, 0) / steps.length;
    expect(mean).toBeCloseTo(55, 9);
    expect(drawn(marginal, "marginal", 1.1)).toBe(5);
  });
});

describe("reading time", () => {
  test("counts a chart block as its title, subtitle, note and source", () => {
    const block =
      '```chart\n{"type": "bar", "title": "One two", "subtitle": "three", "note": "four", "source": "five six", "data": [{"a": 1}]}\n```';
    const words = (md: string) => chartBlocksAsProse(md).trim().split(/\s+/);
    expect(words(`Intro.\n\n${block}\n`)).toEqual([
      "Intro.",
      "One",
      "two",
      "three",
      "four",
      "five",
      "six",
    ]);
    expect(chartBlocksAsProse("```chart\n{broken\n```").trim()).toBe("");
    // A closing fence with trailing spaces or a CR still ends the block, so
    // the prose after it counts.
    const loose = block.replace(/```$/, "```  ").replace(/\n/g, "\r\n");
    expect(
      words(`${loose}\r\nAfter the chart.\r\n\n\`\`\`js\nx\n\`\`\``),
    ).toEqual(expect.arrayContaining(["After", "the", "chart.", "six"]));
  });

  // Replacing the PNGs with charts leaves each post's reading time as it was.
  test("keeps the SPM posts' reading times", () => {
    const text = (file: string) =>
      posts.find((p) => p.file === file)?.markdown ?? "";
    expect(readingTimeLabel(text("2025-supplemental-poverty-measure.md"))).toBe(
      "10 min read",
    );
    expect(readingTimeLabel(text("2025-spm-poverty-prediction.md"))).toBe(
      "13 min read",
    );
  });
});

describe("niceTicks", () => {
  test("gives a finite axis for values near the largest double", () => {
    for (const values of [
      [1.6e308],
      [-1.6e308],
      [Number.MAX_VALUE],
      [-1.29e308, 1],
      [-8e307, 9e307],
    ]) {
      const { domain, ticks, decimals } = niceTicks(values);
      expect(domain.every(Number.isFinite)).toBe(true);
      expect(domain[0]).toBeLessThanOrEqual(Math.min(0, ...values));
      expect(domain[1]).toBeGreaterThanOrEqual(Math.max(0, ...values));
      expect(() =>
        ticks.map((t) => formatChartValue(t, { decimals })),
      ).not.toThrow();
    }
  });

  test("gives a usable axis for spans too small to step through", () => {
    for (const v of [5e-324, 1e-300, 1e-12]) {
      const { domain, ticks, decimals } = niceTicks([v]);
      expect(domain).toEqual([0, 0.25]);
      expect(ticks).toEqual([0, 0.25]);
      expect(() =>
        ticks.map((t) => formatChartValue(t, { decimals })),
      ).not.toThrow();
    }
  });

  // Invariants: the domain holds zero and every value, the ticks start and
  // end on the domain, and they are evenly spaced.
  test("covers the values with evenly spaced ticks", () => {
    fc.assert(
      fc.property(
        fc.array(fc.double({ min: -1e6, max: 1e6, noNaN: true }), {
          minLength: 1,
          maxLength: 20,
        }),
        (values) => {
          const { domain, ticks } = niceTicks(values);
          const tol =
            1e-9 * Math.max(1, Math.abs(domain[0]), Math.abs(domain[1]));
          expect(domain[0]).toBeLessThanOrEqual(Math.min(0, ...values) + tol);
          expect(domain[1]).toBeGreaterThanOrEqual(
            Math.max(0, ...values) - tol,
          );
          expect(ticks[0]).toBeCloseTo(domain[0], 6);
          expect(ticks[ticks.length - 1]).toBeCloseTo(domain[1], 6);
          const step = ticks[1] - ticks[0];
          for (let i = 1; i < ticks.length; i++) {
            expect(
              Math.abs(ticks[i] - ticks[i - 1] - step),
            ).toBeLessThanOrEqual(1e-6 * Math.max(1, Math.abs(step)));
          }
        },
      ),
    );
  });
});

describe("state charitable giving post figures", () => {
  const markdown =
    posts.find((p) => p.file === "us-state-charitable-deductions-2026.md")
      ?.markdown ?? "";
  const [map, byEarnings] = chartFences(markdown).map(parseBlogChartSpec);
  const FILERS = ["homeowner", "renter"];
  const mapped = new Map(
    map?.type === "stateMap" ? map.data.map((r) => [r.state, r]) : [],
  );
  const views = byEarnings?.type === "line" ? (byEarnings.views ?? []) : [];

  test("maps every state for both filers", () => {
    expect(mapped.size).toBe(51);
    expect(map?.type === "stateMap" && map.views?.map((v) => v.key)).toEqual(
      FILERS,
    );
    expect(mapped.get("CA")).toMatchObject({ homeowner: 8.5, renter: 0 });
    expect(mapped.get("MA")).toMatchObject({ homeowner: 5, renter: 5 });
    expect(mapped.get("TX")).toMatchObject({ homeowner: 0, renter: 0 });
  });

  test("sets apart the nine states that don't tax wages from the other zeros", () => {
    const spec = map?.type === "stateMap" ? map : undefined;
    expect(spec?.setApart?.label).toBe("No income tax on wages");
    const states = spec?.setApart?.states ?? [];
    expect([...states].sort()).toEqual("AK FL NH NV SD TN TX WA WY".split(" "));
    for (const state of states) {
      expect(mapped.get(state)).toMatchObject({ homeowner: 0, renter: 0 });
    }
    const taxed = [...mapped.values()]
      .filter((r) => r.homeowner === 0 && !states.includes(String(r.state)))
      .map((r) => r.state);
    expect(taxed.sort()).toEqual("CT IL IN LA MI NJ OH PA RI SC WV".split(" "));
  });

  test("charts exactly the states that save a filer something, and agrees with the map at $100,000", () => {
    const saving = [...mapped.values()].filter((r) => r.homeowner !== 0);
    expect(new Set(views.map((v) => v.key))).toEqual(
      new Set(saving.map((r) => r.state)),
    );
    for (const view of views) {
      expect(view.data.map((r) => r.wages)).toEqual(
        Array.from({ length: 81 }, (_, i) => 2_500 * i),
      );
      const at100k = view.data.find((r) => r.wages === 100_000);
      const federal = { homeowner: 19.8, renter: 4.4 };
      for (const filer of ["homeowner", "renter"] as const) {
        const state = mapped.get(view.key)?.[filer];
        expect(at100k?.[`${filer}_state`], view.name).toBe(state);
        // The text says what to add to the map's figures for both taxes together.
        expect(at100k?.[`${filer}_total`], view.name).toBeCloseTo(
          Number(state) + federal[filer],
          5,
        );
      }
    }
  });

  test("says on the map what each filer can claim, and why each state's lines move", () => {
    const apart = map?.type === "stateMap" ? map.setApart?.states : undefined;
    for (const [state, row] of mapped) {
      const rules = [row.homeownerRule, row.renterRule];
      if (apart?.includes(String(state))) {
        expect(rules, String(state)).toEqual([undefined, undefined]);
      } else if (row.homeowner === 0) {
        const none = "No general deduction or credit for gifts";
        expect(rules, String(state)).toEqual([none, none]);
      } else {
        expect(row.homeownerRule, String(state)).toMatch(
          /^(\$[45],\d{3} deduction at |\d% credit on \$)/,
        );
        expect(row.renterRule, String(state)).toBeTruthy();
      }
    }
    for (const [state, row] of mapped) {
      // The text says how much federal savings add in every state.
      const sums = [
        [row.homeownerTotal, Number(row.homeowner) + 19.8],
        [row.renterTotal, Number(row.renter) + 4.4],
      ];
      for (const [total, sum] of sums) {
        expect(Number(total), String(state)).toBeCloseTo(Number(sum), 5);
      }
    }
    for (const view of views) expect(view.note, view.name).toBeTruthy();
    expect(views.find((v) => v.key === "ME")?.note).toContain("$177,500");
  });

  test("counts the states the text counts", () => {
    const states = [...mapped.values()].filter((r) => r.state !== "DC");
    expect(states.filter((r) => r.homeowner === 0)).toHaveLength(20);
    expect(states.filter((r) => r.renter !== 0)).toHaveLength(18);
  });
});
