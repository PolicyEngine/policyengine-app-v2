"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui";
import { COUNTRY_PREFERENCE_KEY, isCountryId } from "@/libs/countries";
import { geolocationService } from "@/routing/geolocation/GeolocationService";

/**
 * Root page — redirects to /:countryId based on preference or geolocation, which
 * next.config.ts's redirects send on to that country's Build page.
 */
export default function RootPage() {
  const router = useRouter();

  useEffect(() => {
    async function detect() {
      const saved = getSavedCountry();
      if (saved) {
        router.replace(`/${saved}`);
        return;
      }

      try {
        const detected = await geolocationService.detectCountry();
        const country = isCountryId(detected) ? detected : "us";
        cacheCountry(country);
        router.replace(`/${country}`);
      } catch (error) {
        console.warn(
          "[RootPage] Geolocation failed, falling back to US:",
          error,
        );
        router.replace("/us");
      }
    }

    detect();
  }, [router]);

  return (
    <div className="tw:flex tw:flex-col tw:items-center tw:justify-center tw:h-screen tw:gap-4">
      <Spinner size="lg" />
      <div>Loading PolicyEngine...</div>
    </div>
  );
}

function getSavedCountry(): string | null {
  try {
    const preferred = localStorage.getItem(COUNTRY_PREFERENCE_KEY);
    if (isCountryId(preferred)) return preferred;

    const cachedData = localStorage.getItem("detectedCountry");
    if (!cachedData) return null;

    const { country, timestamp } = JSON.parse(cachedData);
    const fourHoursInMs = 4 * 60 * 60 * 1000;
    if (Date.now() - timestamp < fourHoursInMs) {
      // Validate cached country is still a supported country ID
      if (isCountryId(country)) {
        return country;
      }
      console.warn(
        "[RootPage] Cached country is not a valid country ID:",
        country,
      );
    }
    localStorage.removeItem("detectedCountry");
  } catch {
    // Fall back to detection for unreadable storage or malformed cache data.
  }
  return null;
}

function cacheCountry(country: string): void {
  try {
    localStorage.setItem(
      "detectedCountry",
      JSON.stringify({ country, timestamp: Date.now() }),
    );
  } catch {
    // A failed cache write must not override successful detection.
  }
}
