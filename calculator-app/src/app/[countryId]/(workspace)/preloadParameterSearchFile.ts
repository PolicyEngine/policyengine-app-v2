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
 * Only for a request that loads the page's HTML. A client-side navigation,
 * a prefetch or a refresh reads nothing and preloads nothing: the app's
 * scripts already run and read the search file themselves at the version
 * the page holds, and Next.js doesn't render the country layout again, so
 * a new read could name another version and download a file the page
 * doesn't use.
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
 * Whether Next.js renders the page for the app's own scripts rather than for
 * a page load: it marks client-side navigations, prefetches and refreshes
 * with an `rsc: 1` header, and strips the header from every other request.
 */
async function isRequestFromAppScripts(): Promise<boolean> {
  return (await headers()).get("rsc") === "1";
}
