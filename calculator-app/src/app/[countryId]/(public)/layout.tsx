import type { Metadata } from "next";
import { PolicyEngineShell } from "@policyengine/ui-kit/layout";
import { WEBSITE_ORIGIN } from "@/libs/flagship/publishedReportAddress";
import "./publicPage.css";

export const metadata: Metadata = {
  title: "PolicyEngine",
};

/**
 * The pages that anyone can open, which policyengine.org shows as its own:
 * the website's header and footer, and nothing of the workspace around them.
 * There is no AuthProvider, so no request from here carries a sign-in.
 */
export default async function PublicPageLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;
  return (
    <PolicyEngineShell country={countryId} baseUrl={WEBSITE_ORIGIN}>
      {children}
    </PolicyEngineShell>
  );
}
