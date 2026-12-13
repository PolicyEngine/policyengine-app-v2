import { getDynamicParam } from 'next/dist/shared/lib/router/utils/get-dynamic-param';
import { getRouteMatcher } from 'next/dist/shared/lib/router/utils/route-matcher';
import { getRouteRegex } from 'next/dist/shared/lib/router/utils/route-regex';
import { deepStrictEqual } from 'node:assert/strict';
import fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { ReportIngredientsInput } from '@/hooks/utils/useFetchReportIngredients';
import { countryIds, isCountryId } from '@/libs/countries';
import { canonicalRegionCode } from '@/models/region';
import { NORTHERN_IRELAND_REGION_CODE } from '@/tests/fixtures/models/regionMocks';
import {
  createInvalidShareDataBadCountryId,
  createInvalidShareDataBadGeographyScope,
  createInvalidShareDataMissingUserReport,
  createInvalidShareDataNonArraySimulations,
  createInvalidShareDataNullSimulationId,
  createShareDataWithoutId,
  createUserReportWithoutId,
  createUserReportWithoutReportId,
  LEGACY_NORTHERN_IRELAND_SHARE_DATA,
  MOCK_USER_GEOGRAPHIES,
  MOCK_USER_HOUSEHOLDS,
  MOCK_USER_POLICIES,
  MOCK_USER_REPORT,
  MOCK_USER_SIMULATIONS,
  TEST_BASE_REPORT_IDS,
  TEST_USER_REPORT_IDS,
  UNICODE_SHARE_DATA,
  VALID_HOUSEHOLD_SHARE_DATA,
  VALID_SHARE_DATA,
} from '@/tests/fixtures/utils/shareUtilsMocks';
import { decodeReportRouteId } from '@/utils/reportRouting';
import {
  buildSharePath,
  createShareData,
  decodeShareData,
  encodeShareData,
  extractShareDataFromUrl,
  getShareDataUserReportId,
  isValidShareData,
  readShareQuery,
} from '@/utils/shareUtils';

const fuzz = { seed: 4847, numRuns: 1000 };
const codeUnit = fc.integer({ min: 0, max: 0xffff }).map((value) => String.fromCharCode(value));
const unicode = fc.oneof(
  fc.string({ unit: codeUnit }),
  fc.string({ unit: 'binary' }),
  fc.constantFrom('\0', '\u0080', '\u00ff', '\u2028', '\ud800', '\udfff', '🏠')
);
const geographyCode = fc.oneof(
  unicode,
  fc.constantFrom('country/ni', ' COUNTRY/NI ', '__proto__', 'constructor')
);
const pathId = fc.oneof(
  unicode,
  fc.constantFrom('', '.', '..', '/', '\\', '?', '#', '%2e', 'shared', '~report-id~"."')
);
const reportOutputRoute = '/[countryId]/report-output/[reportId]/[[...rest]]';
const matchReportPath = getRouteMatcher(getRouteRegex(reportOutputRoute));
const latin1 = fc.string({
  unit: fc.integer({ min: 0, max: 0xff }).map((value) => String.fromCharCode(value)),
});
const country = fc.constantFrom(...countryIds);
const emptyShareData: ReportIngredientsInput = {
  userReport: { reportId: '1', countryId: 'us' },
  userSimulations: [],
  userPolicies: [],
  userHouseholds: [],
  userGeographies: [],
};

function shareData(text: fc.Arbitrary<string>, geographyId = text) {
  const fields = { id: text, countryId: country, label: text, isCreated: fc.boolean() };
  return fc.record(
    {
      userReport: fc.record(
        { ...fields, reportId: text },
        {
          requiredKeys: ['reportId', 'countryId'],
          noNullPrototype: true,
        }
      ),
      userSimulations: fc.array(
        fc.record(
          { ...fields, simulationId: text },
          {
            requiredKeys: ['simulationId', 'countryId'],
            noNullPrototype: true,
          }
        ),
        { maxLength: 3 }
      ),
      userPolicies: fc.array(
        fc.record(
          { ...fields, policyId: text },
          {
            requiredKeys: ['policyId', 'countryId'],
            noNullPrototype: true,
          }
        ),
        { maxLength: 3 }
      ),
      userHouseholds: fc.array(
        fc.record(
          { ...fields, householdId: text, type: fc.constant('household' as const) },
          {
            requiredKeys: ['householdId', 'countryId', 'type'],
            noNullPrototype: true,
          }
        ),
        { maxLength: 3 }
      ),
      userGeographies: fc.array(
        fc.record(
          {
            id: text,
            countryId: country,
            label: text,
            geographyId,
            scope: fc.constantFrom('national' as const, 'subnational' as const),
          },
          { requiredKeys: ['geographyId', 'countryId', 'scope'], noNullPrototype: true }
        ),
        { maxLength: 3 }
      ),
    },
    { noNullPrototype: true }
  );
}

function canonicalShareData(data: ReportIngredientsInput): ReportIngredientsInput {
  return {
    ...data,
    userGeographies: data.userGeographies.map((geography) => ({
      ...geography,
      geographyId: canonicalRegionCode(geography.geographyId),
    })),
  };
}

function jsonToken(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

describe('share link properties', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  test('round-trips Unicode share data and is idempotent after canonicalizing geography IDs', () => {
    fc.assert(
      fc.property(shareData(unicode, geographyCode), (data) => {
        const decoded = decodeShareData(encodeShareData(data));
        expect(decoded).toStrictEqual(canonicalShareData(data));
        expect(decodeShareData(encodeShareData(decoded))).toStrictEqual(decoded);
      }),
      fuzz
    );
  });

  test('encodes inputs accepted by JSON.stringify using only the base64url alphabet', () => {
    const input = fc.oneof(
      fc.anything({ key: unicode }),
      fc.constantFrom(undefined, Symbol('share'), () => undefined, { toJSON: () => undefined })
    );
    fc.assert(
      fc.property(input, (value) => {
        expect(encodeShareData(value)).not.toMatch(/[^A-Za-z0-9_-]/);
      }),
      fuzz
    );
  });

  test.each([
    ['arbitrary strings', unicode],
    ['base64url JSON', fc.jsonValue({ stringUnit: codeUnit }).map(jsonToken)],
  ] as const)('decodes %s to null or valid share data', (_name, token) => {
    fc.assert(
      fc.property(token, (encoded) => {
        const decoded = decodeShareData(encoded);
        expect(decoded === null || isValidShareData(decoded)).toBe(true);
      }),
      fuzz
    );
  });

  test('keeps prototype keys as ordinary data and returns a valid geography ID', () => {
    const prototypeKeys = Reflect.ownKeys(Object.prototype);
    fc.assert(
      fc.property(fc.constantFrom('__proto__', 'constructor'), fc.jsonValue(), (key, value) => {
        const data = {
          ...emptyShareData,
          [key]: { shareTest: value },
          userGeographies: [
            {
              geographyId: key,
              countryId: 'us',
              scope: 'subnational',
              [key]: { shareTest: value },
            },
          ],
        };
        const decoded = decodeShareData(jsonToken(data));
        expect(Reflect.ownKeys(Object.prototype)).toEqual(prototypeKeys);
        expect(Object.getPrototypeOf(Object.prototype)).toBeNull();
        expect(decoded).not.toBeNull();
        expect(Object.getPrototypeOf(decoded)).toBe(Object.prototype);
        expect(Object.getPrototypeOf(decoded?.userGeographies[0])).toBe(Object.prototype);
        expect(isValidShareData(decoded)).toBe(true);
        // Vitest's strict matcher compares the constructor property by identity.
        deepStrictEqual(decoded, JSON.parse(JSON.stringify(data)));
      }),
      fuzz
    );
  });

  test.each([
    ['userSimulations', { simulationId: '1' }],
    ['userPolicies', { policyId: '1' }],
    ['userHouseholds', { householdId: '1', type: 'household' }],
    ['userGeographies', { geographyId: 'us', scope: 'national' }],
  ] as const)('requires a supported country in %s', (field, record) => {
    fc.assert(
      fc.property(
        fc.integer(),
        unicode.filter((value) => !isCountryId(value)),
        (numeric, unsupported) => {
          const inputs = [numeric, unsupported].map((countryId) => ({
            ...emptyShareData,
            [field]: [{ ...record, countryId }],
          }));
          expect(inputs.map(isValidShareData)).toEqual([false, false]);
          expect(inputs.map((data) => decodeShareData(jsonToken(data)))).toEqual([null, null]);
        }
      ),
      fuzz
    );
  });

  test('rejects report association IDs other than strings and legacy numbers or null', () => {
    const id = fc.oneof(
      fc.boolean(),
      fc.array(fc.jsonValue()),
      fc.dictionary(unicode, fc.jsonValue())
    );
    fc.assert(
      fc.property(id, (value) => {
        const data = { ...emptyShareData, userReport: { ...emptyShareData.userReport, id: value } };
        expect(isValidShareData(data)).toBe(false);
        expect(decodeShareData(jsonToken(data))).toBeNull();
      }),
      fuzz
    );
  });

  test('decodes legacy numeric report IDs as strings and treats a null association ID as missing', () => {
    fc.assert(
      fc.property(fc.integer(), (id) => {
        const data = { ...emptyShareData, userReport: { countryId: 'us', id, reportId: id } };
        const decoded = decodeShareData(jsonToken(data));
        expect(decoded?.userReport).toEqual({
          countryId: 'us',
          id: String(id),
          reportId: String(id),
        });
        const withoutId = decodeShareData(
          jsonToken({ ...data, userReport: { ...data.userReport, id: null } })
        );
        expect(withoutId?.userReport).toEqual({ countryId: 'us', reportId: String(id) });
        expect(getShareDataUserReportId(withoutId!)).toBe(String(id));
      }),
      fuzz
    );
  });

  test('canonicalizes legacy numeric geography IDs as strings', () => {
    fc.assert(
      fc.property(fc.integer(), (id) => {
        const data = {
          ...emptyShareData,
          userGeographies: [{ geographyId: id, scope: 'subnational', countryId: 'us' }],
        };
        expect(decodeShareData(jsonToken(data))?.userGeographies[0].geographyId).toBe(
          canonicalRegionCode(String(id))
        );
      }),
      fuzz
    );
  });

  test.each([
    'userReport',
    'userSimulations',
    'userPolicies',
    'userHouseholds',
    'userGeographies',
  ] as const)('rejects an object-valued label in %s', (field) => {
    const data = {
      ...VALID_HOUSEHOLD_SHARE_DATA,
      userGeographies: VALID_SHARE_DATA.userGeographies,
    };
    const invalid = {
      ...data,
      [field]:
        field === 'userReport'
          ? { ...data.userReport, label: {} }
          : data[field].map((record) => ({ ...record, label: {} })),
    };

    expect(isValidShareData(invalid)).toBe(false);
    expect(decodeShareData(jsonToken(invalid))).toBeNull();
  });

  test('reads a legacy report with null for its absent label', () => {
    const data = {
      ...emptyShareData,
      userReport: { ...emptyShareData.userReport, label: null },
    };

    expect(decodeShareData(jsonToken(data))).toStrictEqual(data);
  });

  test('resolves the report ID from one path segment and round-trips the share query', () => {
    fc.assert(
      fc.property(shareData(pathId), (data) => {
        const origin = 'https://example.com';
        const url = new URL(buildSharePath(data), origin);
        expect(url.origin).toBe(origin);
        expect(url.pathname).toMatch(
          new RegExp(`^/${data.userReport.countryId}/report-output/[^/]+$`)
        );
        const params = matchReportPath(url.pathname);
        const reportId =
          params && getDynamicParam(params, 'reportId', 'd', reportOutputRoute, null).value;
        const encoding = url.searchParams.get('reportIdEncoding') ?? undefined;
        expect(typeof reportId === 'string' && decodeReportRouteId(reportId, encoding)).toBe(
          data.userReport.id ?? data.userReport.reportId
        );
        expect(extractShareDataFromUrl(url.searchParams)).toStrictEqual(canonicalShareData(data));
      }),
      fuzz
    );
  });

  test('decodes plain padded Latin-1 base64', () => {
    fc.assert(
      fc.property(shareData(latin1), (data) => {
        expect(decodeShareData(btoa(JSON.stringify(data)))).toStrictEqual(canonicalShareData(data));
      }),
      fuzz
    );
  });

  test('reads plain Latin-1 base64 from a query even when it contains a plus', () => {
    fc.assert(
      fc.property(shareData(latin1), (data) => {
        const url = new URL(
          `https://example.com/us/report-output/1?share=${btoa(JSON.stringify(data))}`
        );
        expect(extractShareDataFromUrl(url.searchParams)).toStrictEqual(canonicalShareData(data));
      }),
      fuzz
    );
  });

  test('reads an unescaped plus in a legacy link for a one-character Latin-1 ID', () => {
    const data = { ...emptyShareData, userReport: { ...emptyShareData.userReport, reportId: 'ø' } };
    const token = btoa(JSON.stringify(data));
    expect(token).toContain('+');
    expect(extractShareDataFromUrl(new URLSearchParams(`share=${token}`))).toStrictEqual(data);
  });

  test.each([' ', '    '])('reads plain legacy base64 prefixed with %j', (whitespace) => {
    const token = btoa(JSON.stringify(emptyShareData));
    const params = new URLSearchParams({ share: `${whitespace}${token}` });

    expect(extractShareDataFromUrl(params)).toStrictEqual(emptyShareData);
  });

  test('preserves encoded spaces inside a legacy share label and on subsequent navigation', () => {
    const data = {
      ...emptyShareData,
      userReport: { ...emptyShareData.userReport, label: 'abcdefghijklmnop' },
    };
    const token = btoa(JSON.stringify(data));
    const offset = token.indexOf(btoa('bcd'));
    expect(offset).toBeGreaterThan(0);
    const query = `?share=${token.slice(0, offset)}%20%20%20%20${token.slice(offset)}`;
    const share = readShareQuery(query);

    expect(share?.data).toStrictEqual(data);
    expect(share?.search).toMatch(/^\?share=[A-Za-z0-9_-]+$/);
    expect(extractShareDataFromUrl(share!.search)).toStrictEqual(data);
  });

  test('preserves explicit spaces alongside an unescaped plus in a legacy token', () => {
    const data = { ...emptyShareData, userReport: { ...emptyShareData.userReport, reportId: 'ø' } };
    const token = btoa(JSON.stringify(data));
    expect(token).toContain('+');

    expect(extractShareDataFromUrl(`?share=%20%20%20%20${token}`)).toStrictEqual(data);
  });
});

describe('shareUtils', () => {
  describe('encodeShareData / decodeShareData', () => {
    test('preserves Unicode labels without breaking existing decoders', () => {
      const encoded = encodeShareData(UNICODE_SHARE_DATA);
      expect(decodeShareData(encoded)).toEqual(UNICODE_SHARE_DATA);
      expect(JSON.parse(atob(encoded.replace(/-/g, '+').replace(/_/g, '/')))).toEqual(
        UNICODE_SHARE_DATA
      );
    });

    test('given valid share data then encodes and decodes back to original', () => {
      // When
      const encoded = encodeShareData(VALID_SHARE_DATA);
      const decoded = decodeShareData(encoded);

      // Then
      expect(decoded).toEqual(VALID_SHARE_DATA);
    });

    test('given share data with householdId then round-trips correctly', () => {
      // When
      const encoded = encodeShareData(VALID_HOUSEHOLD_SHARE_DATA);
      const decoded = decodeShareData(encoded);

      // Then
      expect(decoded).toEqual(VALID_HOUSEHOLD_SHARE_DATA);
    });

    test('given encoded string then produces URL-safe characters', () => {
      // When
      const encoded = encodeShareData(VALID_SHARE_DATA);

      // Then - should not contain +, /, or = (standard base64 chars that need URL encoding)
      expect(encoded).not.toMatch(/[+/=]/);
      // Should only contain URL-safe base64 characters
      expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
    });

    test('given encoded string then can be used in URL without breaking', () => {
      // When
      const encoded = encodeShareData(VALID_SHARE_DATA);

      // Then - verify round-trip through URL: encode -> put in URL -> extract -> decode
      const url = new URL(`https://example.com/report?share=${encoded}`);
      const extractedParam = url.searchParams.get('share');
      const decoded = decodeShareData(extractedParam!);

      expect(decoded).toEqual(VALID_SHARE_DATA);
    });

    test('given invalid base64 string then returns null', () => {
      // When
      const result = decodeShareData('not-valid-base64!!!');

      // Then
      expect(result).toBeNull();
    });

    test('given valid base64 but invalid JSON structure then returns null', () => {
      // Given - encode a non-ShareData object
      const invalidShareData = btoa(JSON.stringify({ foo: 'bar' }));

      // When
      const result = decodeShareData(invalidShareData);

      // Then
      expect(result).toBeNull();
    });
  });

  describe('isValidShareData', () => {
    test('given valid share data then returns true', () => {
      // When
      const result = isValidShareData(VALID_SHARE_DATA);

      // Then
      expect(result).toBe(true);
    });

    test('given null then returns false', () => {
      // When
      const result = isValidShareData(null);

      // Then
      expect(result).toBe(false);
    });

    test('given object missing userReport then returns false', () => {
      // Given
      const invalid = createInvalidShareDataMissingUserReport();

      // When
      const result = isValidShareData(invalid);

      // Then
      expect(result).toBe(false);
    });

    test('given object with non-array userSimulations then returns false', () => {
      // Given
      const invalid = createInvalidShareDataNonArraySimulations();

      // When
      const result = isValidShareData(invalid);

      // Then
      expect(result).toBe(false);
    });

    test('given object with invalid userSimulation objects then returns false', () => {
      // Given - simulationId should be string or number, not null
      const invalid = createInvalidShareDataNullSimulationId();

      // When
      const result = isValidShareData(invalid);

      // Then
      expect(result).toBe(false);
    });

    test('given object with invalid countryId then returns false', () => {
      // Given
      const invalid = createInvalidShareDataBadCountryId();

      // When
      const result = isValidShareData(invalid);

      // Then
      expect(result).toBe(false);
    });

    test('given object with invalid geography scope then returns false', () => {
      // Given
      const invalid = createInvalidShareDataBadGeographyScope();

      // When
      const result = isValidShareData(invalid);

      // Then
      expect(result).toBe(false);
    });
  });

  describe('buildSharePath', () => {
    test('given share data then builds correct path with userReportId', () => {
      // When
      const path = buildSharePath(VALID_SHARE_DATA);

      // Then - should use userReport.id in path
      expect(path).toMatch(
        new RegExp(`^/us/report-output/${TEST_USER_REPORT_IDS.SOCIETY_WIDE}\\?share=`)
      );
    });

    test('given share data with different country then uses that country in path', () => {
      // When
      const path = buildSharePath(VALID_HOUSEHOLD_SHARE_DATA);

      // Then
      expect(path).toMatch(
        new RegExp(`^/uk/report-output/${TEST_USER_REPORT_IDS.HOUSEHOLD}\\?share=`)
      );
    });

    test('given share data then path contains decodable data', () => {
      // When
      const path = buildSharePath(VALID_SHARE_DATA);
      const shareParam = path.split('share=')[1];
      const decoded = decodeShareData(shareParam);

      // Then
      expect(decoded).toEqual(VALID_SHARE_DATA);
    });
  });

  describe('extractShareDataFromUrl', () => {
    test('given URL with valid share param then extracts share data', () => {
      // Given
      const encoded = encodeShareData(VALID_SHARE_DATA);
      const searchParams = new URLSearchParams(`share=${encoded}`);

      // When
      const result = extractShareDataFromUrl(searchParams);

      // Then
      expect(result).toEqual(VALID_SHARE_DATA);
    });

    test('given URL without share param then returns null', () => {
      // Given
      const searchParams = new URLSearchParams('other=value');

      // When
      const result = extractShareDataFromUrl(searchParams);

      // Then
      expect(result).toBeNull();
    });

    test('given URL with invalid share param then returns null', () => {
      // Given
      const searchParams = new URLSearchParams('share=invalid-data');

      // When
      const result = extractShareDataFromUrl(searchParams);

      // Then
      expect(result).toBeNull();
    });
  });

  describe('createShareData', () => {
    test('given user associations then creates share data with userId stripped', () => {
      // When
      const result = createShareData(
        MOCK_USER_REPORT,
        MOCK_USER_SIMULATIONS,
        MOCK_USER_POLICIES,
        MOCK_USER_HOUSEHOLDS,
        MOCK_USER_GEOGRAPHIES
      );

      // Then - result should have all fields except userId/timestamps
      expect(result).toMatchObject({
        userReport: {
          id: TEST_USER_REPORT_IDS.TEST,
          reportId: TEST_BASE_REPORT_IDS.TEST,
          countryId: 'us',
          label: 'My Report',
        },
        userSimulations: [{ simulationId: 'sim-1', countryId: 'us', label: 'Sim Label' }],
        userPolicies: [{ policyId: 'policy-1', countryId: 'us', label: 'Policy Label' }],
        userHouseholds: [],
        userGeographies: [
          {
            geographyId: 'geo-1',
            countryId: 'us',
            scope: 'national',
            label: 'Geography Label',
          },
        ],
      });
      // Verify userId was stripped
      expect(result?.userReport).not.toHaveProperty('userId');
      expect(result?.userSimulations[0]).not.toHaveProperty('userId');
      expect(result?.userGeographies[0]).not.toHaveProperty('userId');
    });

    test('given user report without id then returns null', () => {
      // Given
      const userReport = createUserReportWithoutId();

      // When
      const result = createShareData(userReport, [], [], [], []);

      // Then
      expect(result).toBeNull();
    });

    test('given user report without reportId then returns null', () => {
      // Given
      const userReport = createUserReportWithoutReportId();

      // When
      const result = createShareData(userReport, [], [], [], []);

      // Then
      expect(result).toBeNull();
    });
  });

  describe('getShareDataUserReportId', () => {
    test('given share data with id then returns id', () => {
      // When
      const result = getShareDataUserReportId(VALID_SHARE_DATA);

      // Then
      expect(result).toBe(TEST_USER_REPORT_IDS.SOCIETY_WIDE);
    });

    test('given share data without id then falls back to reportId', () => {
      // Given - simulate legacy data without id field
      const shareData = createShareDataWithoutId();

      // When
      const result = getShareDataUserReportId(shareData);

      // Then
      expect(result).toBe(TEST_BASE_REPORT_IDS.SOCIETY_WIDE);
    });
  });
});

describe('shareUtils Northern Ireland region', () => {
  test('given a link shared for country/ni then decoding it reads country/northern_ireland', () => {
    // Given
    const encoded = encodeShareData(LEGACY_NORTHERN_IRELAND_SHARE_DATA);

    // When
    const decoded = decodeShareData(encoded);

    // Then
    expect(decoded?.userGeographies).toEqual([
      {
        ...LEGACY_NORTHERN_IRELAND_SHARE_DATA.userGeographies[0],
        geographyId: NORTHERN_IRELAND_REGION_CODE,
      },
    ]);
  });

  test('given a URL shared for country/ni then the share data reads country/northern_ireland', () => {
    // Given
    const searchParams = new URLSearchParams({
      share: encodeShareData(LEGACY_NORTHERN_IRELAND_SHARE_DATA),
    });

    // When
    const shareData = extractShareDataFromUrl(searchParams);

    // Then
    expect(shareData?.userGeographies[0].geographyId).toBe(NORTHERN_IRELAND_REGION_CODE);
  });
});
