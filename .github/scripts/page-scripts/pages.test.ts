import { describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { postSlugs } from "../../../app/src/data/posts/postSlugs";
import { appZoneRewrites } from "../../../website/src/data/appZoneRoutes";
import { ARTICLES, buildList, readRules, RELEASE, type Rule } from "./pages";

const WWW = "https://www.policyengine.org";
const APP = "https://app.policyengine.org";

const tool = (source: string, more: Partial<Rule> = {}): Rule => ({
  site: "website",
  source,
  destination: `https://tool.example${source}`,
  ...more,
});
const urls = (rules: Rule[], sitemap: string[] | null = null) =>
  buildList(rules, sitemap).pages.map(({ url }) => url);

describe("the list built from the repository today", () => {
  test("given every routing rule then each is a page or has a reason", async () => {
    const list = buildList(await readRules(), null);

    expect(list.unclassified).toEqual([]);
    expect(list.pages.length).toBeGreaterThan(0);
  });

  test("given the appZoneRewrites then every entry is in the list", async () => {
    const list = buildList(await readRules(), null);
    const pages = new Set(list.pages.map(({ url }) => url));
    const assets = new Set(
      list.notPages
        .filter(({ reason }) => reason === "asset")
        .map(({ rule }) => rule),
    );

    const absent = appZoneRewrites.filter(({ source }) => {
      const page = source.replace("/:path*", "").replace(":countryId", "uk");
      return !pages.has(WWW + page) && !assets.has(`website ${source}`);
    });

    expect(appZoneRewrites.length).toBeGreaterThan(0);
    expect(absent).toEqual([]);
  });

  test("given both applications then their own pages are in the list", async () => {
    const { pages } = buildList(await readRules(), null);

    for (const country of ["us", "uk"]) {
      for (const page of ["build", "reforms", "bills", "households"]) {
        expect(pages).toContainEqual({
          url: `${APP}/${country}/${page}`,
          own: true,
        });
      }
      expect(pages).toContainEqual({ url: `${WWW}/${country}`, own: true });
    }
    for (const path of ["/us/givecalc", "/poverty", "/tutorial", "/us/api"]) {
      expect(pages).toContainEqual({ url: WWW + path, own: false });
    }
  });

  test("given pages that no rule names by itself then they are in the list", async () => {
    const { pages } = buildList(await readRules(), null);

    for (const [url, own] of [
      [`${APP}/us/households/new`, true],
      [`${APP}/uk/households/new`, true],
      [`${WWW}/releases/${RELEASE.version}`, true],
      [`${WWW}/us/api/terms`, false],
      [`${WWW}/uk/api/terms`, false],
      [`${WWW}/uk/model/data`, false],
      [`${WWW}/us/model/rules`, false],
    ] as const) {
      expect(pages).toContainEqual({ url, own });
    }
  });

  test("given the public HTML files then each is a page of our own", async () => {
    const { pages } = buildList(await readRules(), null);
    const files = execFileSync("git", ["ls-files", "app/public/assets"], {
      cwd: fileURLToPath(new URL("../../..", import.meta.url)),
      encoding: "utf8",
    })
      .split("\n")
      .filter((file) => file.endsWith(".html"));

    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const url = WWW + file.replace("app/public", "");
      expect(pages).toContainEqual({ url, own: true });
    }
  });

  const text = (path: string) => {
    const slug = path.split("/").at(-1)!;
    expect(postSlugs()).toContain(slug);
    const folder = "../../../app/src/data/posts/articles/";
    return readFileSync(new URL(`${folder}${slug}.md`, import.meta.url), {
      encoding: "utf8",
    });
  };

  test("given the release then a published article names it", () => {
    expect(text(RELEASE.article)).toContain(`(policyengine ${RELEASE.version}`);
  });

  test("given the two articles then one has a chart and one a video", () => {
    expect(text(ARTICLES.chart)).toContain("```chart");
    expect(text(ARTICLES.video)).toContain("https://www.youtube.com/embed/");
  });
});

describe("a made-up routing rule", () => {
  test("given a new tool then its page joins by itself", () => {
    const list = buildList([tool("/us/new"), tool("/us/new/:path*")], null);

    expect(list.pages).toEqual([{ url: `${WWW}/us/new`, own: false }]);
    expect(list.unclassified).toEqual([]);
  });

  test("given a tool for every country then each country's page joins", () => {
    expect(urls([tool("/:countryId/new")])).toEqual(
      ["us", "uk", "ca", "ng", "il"].map((id) => `${WWW}/${id}/new`),
    );
  });

  test.each([
    ["a name to fill in", tool("/us/new/:name")],
    ["a pattern", tool("/us/:name(one|two)")],
    ["only the addresses below a path", tool("/us/new/:path*")],
    ["a file", tool("/us/new.json")],
    ["an API address", tool("/api/new")],
    [
      "a redirect to a name to fill in",
      tool("/us/old/:name", { redirect: true, destination: "/us/new/:name" }),
    ],
    [
      "a redirect that leads nowhere in any country",
      tool("/:countryId/old", { redirect: true, destination: "/:countryId/x" }),
    ],
  ])("given %s then it is unclassified", (_, rule) => {
    const list = buildList([rule], null);

    expect(list.unclassified).toEqual([`website ${rule.source}`]);
    expect(list.pages).toEqual([]);
  });

  test("given a redirect then the page it leads to is in the list", () => {
    const redirect = (source: string, destination: string) =>
      tool(source, { redirect: true, destination });
    const list = buildList(
      [
        tool("/us/new"),
        redirect("/us/old/:path*", "/us/new/:path*"),
        redirect("/:countryId/older", "/:countryId/new"),
        redirect("/us/else", "https://elsewhere.example"),
      ],
      null,
    );

    expect(list.pages).toEqual([{ url: `${WWW}/us/new`, own: false }]);
    expect(list.unclassified).toEqual([]);
    expect(list.notPages).toEqual([
      { rule: "website /us/else", reason: "another site" },
    ]);
  });
});

describe("the public sitemap", () => {
  const post = `${WWW}${ARTICLES.video}`;

  test("given pages and reports then it adds the pages and one report", () => {
    const list = buildList(
      [tool("/us/new"), tool("/us/new/:path*")],
      [
        post,
        `${WWW}/us/research/a-report`,
        `${WWW}/uk/research/another-report`,
        `${WWW}/us/new/inside?country=us`,
        "https://elsewhere.example/page",
        "not an address",
      ],
    );

    expect(list.pages).toEqual([
      { url: `${WWW}/us/new`, own: false },
      { url: `${WWW}/us/research/a-report`, own: true },
      { url: `${WWW}/us/new/inside`, own: false },
    ]);
    expect(list.missing).toEqual([]);
  });

  test("given no sitemap or no report in it then the list says so", () => {
    expect(buildList([], null).missing).toHaveLength(1);
    expect(buildList([], [post]).missing).toHaveLength(1);
  });
});
