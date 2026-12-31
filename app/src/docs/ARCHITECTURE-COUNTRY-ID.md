# Country ID architecture

## Overview

The `/:countryId` URL segment is the single source of truth for the current country. The calculator (`calculator-app/`, Next.js) reads it from the route and hands it to the shared code in `app/src/` through React context.

## URL structure

```
/:countryId/*
```

Every country-specific calculator route sits under the country segment, for example `/us/build` or `/uk/reforms`. The supported countries are `countryIds` in `src/libs/countries.ts`.

## Country layout

**Location**: `calculator-app/src/app/[countryId]/layout.tsx`

The entry point for every country route. It is a server component that checks `countryId` with `isCountryId` (`src/libs/countries.ts`) and calls `notFound()` when it is not a supported country. Any other first path segment, such as `/llms.txt` or `/US`, is therefore an HTTP 404 rendered by `calculator-app/src/app/not-found.tsx`, not a 200 calculator page.

For a supported country, on the `'v2'` routes, it then reads API v2's running .py version with `readPageRunningPolicyengineVersion` (`calculator-app/src/app/[countryId]/pageRunningPolicyengineVersion.ts`): `GET /v2/model-catalog?country_id=` without a version, through `calculatorPublicApi`, reused for 300 seconds and limited to 3 seconds (`calculator-app/src/app/api/runningPolicyengineVersion.ts`). A failed read gives no version; nothing guesses one.

It renders `CountryShell` (`calculator-app/src/app/[countryId]/CountryShell.tsx`), a client component that:

1. Provides the country through `CountryProvider` (`src/contexts/CountryContext.tsx`).
2. Provides `NavigationProvider` and `LocationProvider`, which expose Next.js navigation and the current location to shared components through `NavigationContext` and `LocationContext`.
3. Provides the version the server read, or `null`, through `PageCatalogVersionContext` (`src/contexts/PageCatalogVersionContext.tsx`; `usePageCatalogVersion()`). Every catalog read the browser makes names it; the browser never reads the running version itself.
4. Renders the calculator's provider tree, `CalculatorProviders` (`calculator-app/src/app/[countryId]/providers.tsx`).

Build, Reforms and Households (`(workspace)/build`, `reforms` and `households`) call the same function in their own server components, so they get the same answer in the same request, and put a `<link rel="preload" as="fetch">` for the search file of that version in the page's HTML (`preloadParameterSearchFile.ts`). On a client-side navigation, the top bar's prefetch of the page or a refresh (requests the browser marks with `Sec-Fetch-Mode: cors` rather than `navigate`; Next.js's own `rsc: 1` header isn't in `headers()`) they skip both: the app's scripts are already running and read the search file themselves. On a client-side navigation Next.js doesn't render the layout again, so the page keeps the version it holds, and a new read could name another version.

## useCurrentCountry

**Location**: `src/hooks/useCurrentCountry.ts`

Returns the country from `CountryContext`. It throws when it is used outside a `CountryProvider` or when the value is not a supported country.

```tsx
function MyComponent() {
  const country = useCurrentCountry(); // 'us', 'uk', ...
  const { data: regions } = useRegions(country);
}
```

Components read the country from this hook, not from Redux.

## Redux copy and metadata loading

`MetadataBootstrap` in `providers.tsx` copies the country into Redux with `setCurrentCountry(countryId)` and calls `useFetchMetadata(countryId, routes, pageCatalogVersion)`, with the page's version from `usePageCatalogVersion()`. Loading is non-blocking: pages render while metadata loads.

`routes` is `V3_API_ROUTES` (`src/libs/flagship/v3ApiRoutes.ts`), the one setting that decides which metadata every page loads: `'v1'` loads API v1's `GET /{country}/metadata`, the whole model, and `'v2'`, the value app v3 uses, loads only the small `GET /v2/model-catalog`. With `'v2'`, app v3 loads parameters on demand and every variable once in the background, after a page renders, from `GET /v2/model-catalog/variables`, skipping a model catalog of another country than the page's. `calculator-app/next.config.ts` redirects the addresses of pages that are gone (app v2's, the country alone, the old Home launcher, Library, bill tracker and the paused Ask page) before any page loads.

`useFetchMetadata` (`src/hooks/useMetadata.ts`) dispatches `fetchMetadataThunk(metadataRequest(countryId, routes, policyengineVersion))` only when there is no metadata yet, it belongs to another country, it came from other routes, or, on the `'v2'` routes, its model catalog is of another version than the page's, so moving between pages of one country does not refetch. On the `'v2'` routes the thunk reads the model catalog of the page's version; without one it reads nothing and fails with `NO_PAGE_VERSION_MESSAGE`, and the page shows "Could not load the model", whose "Try again" reloads the page so that its server reads the version again. Hooks that need metadata for the current country compare `metadata.currentCountry` with the country they were given.

## Implementation checklist

When adding a country-dependent feature:

- Read the country with `useCurrentCountry()`, not from Redux.
- Pass the country to API calls; never hardcode `'us'` or fall back with `country || 'us'`.
- Leave validation to the country layout instead of validating in components.

## Related files

- `calculator-app/src/app/[countryId]/layout.tsx`: validation (404 for unsupported countries)
- `calculator-app/src/app/[countryId]/pageRunningPolicyengineVersion.ts` and `calculator-app/src/app/api/runningPolicyengineVersion.ts`: the server's read of API v2's running version
- `src/contexts/PageCatalogVersionContext.tsx`: the version every page holds
- `calculator-app/src/app/[countryId]/CountryShell.tsx`: context providers
- `calculator-app/src/app/not-found.tsx`: the 404 page
- `calculator-app/src/app/[countryId]/providers.tsx`: provider tree and `MetadataBootstrap`
- `src/contexts/CountryContext.tsx`: `CountryProvider` and `useCountryContext`
- `src/hooks/useCurrentCountry.ts`: hook that reads the country
- `src/hooks/useMetadata.ts`: `useFetchMetadata`
- `src/libs/flagship/v3ApiRoutes.ts`: `V3_API_ROUTES`, the routes every page loads metadata from
- `src/reducers/metadataReducer.ts`: metadata state and `setCurrentCountry`
