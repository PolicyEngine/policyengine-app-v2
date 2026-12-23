import type { Metadata } from "next";
import ContentSection from "@/components/static/ContentSection";
import HeroSection from "@/components/static/HeroSection";
import { Button } from "@/components/ui";
import { isCalculatorCountry } from "@/lib/countries";
import { getMainAppHref } from "@/lib/toolsMenu";

const TITLE = "This older link no longer works";

export const metadata: Metadata = {
  title: TITLE,
  description:
    "Links to an earlier version of PolicyEngine no longer work, and its reports are no longer available.",
  robots: { index: false },
};

/** Where the legacy app's policy and household links land (lib/legacyRedirect.ts). */
export default async function RetiredReportPage({
  params,
}: {
  params: Promise<{ countryId: string }>;
}) {
  const { countryId } = await params;

  return (
    <>
      <HeroSection
        title={TITLE}
        description="It pointed to an earlier version of PolicyEngine, whose reports are no longer available."
      />
      {isCalculatorCountry(countryId) && (
        <ContentSection>
          <p className="tw:mb-lg">
            You can use the current calculator to build a tax or benefit reform
            and see its impact.
          </p>
          <Button size="lg" asChild>
            <a href={getMainAppHref(countryId)}>
              Open the {countryId.toUpperCase()} calculator
            </a>
          </Button>
        </ContentSection>
      )}
    </>
  );
}
