import type { Metadata } from "next";
import ContentSection from "@/components/static/ContentSection";
import HeroSection from "@/components/static/HeroSection";
import { Button } from "@/components/ui";
import { isCalculatorCountry } from "@/lib/countries";
import { getMainAppHref } from "@/lib/toolsMenu";

const TITLE = "This older report is no longer available";

export const metadata: Metadata = {
  title: TITLE,
};

/** Where links to the legacy app's reports land (lib/legacyRedirect.ts). */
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
        description="It was made with an earlier version of PolicyEngine."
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
