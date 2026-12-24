import { NextResponse } from "next/server";
import {
  RUN_TIMES_SUMMARY_URL_ENV,
  loadCountryPackageVersions,
  loadRunTimesSummary,
} from "@/lib/runTimes";

export const runtime = "nodejs";
// Read the summary's address at request time, never at build time.
export const dynamic = "force-dynamic";

// The summary changes once a week, after Monday's copy; Cloud Storage lets
// shared caches keep a public file for an hour.
const REVALIDATE_SECONDS = 3600;

export async function GET() {
  // The Vercel project's environment variables provide the address.
  const summaryUrl = process.env[RUN_TIMES_SUMMARY_URL_ENV]?.trim();
  if (!summaryUrl) {
    return NextResponse.json(
      { error: "The run-time summary's address is not set" },
      { status: 503 },
    );
  }

  try {
    const summary = await loadRunTimesSummary(
      summaryUrl,
      fetch,
      REVALIDATE_SECONDS,
    );
    // PyPI's failures leave versions blank; they never fail this answer.
    const packageVersions = await loadCountryPackageVersions(summary, fetch);
    return NextResponse.json(
      { ...summary, package_versions: packageVersions },
      {
        headers: {
          "Cache-Control": `s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=60`,
        },
      },
    );
  } catch (error) {
    console.error("Run times error:", error);
    return NextResponse.json(
      { error: "Failed to read the run-time summary" },
      { status: 502 },
    );
  }
}
