import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  claimsFromBillValidation,
  fetchModelValidation,
  scorecardEntryUrl,
  scorecardMatchesForPaths,
  summarizeScorecardPrograms,
} from '@/libs/flagship/modelValidation';
import {
  mockEitcScorecardRows,
  mockScorecardRows,
} from '@/tests/fixtures/libs/flagship/modelValidationMocks';
import {
  CA_EITC_PATH,
  CTC_BASE_AMOUNT_PATH,
  EITC_MAX_PATH,
  SALT_CAP_PATH,
} from '@/tests/fixtures/libs/flagship/parameterDependenciesMocks';

vi.mock('@/libs/flagship/parameterDependencies', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/libs/flagship/parameterDependencies')>();
  const { mockParameterDependencyMap } =
    await import('@/tests/fixtures/libs/flagship/parameterDependenciesMocks');
  return {
    ...original,
    loadParameterDependencies: vi.fn(async () => mockParameterDependencyMap),
  };
});

const okResponse = (body: unknown) => ({ ok: true, json: async () => body }) as unknown as Response;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('summarizeScorecardPrograms', () => {
  test('given reached variables then programs group nearest first with their ring', () => {
    const { programs, rows } = summarizeScorecardPrograms(
      [
        { variable: 'eitc_maximum', depth: 0, via: EITC_MAX_PATH },
        { variable: 'eitc', depth: 1, via: 'eitc_maximum' },
        { variable: 'refundable_ctc', depth: 3, via: 'ctc_limiting_tax_liability' },
      ],
      mockScorecardRows
    );

    expect(programs).toEqual([
      { program: 'eitc', variable: 'eitc', depth: 1, ring: 'primary' },
      { program: 'ctc_refund', variable: 'refundable_ctc', depth: 3, ring: 'mechanism' },
    ]);
    expect(rows.map((row) => `${row.program}:${row.metric}`)).toEqual([
      'eitc:eligible_count',
      'ctc_refund:eligible_count',
      'ctc_refund:eligibility_rate',
    ]);
  });

  test('given a program computed from several reached variables then the nearest sets its depth', () => {
    const { programs } = summarizeScorecardPrograms(
      [
        { variable: 'is_snap_eligible', depth: 4, via: 'snap_gross_income' },
        { variable: 'snap', depth: 6, via: 'snap_normal_allotment' },
      ],
      mockScorecardRows
    );

    expect(programs).toEqual([
      { program: 'snap', variable: 'is_snap_eligible', depth: 4, ring: 'mechanism' },
    ]);
  });

  test('given rows computed from variables the reform does not reach then they drop', () => {
    const { programs, rows } = summarizeScorecardPrograms(
      [{ variable: 'salt_deduction', depth: 1, via: 'salt_cap' }],
      mockScorecardRows
    );

    expect(programs).toEqual([]);
    expect(rows).toEqual([]);
  });
});

describe('fetchModelValidation', () => {
  test('given variables then the route is asked for rows computed from them', async () => {
    const fetchMock = vi.fn(async () => okResponse({ rows: mockEitcScorecardRows }));
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchModelValidation(['eitc', 'refundable_ctc'])).resolves.toEqual(
      mockEitcScorecardRows
    );
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/model-validation',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ variables: ['eitc', 'refundable_ctc'] }),
      })
    );
  });

  test('given no variables then nothing is fetched', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchModelValidation([])).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given the route fails then null returns', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false }) as Response)
    );

    await expect(fetchModelValidation(['eitc'])).resolves.toBeNull();
  });
});

describe('scorecardMatchesForPaths', () => {
  test('given a CTC path then only the refundable CTC is its program', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => okResponse({ rows: mockScorecardRows.slice(0, 2) }))
    );

    const matches = await scorecardMatchesForPaths([CTC_BASE_AMOUNT_PATH]);

    expect(matches?.modelVersion).toBe('1.808.0');
    expect(matches?.reachedCount).toBeGreaterThan(0);
    expect(matches?.programs).toEqual([
      { program: 'ctc_refund', variable: 'refundable_ctc', depth: 3, ring: 'mechanism' },
    ]);
    expect(matches?.rows).toHaveLength(2);
  });

  test('given an EITC path echoing into the refundable CTC then only the EITC is its program', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => okResponse({ rows: mockEitcScorecardRows }))
    );

    const matches = await scorecardMatchesForPaths([EITC_MAX_PATH]);

    // The CTC is reached through the tax the EITC reduces; the reform does not change it.
    expect(matches?.programs.map((match) => [match.program, match.ring])).toEqual([
      ['eitc', 'primary'],
    ]);
    expect(matches?.rows.every((row) => row.program === 'eitc')).toBe(true);
  });

  test('given a state credit then no federal program is borrowed', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => okResponse({ rows: [] }))
    );

    const matches = await scorecardMatchesForPaths([CA_EITC_PATH]);

    expect(matches?.reachedCount).toBeGreaterThan(0);
    expect(matches?.programs).toEqual([]);
  });

  test('given a path the map does not know then nothing is reached and nothing is fetched', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const matches = await scorecardMatchesForPaths(['gov.irs.income.bracket.rates.7']);

    expect(matches).toEqual({ modelVersion: '1.808.0', reachedCount: 0, programs: [], rows: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given the scorecard is unavailable then null returns', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false }) as Response)
    );

    await expect(scorecardMatchesForPaths([SALT_CAP_PATH])).resolves.toBeNull();
  });
});

describe('claimsFromBillValidation', () => {
  test('given tracker validation then scorecard-shaped claims return', () => {
    const claims = claimsFromBillValidation('ga-hb1001', {
      fiscalNoteEstimate: -800_000_000,
      fiscalNoteUrl: 'https://opb.georgia.gov/note',
      peEstimate: -800_583_615,
      discrepancyExplanation: 'Baseline rate mismatch.',
      externalAnalyses: [{ source: 'GBPI', url: 'https://gbpi.org/x', estimate: -750_000_000 }],
    });

    expect(claims).toHaveLength(2);
    expect(claims[0]).toMatchObject({
      source: 'Official fiscal note',
      policy: 'ga-hb1001',
      metric: 'budgetary_impact',
      externalValue: -800_000_000,
      peValue: -800_583_615,
      notes: 'Baseline rate mismatch.',
    });
    expect(claims[0].ratio).toBeCloseTo(1.0007, 3);
    expect(claims[1].source).toBe('GBPI');
  });

  test('given the fiscal note names its source then the claim carries that source', () => {
    const claims = claimsFromBillValidation('ct-sb78', {
      fiscalNoteEstimate: -57_500_000,
      fiscalNoteSource: '  OFA fiscal note for sSB-1 Sec. 6 ',
      peEstimate: -60_000_000,
    });

    expect(claims[0].source).toBe('OFA fiscal note for sSB-1 Sec. 6');
  });

  test('given no comparable estimates then no claims return', () => {
    expect(claimsFromBillValidation('x', { peEstimate: -5 })).toEqual([]);
  });

  test("given the review's comparison rows then they replace the fiscal note and analyses, each with its tier and period", () => {
    // Given
    const validation = {
      fiscalNoteEstimate: -680_000_000,
      peEstimate: -697_798_094,
      externalAnalyses: [{ source: 'GBPI', estimate: -700_000_000 }],
      comparisons: [
        {
          source: 'Georgia Department of Audits and Accounts',
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -680_000_000,
          window: 'FY2028',
          peEstimate: -697_798_094,
          url: 'https://example.gov/note.pdf',
          note: 'Individual income tax only.',
        },
        { source: 'GBPI', tier: 'think_tank', kind: 'third_party', estimate: -700_000_000 },
      ],
    };

    // When
    const claims = claimsFromBillValidation('ga-hb111-2027', validation);

    // Then
    expect(claims.map((claim) => [claim.source, claim.context])).toEqual([
      ['Georgia Department of Audits and Accounts', 'Official · FY2028'],
      ['GBPI', 'Think tank'],
    ]);
    expect(claims[0]).toMatchObject({
      sourceUrl: 'https://example.gov/note.pdf',
      notes: 'Individual income tax only.',
      peValue: -697_798_094,
    });
    expect(claims[0].ratio).toBeCloseTo(1.026, 3);
  });

  test('given a scorecard comparison row then it compares the similar bill with its own estimate and says so', () => {
    // When
    const [claim] = claimsFromBillValidation('ga-hb111-2027', {
      peEstimate: -697_798_094,
      comparisons: [
        { source: 'GA HB 1015 (2026)', kind: 'scorecard', estimate: -100, peEstimate: -90 },
      ],
    });

    // Then
    expect(claim).toMatchObject({
      context: 'Similar bill PolicyEngine scored',
      peValue: -90,
      ratio: 0.9,
    });
  });

  test('given a scorecard row without its own estimate then it has no ratio, not one against the bill', () => {
    // When
    const [claim] = claimsFromBillValidation('ga-hb111-2027', {
      peEstimate: -697_798_094,
      comparisons: [{ source: 'GA HB 1015 (2026)', kind: 'scorecard', estimate: -100 }],
    });

    // Then
    expect(claim.peValue).toBeUndefined();
    expect(claim.ratio).toBeUndefined();
  });

  test('given a multi-year row then it is marked and has no ratio', () => {
    // When
    const [claim] = claimsFromBillValidation('ga-hb111-2027', {
      peEstimate: -500_000_000,
      comparisons: [
        {
          source: 'Georgia Department of Audits and Accounts',
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -5_000_000_000,
          window: 'FY2028-FY2037',
          multiYear: true,
        },
      ],
    });

    // Then
    expect(claim).toMatchObject({
      multiYear: true,
      window: 'FY2028-FY2037',
      context: 'Official · FY2028-FY2037',
    });
    expect(claim.ratio).toBeUndefined();
  });
});

describe('scorecardEntryUrl', () => {
  test('given a US entry then the link opens its view with the default country left out', () => {
    expect(scorecardEntryUrl('validation', 'US')).toBe(
      'https://www.policyengine.org/scorecard?view=validation'
    );
    expect(scorecardEntryUrl('scorecard')).toBe(
      'https://www.policyengine.org/scorecard?view=scorecard'
    );
  });

  test('given another country then the link selects it', () => {
    expect(scorecardEntryUrl('validation', 'UK')).toBe(
      'https://www.policyengine.org/scorecard?view=validation&country=uk'
    );
  });
});
