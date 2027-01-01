"use client";

import { useMemo } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalculatorProviders } from "./providers";
import { CountryProvider } from "@/contexts/CountryContext";
import { LocationProvider } from "@/contexts/LocationContext";
import { NavigationProvider } from "@/contexts/NavigationContext";
import { PageCatalogVersionContext } from "@/contexts/PageCatalogVersionContext";
import type { CountryId } from "@/libs/countries";

/**
 * Provides CountryContext, NavigationContext, LocationContext and the
 * page's catalog version (PageCatalogVersionContext) to the shared
 * components in app/src. The server layout has already rejected unsupported
 * countries, so `countryId` is always a supported one.
 */
export function CountryShell({
  countryId,
  runningPolicyengineVersion,
  children,
}: {
  countryId: CountryId;
  /** API v2's running .py version as the server read it; null without one. */
  runningPolicyengineVersion: string | null;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const navValue = useMemo(
    () => ({
      push: (path: string) => router.push(path),
      replace: (path: string) => router.replace(path),
      back: () => router.back(),
      prefetch: (path: string) => router.prefetch(path),
    }),
    [router],
  );

  const locationValue = useMemo(
    () => ({
      pathname,
      search: searchParams.toString() ? `?${searchParams.toString()}` : "",
    }),
    [pathname, searchParams],
  );

  return (
    <CountryProvider value={countryId}>
      <NavigationProvider value={navValue}>
        <LocationProvider value={locationValue}>
          <PageCatalogVersionContext.Provider
            value={runningPolicyengineVersion}
          >
            <CalculatorProviders>{children}</CalculatorProviders>
          </PageCatalogVersionContext.Provider>
        </LocationProvider>
      </NavigationProvider>
    </CountryProvider>
  );
}
