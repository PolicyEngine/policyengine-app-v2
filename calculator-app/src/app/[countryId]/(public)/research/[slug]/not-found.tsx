"use client";

import { useParams } from "next/navigation";
import { colors } from "@/designTokens";
import { WEBSITE_ORIGIN } from "@/libs/flagship/publishedReportAddress";
import { PublicMessage } from "./PublicMessage";

/** Shown for an address under /research/ that no published report has. */
export default function PublishedReportNotFound() {
  const { countryId } = useParams<{ countryId: string }>();
  return (
    <PublicMessage
      title="This report isn’t published"
      description="Its author may have taken it down, or the address may be wrong."
    >
      <a
        href={`${WEBSITE_ORIGIN}/${countryId}/research`}
        style={{ color: colors.primary[600] }}
      >
        Go to our research
      </a>
    </PublicMessage>
  );
}
