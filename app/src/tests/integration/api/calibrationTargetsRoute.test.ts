// @vitest-environment node
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  US_LOCAL_AREA_CALIBRATION_RELEASE,
  US_NATIONAL_CALIBRATION_RELEASE,
} from '@/libs/flagship/calibrationTargets';
import { rawLocalAreaNyTarget } from '@/tests/fixtures/libs/flagship/calibrationMatchingMocks';
import {
  rawGbCarersAllowanceTarget,
  rawScotlandHigherRateTarget,
  rawUkItlTarget,
  rawWalesIncomeTaxTarget,
  UK_RELEASE_ID,
} from '@/tests/fixtures/libs/flagship/ukCalibrationMocks';

/** A US target as the dashboard serves it: DC's income tax collections. */
const rawDcTarget = {
  name: 'census_stc.dc_income_tax@2024',
  source: 'census_stc',
  variable: 'state income tax',
  policyengine_variables: ['state_income_tax'],
  measure: 'total',
  level: 'state',
  state: 'DC',
  geography: 'DC',
  period: 2024,
  target: 3_000_000_000,
  final_estimate: 3_300_000_000,
  relative_error: 0.1,
};

/**
 * A national target as the national build serves it: the federal EITC,
 * at the "country" level, named "United States", with no state.
 */
const rawUsEitcTarget = {
  name: 'irs_soi.ty2022.eitc_amount@2024',
  source: 'irs_soi',
  variable: 'eitc',
  policyengine_variables: ['eitc'],
  measure: 'total',
  level: 'country',
  state: null,
  geography: 'United States',
  period: 2024,
  target: 64_000_000_000,
  final_estimate: 62_000_000_000,
  relative_error: -0.03,
};

/**
 * A DC target as the local-area release serves it: an SOI amount (the
 * release has no state income tax collections targets), with no state,
 * DC's name and its GEOID.
 */
const rawLocalDcTarget = {
  name: 'irs_soi.ty2022.historic_table_2.state_broad.dc.all.partnership_scorp_income_amount@2024',
  source: 'irs_soi',
  variable: 'irs_soi.partnership_and_s_corp_income',
  policyengine_variables: ['tax_unit_partnership_s_corp_income'],
  measure: 'total',
  level: 'state',
  state: null,
  geography: 'District of Columbia',
  hierarchy: { geography: { id: '0400000US11', label: 'District of Columbia', level: 'state' } },
  period: 2024,
  target: 2_400_000_000,
  final_estimate: 2_500_000_000,
  relative_error: 0.04,
};
const SOI_VARIABLES = ['tax_unit_partnership_s_corp_income'];

/** The national build also has state targets, which a national report doesn't read. */
const usNationalPage = {
  release_id: US_NATIONAL_CALIBRATION_RELEASE,
  has_next: false,
  targets: [rawDcTarget, rawUsEitcTarget],
};
const usLocalPage = {
  release_id: US_LOCAL_AREA_CALIBRATION_RELEASE,
  has_next: false,
  targets: [rawLocalDcTarget, rawLocalAreaNyTarget],
};
const ukPage = {
  release_id: UK_RELEASE_ID,
  has_next: false,
  targets: [
    rawWalesIncomeTaxTarget,
    rawUkItlTarget,
    rawScotlandHigherRateTarget,
    rawGbCarersAllowanceTarget,
  ],
};

/** The dashboard's default US build: neither build the app names. */
const usDefaultPage = {
  release_id: 'microcosm-us-2024-national/populace-us-2024-spm-20260915',
  has_next: false,
  targets: [rawDcTarget],
};

/**
 * The dashboard: the UK set when asked with country=uk, a named US build
 * when asked for it, else the US default. Like the dashboard, it answers
 * only the targets of the level asked for, when one is.
 */
function dashboard() {
  return vi.fn(async (url: string) => {
    const asked = new URL(url).searchParams;
    if (asked.get('country') === 'uk') {
      return Response.json(ukPage);
    }
    const page =
      asked.get('release') === US_LOCAL_AREA_CALIBRATION_RELEASE
        ? usLocalPage
        : asked.get('release') === US_NATIONAL_CALIBRATION_RELEASE
          ? usNationalPage
          : usDefaultPage;
    const level = asked.get('level');
    return Response.json(
      level ? { ...page, targets: page.targets.filter((raw) => raw.level === level) } : page
    );
  });
}

const post = (body: unknown) =>
  new Request('http://localhost/api/calibration-targets', {
    method: 'POST',
    body: JSON.stringify(body),
  });

async function loadRoute() {
  return import('../../../../../calculator-app/src/app/api/calibration-targets/route');
}

beforeEach(() => {
  // Each test gets a fresh module, so a fresh per-country cache.
  vi.resetModules();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('calibration-targets route', () => {
  test('given a national US request then the national build is asked for its country-level targets only', async () => {
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const response = await POST(post({ variables: ['eitc'], geography: 'US' }));
    const data = await response.json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const asked = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(asked.get('release')).toBe(US_NATIONAL_CALIBRATION_RELEASE);
    expect(asked.get('level')).toBe('country');
    expect(asked.get('country')).toBeNull();
    expect(data.releaseId).toBe(US_NATIONAL_CALIBRATION_RELEASE);
    expect(data.geography).toBe('US');
    expect(data.geographies).toBeUndefined();
    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([rawUsEitcTarget.name]);
    // The national build's "country" target answers for the US.
    expect(data.rows[0]).toMatchObject({ geography: 'US', level: 'country' });
  });

  test('given a US state request then the ACS local-area release state reports run on is asked', async () => {
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const response = await POST(post({ variables: SOI_VARIABLES, geography: 'dc' }));
    const data = await response.json();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const asked = new URL(fetchMock.mock.calls[0][0]).searchParams;
    expect(asked.get('release')).toBe(US_LOCAL_AREA_CALIBRATION_RELEASE);
    expect(asked.get('level')).toBe('state');
    expect(asked.get('country')).toBeNull();
    expect(data.releaseId).toBe(US_LOCAL_AREA_CALIBRATION_RELEASE);
    expect(data.geography).toBe('DC');
    // DC's row arrives under its name and GEOID, and still answers for DC.
    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([rawLocalDcTarget.name]);
    expect(data.rows[0]).toMatchObject({ geography: 'DC', level: 'state' });
  });

  test('given a state set over several pages then every page asks for the state level only', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      const firstPage = new URL(url).searchParams.get('offset') === '0';
      return Response.json({
        release_id: US_LOCAL_AREA_CALIBRATION_RELEASE,
        has_next: firstPage,
        targets: [firstPage ? rawLocalDcTarget : rawLocalAreaNyTarget],
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }));

    const pages = fetchMock.mock.calls.map(([url]) => new URL(url).searchParams);
    expect(pages.map((asked) => asked.get('offset'))).toEqual(['0', '500']);
    expect(pages.map((asked) => asked.get('level'))).toEqual(['state', 'state']);
  });

  test('given a state’s overall fit then all its local-area targets answer', async () => {
    vi.stubGlobal('fetch', dashboard());
    const { GET } = await loadRoute();

    const data = await (
      await GET(new Request('http://localhost/api/calibration-targets?geography=NY&all=1'))
    ).json();

    expect(data.releaseId).toBe(US_LOCAL_AREA_CALIBRATION_RELEASE);
    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([rawLocalAreaNyTarget.name]);
  });

  test('given the local-area release overridden then that release is asked', async () => {
    vi.stubEnv('CALIBRATION_US_LOCAL_RELEASE', 'microcosm-us-2024-local/next-build');
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }));

    expect(new URL(fetchMock.mock.calls[0][0]).searchParams.get('release')).toBe(
      'microcosm-us-2024-local/next-build'
    );
  });

  test('given a UK request then the dashboard is asked for the UK and the asked areas answer', async () => {
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const response = await POST(
      post({
        country: 'uk',
        variables: ['income_tax'],
        geography: 'Wales',
        geographies: ['Wales', 'Great Britain', 'United Kingdom'],
      })
    );
    const data = await response.json();

    expect(fetchMock.mock.calls[0][0]).toMatch(/offset=0&country=uk$/);
    expect(data.releaseId).toBe(UK_RELEASE_ID);
    expect(data.geography).toBe('Wales');
    expect(data.geographies).toEqual(['Wales', 'Great Britain', 'United Kingdom']);
    // Scotland's Income Tax target is another nation's; Carer's Allowance was not asked.
    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([
      rawWalesIncomeTaxTarget.name,
      rawUkItlTarget.name,
    ]);
    expect(data.rows[0]).toMatchObject({
      geography: 'Wales',
      level: 'country',
      policyengineVariables: ['income_tax'],
      currency: 'GBP',
    });
  });

  test('given a UK GET then a comma-separated list of areas is read', async () => {
    vi.stubGlobal('fetch', dashboard());
    const { GET } = await loadRoute();

    const response = await GET(
      new Request(
        'http://localhost/api/calibration-targets?country=uk&variables=carers_allowance&geography=United%20Kingdom,Great%20Britain'
      )
    );
    const data = await response.json();

    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([
      rawGbCarersAllowanceTarget.name,
    ]);
  });

  test('given repeat requests then each country and release is fetched once and cached on its own', async () => {
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }));
    await POST(post({ variables: SOI_VARIABLES, geography: 'NY' }));
    const uk = await (
      await POST(post({ country: 'uk', variables: ['income_tax'], geography: 'Wales' }))
    ).json();
    await POST(post({ country: 'uk', variables: ['income_tax'], geography: 'Wales' }));
    const state = await (await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }))).json();
    const national = await (await POST(post({ variables: ['eitc'], geography: 'US' }))).json();
    await POST(post({ variables: ['eitc'], geography: 'US' }));

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(uk.releaseId).toBe(UK_RELEASE_ID);
    expect(state.releaseId).toBe(US_LOCAL_AREA_CALIBRATION_RELEASE);
    expect(national.releaseId).toBe(US_NATIONAL_CALIBRATION_RELEASE);
  });

  test('given a UK nation’s overall fit then all its targets answer', async () => {
    vi.stubGlobal('fetch', dashboard());
    const { POST } = await loadRoute();

    const data = await (
      await POST(post({ country: 'uk', variables: [], geography: 'Scotland', all: true }))
    ).json();

    expect(data.rows.map((row: { name: string }) => row.name)).toEqual([
      rawScotlandHigherRateTarget.name,
    ]);
  });

  test('given a US request with a list of areas then only its one geography is read', async () => {
    vi.stubGlobal('fetch', dashboard());
    const { POST } = await loadRoute();

    const data = await (
      await POST(post({ variables: SOI_VARIABLES, geography: 'DC', geographies: ['US'] }))
    ).json();

    expect(data.geography).toBe('DC');
    expect(data.rows).toHaveLength(1);
  });

  test('given an unknown country then the request is refused without a fetch', async () => {
    const fetchMock = dashboard();
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const response = await POST(post({ country: 'ca', variables: ['income_tax'] }));

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given an unavailable dashboard then the UK request errors and is not cached', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 503 }))
      .mockResolvedValue(Response.json(ukPage));
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const failed = await POST(post({ country: 'uk', variables: ['income_tax'] }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    const retried = await POST(post({ country: 'uk', variables: ['income_tax'] }));

    expect(failed.status).toBe(502);
    expect(retried.status).toBe(200);
    expect((await retried.json()).geography).toBe('United Kingdom');
  });

  test('given the local-area release unavailable then a state request errors, uncached, and the US is unaffected', async () => {
    const serve = dashboard();
    let localDown = true;
    const fetchMock = vi.fn(async (url: string) => {
      const asked = new URL(url).searchParams;
      if (localDown && asked.get('release') === US_LOCAL_AREA_CALIBRATION_RELEASE) {
        return new Response('', { status: 502 });
      }
      return serve(url);
    });
    vi.stubGlobal('fetch', fetchMock);
    const { POST } = await loadRoute();

    const national = await (await POST(post({ variables: ['eitc'], geography: 'US' }))).json();
    const failed = await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }));
    await new Promise((resolve) => setTimeout(resolve, 0));
    localDown = false;
    const retried = await POST(post({ variables: SOI_VARIABLES, geography: 'DC' }));
    const nationalAgain = await (await POST(post({ variables: ['eitc'], geography: 'US' }))).json();

    expect(national.releaseId).toBe(US_NATIONAL_CALIBRATION_RELEASE);
    expect(failed.status).toBe(502);
    expect(retried.status).toBe(200);
    expect((await retried.json()).releaseId).toBe(US_LOCAL_AREA_CALIBRATION_RELEASE);
    // The national set was fetched once, before the failure, and stays cached.
    expect(nationalAgain.rows).toEqual(national.rows);
    expect(
      fetchMock.mock.calls.filter(
        ([url]) => new URL(url).searchParams.get('release') === US_NATIONAL_CALIBRATION_RELEASE
      )
    ).toHaveLength(1);
  });
});
