import {
  readPicturedChart,
  type PicturedChartAddress,
} from "../../../../../../api/linkedReport";
import { ownOrigin } from "../../../../../../ownOrigin";
import { photographChart } from "./photographChart";

// Next.js keeps each picture for its address until the next deployment: a
// run's results never change. An answer that throws isn't kept.
export const dynamic = "force-static";
export const maxDuration = 60;

/** How long an answer may take: `maxDuration`, less the time to close the browser and answer. */
const ANSWER_LIMIT_MILLISECONDS = 50_000;

/** No picture is drawn while the app is built. */
export function generateStaticParams(): PicturedChartAddress[] {
  return [];
}

/**
 * The picture of one chart of a report's run, 1200 by 630 pixels, for the
 * sites that the chart's link is posted on and for the panel that posts it.
 * Anyone can read it, as anyone who holds a report's link can open it.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<PicturedChartAddress> },
): Promise<Response> {
  const deadline = Date.now() + ANSWER_LIMIT_MILLISECONDS;
  const address = await params;
  const origin = ownOrigin();
  if (!origin || !(await readPicturedChart(address))) {
    return new Response("There is no such picture", { status: 404 });
  }
  const { countryId, reportId, runId, chart } = address;
  const picture = await photographChart(
    `${origin}/${countryId}/chart-picture-page/${reportId}/${runId}/${chart}`,
    deadline,
  );
  return new Response(picture, { headers: { "Content-Type": "image/png" } });
}
