import type { Metadata } from "next";
import HeroSection from "@/components/static/HeroSection";
import { colors, spacing } from "@/designTokens";
import RunTimesClient from "./RunTimesClient";

const DESCRIPTION =
  "How long API v1's and API v2's simulation workers take to run economy-wide reports.";

export const metadata: Metadata = {
  title: "Run times",
  description: DESCRIPTION,
};

// The same six report rows under every country.
export default function RunTimesPage() {
  return (
    <div
      style={{
        minHeight: `calc(100vh - ${spacing.layout.header})`,
        display: "flex",
        flexDirection: "column",
        backgroundColor: colors.background.tertiary,
      }}
    >
      <HeroSection title="Run times" description={DESCRIPTION} />
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          backgroundColor: colors.background.tertiary,
        }}
      >
        <RunTimesClient />
      </div>
    </div>
  );
}
