import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  readPicturedChart,
  type PicturedChartAddress,
} from "../../../../../../api/linkedReport";
import { ARTICLE_FONTS_STYLESHEET } from "../../../../../../articleFonts";
import { ChartPictureLoader } from "./ChartPictureLoader";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** One chart of a report's run alone, which `photographChart` takes the picture of. */
export default async function ChartPicturePage({
  params,
}: {
  params: Promise<PicturedChartAddress>;
}) {
  const address = await params;
  const pictured = await readPicturedChart(address);
  if (!pictured) {
    notFound();
  }
  return (
    <>
      {/* React places a stylesheet with a precedence in the page's head. */}
      <link
        rel="stylesheet"
        href={ARTICLE_FONTS_STYLESHEET}
        precedence="default"
      />
      <ChartPictureLoader {...pictured} runId={address.runId} />
    </>
  );
}
