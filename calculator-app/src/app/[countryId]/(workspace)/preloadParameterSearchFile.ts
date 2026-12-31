import { headers } from "next/headers";
import { preload } from "react-dom";
import { parameterSearchFileAddress } from "@/api/publicApi/searchFile";
import { readPageRunningPolicyengineVersion } from "../pageRunningPolicyengineVersion";

/**
 * Puts a `<link rel="preload" as="fetch">` for the search file of API v2's
 * running version in the page's HTML, so the browser downloads it while
 * the page's scripts load; the search catalog's own read of the same
 * address then uses that download. Only on pages that search the file
 * soon after they open (Build, Reforms and Households): on others the
 * browser would download a file they don't read, and warn about it.
 *
 * `crossOrigin: 'anonymous'` matches the read's request (mode `cors`,
 * credentials `same-origin`), so the browser reuses the download. Nothing
 * is preloaded when the server has no version.
 *
 * Only for a request that loads the page's HTML. A client-side navigation
 * or a refresh reads nothing and preloads nothing: the app's scripts
 * already run and read the search file themselves. On a client-side
 * navigation Next.js doesn't render the country layout again, so the page
 * keeps the version it holds, and a new read could name another version
 * and download a file the page doesn't use. (A prefetch of these pages
 * stops at the workspace's loading boundary and doesn't run the page.)
 */
export async function preloadParameterSearchFile(
  countryId: string,
): Promise<void> {
  if (await isRequestFromAppScripts()) {
    return;
  }
  const policyengineVersion =
    await readPageRunningPolicyengineVersion(countryId);
  if (policyengineVersion === null) {
    return;
  }
  preload(parameterSearchFileAddress(countryId, policyengineVersion), {
    as: "fetch",
    crossOrigin: "anonymous",
  });
}

/**
 * Whether the page renders for one of the app's own requests rather than
 * for a page load. Next.js marks the app's requests with an `rsc: 1`
 * header, but removes that header from what `headers()` returns, so this
 * reads the browser's fetch metadata instead: a page load is
 * `Sec-Fetch-Mode: navigate`, and the app's fetch is `cors`. Without the
 * header (an older browser, or a client that isn't a browser), it counts as
 * a page load, so the page keeps its preload.
 */
async function isRequestFromAppScripts(): Promise<boolean> {
  const fetchMode = (await headers()).get("sec-fetch-mode");
  return fetchMode !== null && fetchMode !== "navigate";
}
