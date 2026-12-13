"use client";

import { useLayoutEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalculatorProviders } from "./providers";
import { CountryProvider } from "@/contexts/CountryContext";
import { LocationProvider } from "@/contexts/LocationContext";
import { NavigationProvider } from "@/contexts/NavigationContext";
import type { CountryId } from "@/libs/countries";

/**
 * Provides CountryContext, NavigationContext, and LocationContext to the
 * shared components in app/src. The server layout has already rejected
 * unsupported countries, so `countryId` is always a supported one.
 */
export function CountryShell({
  countryId,
  children,
}: {
  countryId: CountryId;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const ambiguousShare =
    pathname.split("/")[2] === "report-output" &&
    searchParams.get("share")?.includes(" ");
  const [browserQuery, setBrowserQuery] = useState<{
    pathname: string;
    searchParams: typeof searchParams;
    rawSearch: string;
  }>();

  useLayoutEffect(() => {
    // Next writes the new browser URL during its insertion effect.
    if (ambiguousShare) {
      setBrowserQuery({
        pathname,
        searchParams,
        rawSearch: window.location.search,
      });
    }
  }, [ambiguousShare, pathname, searchParams]);

  const navValue = useMemo(
    () => ({
      push: (path: string) => router.push(path),
      replace: (path: string) => router.replace(path),
      back: () => router.back(),
      prefetch: (path: string) => router.prefetch(path),
    }),
    [router],
  );

  const locationValue = useMemo(() => {
    const query = searchParams.toString();
    const rawSearch =
      browserQuery?.pathname === pathname &&
      browserQuery.searchParams === searchParams
        ? browserQuery.rawSearch
        : undefined;
    return {
      pathname,
      search: query ? `?${query}` : "",
      // During navigation the URL and the router can update in separate commits.
      rawSearch:
        rawSearch !== undefined &&
        new URLSearchParams(rawSearch).toString() === query
          ? rawSearch
          : undefined,
    };
  }, [browserQuery, pathname, searchParams]);

  // A legacy share can look like two different valid tokens after form decoding.
  const waitingForShareQuery =
    ambiguousShare && locationValue.rawSearch === undefined;

  return (
    <CountryProvider value={countryId}>
      <NavigationProvider value={navValue}>
        <LocationProvider value={locationValue}>
          <CalculatorProviders>
            {waitingForShareQuery ? null : children}
          </CalculatorProviders>
        </LocationProvider>
      </NavigationProvider>
    </CountryProvider>
  );
}
