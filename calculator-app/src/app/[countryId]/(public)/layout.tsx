import type { Metadata } from "next";
import { PolicyEngineShell } from "@policyengine/ui-kit/layout";
import { WEBSITE_ORIGIN } from "@/libs/flagship/publishedReportAddress";
import "./publicPage.css";

export const metadata: Metadata = {
  title: "PolicyEngine",
};

/**
 * Inter, the type of a research post's text, and JetBrains Mono, of its code:
 * the stylesheet that the website's own layout loads for every page. App v3
 * loads neither, so without it a reader who hasn't installed Inter would see
 * a published report in another typeface.
 */
const ARTICLE_FONTS_STYLESHEET =
  "https://fonts.googleapis.com/css2?family=Inter:wght@100;300;400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap";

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
    <>
      {/* React places a stylesheet with a precedence in the page's head. */}
      <link
        rel="stylesheet"
        href={ARTICLE_FONTS_STYLESHEET}
        precedence="default"
      />
      <PolicyEngineShell country={countryId} baseUrl={WEBSITE_ORIGIN}>
        {children}
      </PolicyEngineShell>
    </>
  );
}
