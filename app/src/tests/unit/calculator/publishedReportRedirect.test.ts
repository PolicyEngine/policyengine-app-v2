// @vitest-environment node
import {
  getRedirectUrl,
  unstable_getResponseFromNextConfig,
} from 'next/experimental/testing/server';
import { describe, expect, test } from 'vitest';
import calculatorConfig from '../../../../../calculator-app/next.config';

const PATH = '/us/research/expanding-the-child-tax-credit?run=70000000-0000-4000-8000-000000000001';

/** The app's answer to a request that a server passed on for `forwardedHost`. */
async function answerFor(forwardedHost: string) {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://app.policyengine.org${PATH}`,
    nextConfig: calculatorConfig,
    headers: { 'x-forwarded-host': forwardedHost },
  });
  return { status: response.status, location: getRedirectUrl(response) };
}

describe("a published report's page on the app's own host", () => {
  test('given app.policyengine.org then it goes to policyengine.org for good, with its query', async () => {
    expect(await answerFor('app.policyengine.org')).toEqual({
      status: 308,
      location: `https://www.policyengine.org${PATH}`,
    });
  });

  test.each([
    'www.policyengine.org',
    'policyengine-app-v3-git-branch.vercel.app',
    'localhost:3001',
    'app-policyengine.org',
  ])('given %s then the app draws the page', async (host) => {
    expect((await answerFor(host)).location).toBeNull();
  });

  test('given a script or style file then its path is one the website passes on', () => {
    expect(calculatorConfig.assetPrefix).toBe('/_zones/policyengine-app');
  });
});
