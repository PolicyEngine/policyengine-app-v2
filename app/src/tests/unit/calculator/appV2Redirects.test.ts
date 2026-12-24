// @vitest-environment node
import {
  getRedirectUrl,
  unstable_getResponseFromNextConfig,
} from 'next/experimental/testing/server';
import { describe, expect, test } from 'vitest';
import { countryIds } from '@/libs/countries';
import calculatorConfig from '../../../../../calculator-app/next.config';

/** What the app answers to one request: a redirect's status and address. */
interface Answer {
  status: number;
  location: string;
}

const ORIGIN = 'https://app.policyengine.org';
const PERMANENT = 308;
const TEMPORARY = 307;
/** Every country the app serves. */
const COUNTRIES = countryIds;

/** An app v2 report ID: a user-report association saved in the browser. */
const BROWSER_REPORT_ID = 'sur-mkr6zuakk0g9';
/** An app v2 link to a report sometimes held an API v1 report number. */
const API_V1_REPORT_NUMBER = '615';
/** The `?share=` value app v2 added to a report link (shortened). */
const SHARE_VALUE = 'eyJ1c2VyUmVwb3J0Ijp7InJlcG9ydElkIjoiNjE1In19';
/** A bill in the tracker. */
const TRACKED_BILL = 'ny-s9077';

/**
 * The redirect that answers a request for `address`, as Next.js's own
 * routing works it out from the calculator's config, or null when no
 * redirect answers it.
 */
async function answer(address: string): Promise<Answer | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: new URL(address, ORIGIN).toString(),
    nextConfig: calculatorConfig,
  });
  const redirect = getRedirectUrl(response);
  if (!redirect) {
    return null;
  }
  const location = new URL(redirect, ORIGIN);
  return { status: response.status, location: `${location.pathname}${location.search}` };
}

/**
 * Every app v2 address, and the app v3 pages that only redirected in the
 * browser, with the answer the app gives: for each country, the address,
 * its status and where it sends the browser.
 */
function redirectTable(country: string): [string, number, string][] {
  const yourLibrary = `/${country}/reforms?filter=yours`;
  const build = `/${country}/build`;
  const oldReportLink = `/${country}/report/${BROWSER_REPORT_ID}`;
  return [
    [`/${country}/reports`, PERMANENT, yourLibrary],
    [`/${country}/policies`, PERMANENT, yourLibrary],
    [`/${country}/simulations`, PERMANENT, yourLibrary],
    [`/${country}/library`, PERMANENT, yourLibrary],
    [`/${country}/reports/create`, PERMANENT, build],
    [`/${country}/policies/create`, PERMANENT, build],
    [`/${country}/simulations/create`, PERMANENT, build],
    [`/${country}/households/create`, PERMANENT, build],
    [`/${country}/home`, PERMANENT, build],
    [`/${country}/tracker`, PERMANENT, `/${country}/reforms`],
    [
      `/${country}/tracker?bill=${TRACKED_BILL}`,
      PERMANENT,
      `/${country}/reforms?bill=${TRACKED_BILL}`,
    ],
    [`/${country}/report-output/${BROWSER_REPORT_ID}`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/overview`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/budgetary-impact`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/reproduce`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${BROWSER_REPORT_ID}/config`, PERMANENT, oldReportLink],
    [
      `/${country}/report-output/${BROWSER_REPORT_ID}?share=${SHARE_VALUE}`,
      PERMANENT,
      `${oldReportLink}?share=${SHARE_VALUE}`,
    ],
    [`/${country}/reports/create/${BROWSER_REPORT_ID}`, PERMANENT, oldReportLink],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}`, PERMANENT, build],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}/overview`, PERMANENT, build],
    [`/${country}/report-output/${API_V1_REPORT_NUMBER}/config`, PERMANENT, build],
    [
      `/${country}/report-output/${API_V1_REPORT_NUMBER}?share=${SHARE_VALUE}`,
      PERMANENT,
      `${build}?share=${SHARE_VALUE}`,
    ],
    [`/${country}/report-output/sur-`, PERMANENT, build],
    [`/${country}/reports/create/${API_V1_REPORT_NUMBER}`, PERMANENT, build],
    [`/${country}/ask`, TEMPORARY, build],
    [`/${country}`, TEMPORARY, build],
  ];
}

/** Addresses of app v3's own pages, and others the app serves, that no redirect may take. */
const NOT_REDIRECTED = [
  '/',
  '/us/build',
  '/uk/build',
  '/us/reforms',
  '/us/reforms?filter=yours',
  '/us/households',
  '/uk/households',
  '/us/households/0b9f6f0e-7c1f-4a43-9bd6-0d4d8c6f1e2a',
  `/us/report/${BROWSER_REPORT_ID}`,
  '/uk/report/0b9f6f0e-7c1f-4a43-9bd6-0d4d8c6f1e2a',
  '/us/report/bill/hr-1',
  '/us/account',
  '/us/account/data',
  '/us/admin/users',
  '/us/callback',
  '/us/invitations/accept',
  '/invitations/accept',
  `/api/policyengine/us/report/${API_V1_REPORT_NUMBER}`,
  '/api/model-validation',
  // Countries the app doesn't serve keep their "not found" page.
  '/ca/reports',
  '/ca',
  // Other addresses that only start like an app v2 one.
  '/us/reports-archive',
  '/us/report-outputs/sur-abc',
  // Vercel matches addresses case by case.
  '/US/reports',
];

describe('calculator-app redirects of app v2 addresses', () => {
  describe.each(COUNTRIES)('in %s', (country) => {
    test.each(redirectTable(country))(
      'given a request for %s then it answers %i to %s',
      async (address, status, location) => {
        // When
        const result = await answer(address);

        // Then
        expect(result).toEqual({ status, location });
      }
    );
  });

  test.each(NOT_REDIRECTED)(
    'given a request for %s then no redirect answers it',
    async (address) => {
      // When
      const result = await answer(address);

      // Then
      expect(result).toBeNull();
    }
  );

  test.each(COUNTRIES.flatMap((country) => redirectTable(country)))(
    'given the address %s redirects then the address it sends the browser to is not redirected again',
    async (address) => {
      // Given
      const first = await answer(address);

      // When
      const second = await answer(first?.location ?? '/');

      // Then
      expect(first).not.toBeNull();
      expect(second).toBeNull();
    }
  );
});
