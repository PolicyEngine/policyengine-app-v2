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
 */
export async function preloadParameterSearchFile(
  countryId: string,
): Promise<void> {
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
