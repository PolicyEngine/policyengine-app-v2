"use client";

import { useLayoutEffect } from "react";
import { useAppNavigate } from "@/contexts/NavigationContext";
import { getReportConfigPath } from "@/utils/reportRouting";
import { readShareQuery } from "@/utils/shareUtils";

export function LegacyShareRedirect({
  countryId,
  userReportId,
}: {
  countryId: string;
  userReportId: string;
}) {
  const navigation = useAppNavigate();
  useLayoutEffect(() => {
    // Next normalizes the request query on the server. The browser still has its original spelling.
    const share = readShareQuery(window.location.search);
    navigation.replace(
      getReportConfigPath(countryId, userReportId, share?.search),
    );
  }, [countryId, navigation, userReportId]);

  return null;
}
