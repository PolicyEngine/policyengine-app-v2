import { redirect } from "next/navigation";
import { getReportConfigPath } from "@/utils/reportRouting";
import { LegacyShareRedirect } from "./LegacyShareRedirect";

export default async function ModifyReportRoute({
  params,
  searchParams,
}: {
  params: Promise<{ countryId: string; userReportId: string }>;
  searchParams: Promise<{ share?: string | string[] }>;
}) {
  const { countryId, userReportId: encodedId } = await params;
  const userReportId = decodeURIComponent(encodedId);
  const { share } = await searchParams;

  if (typeof share === "string" && share.includes(" ")) {
    return (
      <LegacyShareRedirect countryId={countryId} userReportId={userReportId} />
    );
  }

  const query =
    typeof share === "string" && share
      ? `?share=${encodeURIComponent(share)}`
      : "";
  redirect(getReportConfigPath(countryId, userReportId, query));
}
