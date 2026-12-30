// @vitest-environment node
import { expect, test } from "vitest";

import { resolveRoute } from "../helpers/resolveRoute";

const BASE = "/uk/couple-penalties";
const CHILD = "https://uk-couple-penalties.vercel.app";

test.each([BASE, `${BASE}/_next/static/chunks/app.js?v=1`])(
  "proxies %s to the same path and query on the couple penalties zone",
  async (path) => {
    const { hops, upstream } = await resolveRoute(path);
    expect(hops).toEqual([]);
    expect(upstream?.href).toBe(`${CHILD}${path}`);
  },
);
