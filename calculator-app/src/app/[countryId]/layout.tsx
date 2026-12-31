import { notFound } from "next/navigation";
import { isCountryId } from "@/libs/countries";
import { CountryShell } from "./CountryShell";
import { readPageRunningPolicyengineVersion } from "./pageRunningPolicyengineVersion";

/**
 * Layout for extracted Next.js pages under /:countryId/*.
 *
 * Runs on the server so that a first path segment which is not a supported
 * country (a stray file name such as /llms.txt, or a country the calculator
 * does not serve) is an HTTP 404 rendered by app/not-found.tsx, rather than
 * a 200 calculator shell that redirects in the browser.
 *
 * It also reads API v2's running .py version and gives it to every page, so
 * the browser names it in its first catalog reads without asking for it.
 * Without one (the server could not read it), app v3 shows that the model
 * could not be loaded.
 */
export default async function CountryLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;

  if (!isCountryId(countryId)) {
    notFound();
  }

  const runningPolicyengineVersion =
    await readPageRunningPolicyengineVersion(countryId);

  return (
    <CountryShell
      countryId={countryId}
      runningPolicyengineVersion={runningPolicyengineVersion}
    >
      {children}
    </CountryShell>
  );
}
