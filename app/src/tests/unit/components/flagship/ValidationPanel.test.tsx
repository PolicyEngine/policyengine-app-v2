import { act, render, renderHook, screen, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { BillValidation } from '@/api/billFeed';
import {
  BaselineComparisons,
  BillExternalEstimates,
  trackRecordClaims,
  useModelTrackRecord,
} from '@/components/flagship/ValidationPanel';
import { SCORECARD_COMPARISON_URL, type ScorecardMatches } from '@/libs/flagship/modelValidation';
import {
  FISCAL_NOTE_PAGE_COMPARISON,
  LINK_ONLY_FISCAL_NOTE,
  RANGE_ONLY_FISCAL_NOTE,
  THINK_TANK_COMPARISON,
} from '@/tests/fixtures/components/flagship/validationPanelMocks';
import {
  NATIONWIDE,
  REFUNDABLE_CTC_MAX_PATH,
  REPORT_4332_CLAIMS,
  REPORT_4332_REFORM,
  SNAP_DEDUCTION_PATH,
  SOI_CDCC_CLAIM,
  STANDARD_DEDUCTION_PATH,
  TREASURY_CDCC_CLAIM,
  usReform,
  UT_CTC_AMOUNT_PATH,
  UTAH,
} from '@/tests/fixtures/libs/flagship/comparisonRelevanceMocks';
import { utahBaselineClaim } from '@/tests/fixtures/libs/flagship/scorecardComparisonMocks';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';

/** A source link's name: the screen-reader cue says it opens a new tab. */
const READ_SOURCE = 'Read source (opens in a new tab)';

const mockScorecardMatchesForPaths = vi.fn<(paths: string[]) => Promise<ScorecardMatches | null>>();

vi.mock('@/libs/flagship/modelValidation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/modelValidation')>()),
  scorecardMatchesForPaths: (paths: string[]) => mockScorecardMatchesForPaths(paths),
}));

/** A UK parameter that is also in the US dependency map. */
const UK_ELASTICITY_PATH = 'gov.simulation.capital_gains_responses.elasticity';
const EMPTY_UK_TRACK_RECORD = { modelVersion: '', reachedCount: 0, programs: [], rows: [] };

/** The scorecard's registry of published claims, where baseline claims are listed. */
const SCORECARD_CLAIMS_URL = 'https://www.policyengine.org/scorecard?view=validation';
const NO_COMPARISON = 'No scorecard comparison measures the programs this reform changes.';
const NO_COMPARISON_UK = 'No scorecard comparison measures the programmes this reform changes.';
const EMPTY_TRACK_RECORD: ScorecardMatches = {
  modelVersion: '1.808.0',
  reachedCount: 0,
  programs: [],
  rows: [],
};

const SNAP_AND_CTC_TRACK_RECORD: ScorecardMatches = {
  modelVersion: '1.808.0',
  reachedCount: 12,
  programs: [
    { program: 'snap', variable: 'snap', depth: 1, ring: 'primary' },
    { program: 'ctc_refund', variable: 'refundable_ctc', depth: 2, ring: 'mechanism' },
  ],
  rows: [
    {
      source: 'urban-sotsn',
      sourceName: 'Urban Institute — State of the Safety Net 2025',
      sourceUrl: 'https://apps.urban.org/features/state-safety-net/',
      program: 'snap',
      metric: 'eligible_count',
      period: '2023 average month',
      status: 'comparable',
      unitConcept: 'persons',
      externalValue: 69128000,
      peValue: 66363627,
      ratio: 0.96,
      heldOut: true,
      policyengineVariables: ['snap', 'is_snap_eligible'],
    },
    {
      source: 'urban-sotsn',
      sourceName: 'Urban Institute — State of the Safety Net 2025',
      sourceUrl: 'https://apps.urban.org/features/state-safety-net/',
      program: 'ctc_refund',
      metric: 'eligibility_rate',
      period: '2023 average month',
      status: 'constructed',
      unitConcept: 'tax units',
      externalValue: 0.12,
      peValue: 0.114,
      ratio: 0.95,
      heldOut: false,
      policyengineVariables: ['refundable_ctc'],
    },
  ],
};

describe('BillExternalEstimates', () => {
  test('given a bill with a fiscal note then every estimate shares one aligned table', () => {
    render(
      <BillExternalEstimates billId={TRACKED_BILL.id} validation={TRACKED_BILL.validation!} />
    );

    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const cells = (name: string) =>
      within(within(table).getByRole('row', { name: new RegExp(`^${name}`) }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    expect(cells('PolicyEngine')).toEqual(['-$225.5B', '—']);
    expect(cells('Official fiscal note')).toEqual(['-$230.0B', '2.0%']);
    expect(cells('CRFB')).toEqual(['-$220.0B', '-2.5%']);
    expect(cells('Accepted range')).toEqual(['-$250.0B to -$210.0B', '']);
    expect(screen.getByText('Within fiscal-note range · Δ 2%')).toBeInTheDocument();
    expect(screen.getByText(/later effective date/)).toBeInTheDocument();
  });

  test("given the review's comparison rows then each shows its tier, and a similar bill's gap is against its own estimate", () => {
    // Given
    const validation = {
      peEstimate: -700_000_000,
      comparisons: [
        {
          source: 'Georgia Department of Audits and Accounts',
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -680_000_000,
          window: 'FY2028',
          peEstimate: -700_000_000,
        },
        {
          source: 'GA HB 1015 (2026)',
          kind: 'scorecard',
          estimate: -100_000_000,
          peEstimate: -90_000_000,
        },
      ],
    };

    // When
    render(<BillExternalEstimates billId="ga-hb111-2027" validation={validation} />);

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const row = (name: string) => within(table).getByRole('row', { name: new RegExp(`^${name}`) });
    const cells = (name: string) =>
      within(row(name))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    expect(within(row('Georgia Department')).getByText('Official · FY2028')).toBeInTheDocument();
    expect(cells('Georgia Department')).toEqual(['-$680.0M', '-2.9%']);
    expect(
      within(row('GA HB 1015')).getByText('Similar bill PolicyEngine scored')
    ).toBeInTheDocument();
    expect(cells('GA HB 1015')).toEqual(['-$100.0M', '10.0%']);
  });

  test('given a multi-year row and a similar bill without its own estimate then neither shows a gap', () => {
    // Given
    const validation = {
      peEstimate: -500_000_000,
      comparisons: [
        {
          source: 'Georgia Department of Audits and Accounts',
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -5_000_000_000,
          window: 'FY2028-FY2037',
          peEstimate: -500_000_000,
          multiYear: true,
        },
        { source: 'GA HB 1015 (2026)', kind: 'scorecard', estimate: -100_000_000 },
      ],
    };

    // When
    render(<BillExternalEstimates billId="ga-hb111-2027" validation={validation} />);

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const cells = (name: string) =>
      within(within(table).getByRole('row', { name: new RegExp(`^${name}`) }))
        .getAllByRole('cell')
        .map((cell) => cell.textContent);
    expect(cells('Georgia Department')).toEqual(['-$5.0B', 'Multi-year, not compared']);
    expect(cells('GA HB 1015')).toEqual(['-$100.0M', '—']);
  });

  test('given a multi-year row with no window then its estimate is marked as a multi-year total', () => {
    // Given
    const validation = {
      peEstimate: -500_000_000,
      comparisons: [
        {
          source: 'Georgia Department of Audits and Accounts',
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -5_000_000_000,
          peEstimate: -500_000_000,
          multiYear: true,
        },
      ],
    };

    // When
    render(<BillExternalEstimates billId="ga-hb111-2027" validation={validation} />);

    // Then
    const row = within(screen.getByRole('table', { name: 'Estimates for this bill' })).getByRole(
      'row',
      { name: /^Georgia Department/ }
    );
    const [estimate, gap] = within(row).getAllByRole('cell');
    expect(within(estimate).getByText('Multi-year total')).toBeInTheDocument();
    expect(gap).toHaveTextContent('Multi-year, not compared');
  });

  test('given a multi-year row with a window then the window says so and the estimate is not marked again', () => {
    // When
    render(
      <BillExternalEstimates
        billId="ga-hb111-2027"
        validation={{
          peEstimate: -500_000_000,
          comparisons: [
            {
              source: 'Georgia Department of Audits and Accounts',
              tier: 'official',
              estimate: -5_000_000_000,
              window: 'FY2028-FY2037',
              multiYear: true,
            },
          ],
        }}
      />
    );

    // Then
    expect(screen.getByText('Official · FY2028-FY2037')).toBeInTheDocument();
    expect(screen.queryByText('Multi-year total')).not.toBeInTheDocument();
  });

  test('given comparison rows and a fiscal note in the older fields then the note shows once, in the comparison rows', () => {
    // Given: the older fields hold the note's source, link and range, as ga-hb1001 stores them.
    const validation: BillValidation = {
      ...RANGE_ONLY_FISCAL_NOTE,
      comparisons: [
        {
          source: RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource!,
          tier: 'official',
          kind: 'fiscal_note',
          estimate: -760_000_000,
          window: 'FY2028',
          peEstimate: -800_583_615,
          url: RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl,
        },
      ],
    };

    // When
    render(<BillExternalEstimates billId="ga-hb1001" validation={validation} />);

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(within(table).getAllByText(RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource!)).toHaveLength(1);
    expect(within(table).getAllByRole('link', { name: READ_SOURCE })).toHaveLength(1);
    expect(within(table).queryByText('No estimate')).not.toBeInTheDocument();
    expect(
      within(table)
        .getAllByRole('rowheader')
        .map((header) => header.textContent)
    ).toEqual([
      'PolicyEngine',
      `${RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource}Official · FY2028Read source (opens in a new tab)`,
      'Accepted range',
    ]);
  });

  test('given a comparison row that links the fiscal note’s page then the note shows once', () => {
    // When
    render(
      <BillExternalEstimates
        billId="ga-hb1001"
        validation={{ ...LINK_ONLY_FISCAL_NOTE, comparisons: [FISCAL_NOTE_PAGE_COMPARISON] }}
      />
    );

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(
      within(table).queryByText(RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource!)
    ).not.toBeInTheDocument();
    expect(within(table).queryByText('No estimate')).not.toBeInTheDocument();
    expect(within(table).getAllByRole('link', { name: READ_SOURCE })).toHaveLength(1);
  });

  test('given a range-only fiscal note and a comparison row that is not the note then the range still names and links the note', () => {
    // Given: the review's rows leave out a note with no single figure.
    const validation: BillValidation = {
      ...RANGE_ONLY_FISCAL_NOTE,
      comparisons: [THINK_TANK_COMPARISON],
    };

    // When
    render(<BillExternalEstimates billId="ga-hb1001" validation={validation} />);

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(
      within(table).getByRole('row', { name: new RegExp(`^${THINK_TANK_COMPARISON.source}`) })
    ).toBeInTheDocument();
    const range = within(table).getByRole('row', { name: /^Accepted range/ });
    expect(within(range).getByText(RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource!)).toBeInTheDocument();
    expect(within(range).getByRole('link', { name: READ_SOURCE })).toHaveAttribute(
      'href',
      RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl
    );
    expect(screen.getByText('Within fiscal-note range · Δ 5.3%')).toBeInTheDocument();
  });

  test('given a fiscal note with a link and no figure beside a comparison row that is not the note then the note keeps its own row', () => {
    // When
    render(
      <BillExternalEstimates
        billId="ga-hb1001"
        validation={{ ...LINK_ONLY_FISCAL_NOTE, comparisons: [THINK_TANK_COMPARISON] }}
      />
    );

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const row = within(table).getByRole('row', {
      name: new RegExp(`^${RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource}`),
    });
    expect(within(row).getByText('No estimate')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: READ_SOURCE })).toHaveAttribute(
      'href',
      RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl
    );
  });

  test('given comparison rows and a range with no verdict then the rows take the range’s place', () => {
    // When
    render(
      <BillExternalEstimates
        billId="ga-hb1001"
        validation={{
          ...RANGE_ONLY_FISCAL_NOTE,
          withinRange: undefined,
          differencePct: undefined,
          comparisons: [THINK_TANK_COMPARISON],
        }}
      />
    );

    // Then
    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(within(table).queryByRole('row', { name: /^Accepted range/ })).not.toBeInTheDocument();
  });

  test('given a fiscal note with a range and no point estimate then the range names and links it', () => {
    // As ga-hb1001 stores it: the note's range, its source and its link, no single number.
    render(<BillExternalEstimates billId="ga-hb1001" validation={RANGE_ONLY_FISCAL_NOTE} />);

    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const range = within(table).getByRole('row', { name: /^Accepted range/ });
    expect(within(range).getByText(RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource!)).toBeInTheDocument();
    expect(within(range).getByRole('link', { name: READ_SOURCE })).toHaveAttribute(
      'href',
      RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl
    );
    expect(screen.getByText('Within fiscal-note range · Δ 5.3%')).toBeInTheDocument();
  });

  test('given a fiscal note with a link and no estimate or range then a row still links it', () => {
    render(<BillExternalEstimates billId="ga-hb1001" validation={LINK_ONLY_FISCAL_NOTE} />);

    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    const row = within(table).getByRole('row', {
      name: new RegExp(`^${RANGE_ONLY_FISCAL_NOTE.fiscalNoteSource}`),
    });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent)
    ).toEqual(['No estimate', '—']);
    expect(within(row).getByRole('link', { name: READ_SOURCE })).toHaveAttribute(
      'href',
      RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl
    );
  });

  test('given an empty fiscal-note link and no estimate then no fiscal-note row shows', () => {
    render(
      <BillExternalEstimates
        billId="ga-hb1001"
        validation={{ peEstimate: -800_583_615, fiscalNoteUrl: '  ' }}
      />
    );

    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(within(table).queryByText('Official fiscal note')).not.toBeInTheDocument();
    expect(within(table).queryByText('No estimate')).not.toBeInTheDocument();
  });

  test('given a fiscal note with a named source then its row is called by that source', () => {
    // A proxy note (ct-sb78: OFA's score of another bill) must not read as the bill's own.
    render(
      <BillExternalEstimates
        billId="ct-sb78"
        validation={{
          peEstimate: -60_000_000,
          fiscalNoteEstimate: -57_500_000,
          fiscalNoteSource: 'OFA fiscal note for sSB-1 Sec. 6',
          withinRange: true,
        }}
      />
    );

    const table = screen.getByRole('table', { name: 'Estimates for this bill' });
    expect(
      within(table).getByRole('row', { name: /^OFA fiscal note for sSB-1 Sec\. 6/ })
    ).toHaveTextContent('-$57.5M');
    expect(within(table).queryByText('Official fiscal note')).not.toBeInTheDocument();
  });

  test('given a bill outside the range then the chip says so', () => {
    render(
      <BillExternalEstimates
        billId={TRACKED_BILL.id}
        validation={{ ...TRACKED_BILL.validation!, withinRange: false, differencePct: 31 }}
      />
    );

    expect(screen.getByText('Outside fiscal-note range · Δ 31%')).toBeInTheDocument();
  });

  test('given drifted validation then the chip demands a re-check and the note explains', () => {
    render(
      <BillExternalEstimates
        billId="ut-sb60"
        validation={{
          peEstimate: -120000000,
          fiscalNoteEstimate: -118000000,
          withinRange: true,
          drift: { stale: true, reasons: ['the model estimate has changed since validation'] },
        }}
      />
    );

    expect(screen.getByText(/re-check needed/i)).toBeInTheDocument();
    expect(screen.getByText(/predates the current analysis/i)).toBeInTheDocument();
    expect(screen.queryByText(/within fiscal-note range/i)).not.toBeInTheDocument();
  });
});

describe('BaselineComparisons', () => {
  test('given the scorecard is unreachable then an honest note renders, not a blank card', () => {
    render(
      <BaselineComparisons trackRecord={null} scorecardRows={null} reform={REPORT_4332_REFORM} />
    );

    expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view scorecard/i })).toBeInTheDocument();
  });

  test('given matches are loading then the loading state renders', () => {
    render(
      <BaselineComparisons trackRecord={undefined} scorecardRows={undefined} reform={undefined} />
    );

    expect(
      screen.getByRole('status', { name: 'Loading baseline comparisons' })
    ).toBeInTheDocument();
  });

  test('given the reform is still being traced then rows wait instead of showing unchecked', () => {
    render(
      <BaselineComparisons
        trackRecord={EMPTY_TRACK_RECORD}
        scorecardRows={REPORT_4332_CLAIMS}
        reform={undefined}
      />
    );

    expect(
      screen.getByRole('status', { name: 'Loading baseline comparisons' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('given the reform reaches nothing then a plain line says no comparison covers it', () => {
    render(
      <BaselineComparisons
        trackRecord={EMPTY_TRACK_RECORD}
        scorecardRows={[]}
        reform={REPORT_4332_REFORM}
      />
    );

    expect(screen.getByText(NO_COMPARISON)).toBeInTheDocument();
  });

  test('given only loose matches then one plain line says so instead of listing them', () => {
    render(
      <BaselineComparisons
        trackRecord={SNAP_AND_CTC_TRACK_RECORD}
        scorecardRows={REPORT_4332_CLAIMS}
        reform={usReform([STANDARD_DEDUCTION_PATH], NATIONWIDE)}
      />
    );

    expect(screen.getByText(NO_COMPARISON)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('given report 4332 then only the CDCC rows show, each linked to the scorecard', () => {
    render(
      <BaselineComparisons
        trackRecord={EMPTY_TRACK_RECORD}
        scorecardRows={REPORT_4332_CLAIMS}
        reform={REPORT_4332_REFORM}
      />
    );

    const table = screen.getByRole('table', { name: 'Baseline comparisons' });
    // One row per claim; a claim's notes sit on a line of their own under it.
    expect(within(table).getAllByRole('rowheader')).toHaveLength(2);
    expect(
      within(table).getByRole('button', { name: TREASURY_CDCC_CLAIM.name })
    ).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: SOI_CDCC_CLAIM.name })).toBeInTheDocument();
    expect(within(table).queryByText(/Maryland|South Carolina|saver/i)).not.toBeInTheDocument();
    for (const link of within(table).getAllByRole('link', { name: 'View in scorecard' })) {
      expect(link).toHaveAttribute('href', SCORECARD_CLAIMS_URL);
    }
    expect(within(table).queryByText(/not recorded/i)).not.toBeInTheDocument();
  });

  test('given track record and scorecard rows then they share one table', () => {
    render(
      <BaselineComparisons
        trackRecord={SNAP_AND_CTC_TRACK_RECORD}
        scorecardRows={[{ ...utahBaselineClaim, matchBasis: 'program' }]}
        reform={usReform([SNAP_DEDUCTION_PATH, REFUNDABLE_CTC_MAX_PATH, UT_CTC_AMOUNT_PATH], UTAH)}
      />
    );

    expect(screen.getByRole('heading', { name: 'Baseline comparisons' })).toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'SNAP — Eligible people' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Refundable CTC — Eligibility rate' })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Utah Child Tax Credit' })).toBeInTheDocument();
    expect(screen.queryByText(/formula steps/)).not.toBeInTheDocument();
    expect(screen.getByText('69.1M')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Read source' })[0]).toHaveAttribute(
      'href',
      'https://apps.urban.org/features/state-safety-net/'
    );
  });

  test('given both kinds of row then each links to the scorecard view that lists it', () => {
    render(
      <BaselineComparisons
        trackRecord={SNAP_AND_CTC_TRACK_RECORD}
        scorecardRows={[{ ...utahBaselineClaim, matchBasis: 'program' }]}
        reform={usReform([SNAP_DEDUCTION_PATH, UT_CTC_AMOUNT_PATH], UTAH)}
      />
    );

    const scorecardLink = (title: string) =>
      within(screen.getByRole('row', { name: new RegExp(`^${title}`) })).getByRole('link', {
        name: 'View in scorecard',
      });
    expect(scorecardLink('SNAP — Eligible people')).toHaveAttribute(
      'href',
      SCORECARD_COMPARISON_URL
    );
    expect(scorecardLink('Utah Child Tax Credit')).toHaveAttribute('href', SCORECARD_CLAIMS_URL);
  });

  test('given a US report then the card links the US scorecard', () => {
    render(
      <BaselineComparisons trackRecord={null} scorecardRows={null} reform={REPORT_4332_REFORM} />
    );

    expect(screen.getByRole('link', { name: /view scorecard/i })).toHaveAttribute(
      'href',
      SCORECARD_COMPARISON_URL
    );
  });

  test('given a UK report then the US track record never shows and the scorecard link names the UK', () => {
    render(
      <BaselineComparisons
        countryId="uk"
        trackRecord={SNAP_AND_CTC_TRACK_RECORD}
        scorecardRows={[]}
        reform={{ countryId: 'uk', paths: [UK_ELASTICITY_PATH], readers: {}, region: 'uk' }}
      />
    );

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.queryByText(/SNAP/)).not.toBeInTheDocument();
    expect(screen.getByText(NO_COMPARISON_UK)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view scorecard/i })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/scorecard?view=scorecard&country=uk'
    );
  });

  test('given a UK report without a track record then it does not wait for one', () => {
    render(
      <BaselineComparisons
        countryId="uk"
        trackRecord={undefined}
        scorecardRows={[]}
        reform={{ countryId: 'uk', paths: [UK_ELASTICITY_PATH], readers: {}, region: 'uk' }}
      />
    );

    expect(screen.getByText(NO_COMPARISON_UK)).toBeInTheDocument();
  });
});

describe('useModelTrackRecord', () => {
  beforeEach(() => {
    mockScorecardMatchesForPaths.mockReset();
    mockScorecardMatchesForPaths.mockResolvedValue(SNAP_AND_CTC_TRACK_RECORD);
  });

  test('given a UK report then the US track record is not fetched', async () => {
    const { result } = renderHook(() => useModelTrackRecord([UK_ELASTICITY_PATH], 'uk'));

    await waitFor(() => expect(result.current).toEqual(EMPTY_UK_TRACK_RECORD));
    expect(mockScorecardMatchesForPaths).not.toHaveBeenCalled();
  });

  test('given the country is not known yet then nothing is fetched', async () => {
    const { result } = renderHook(() => useModelTrackRecord([UK_ELASTICITY_PATH], undefined));

    await act(async () => {});
    expect(result.current).toBeUndefined();
    expect(mockScorecardMatchesForPaths).not.toHaveBeenCalled();
  });

  test('given a US report then the track record is fetched as before', async () => {
    const { result } = renderHook(() => useModelTrackRecord([SNAP_DEDUCTION_PATH], 'us'));

    await waitFor(() => expect(result.current).toEqual(SNAP_AND_CTC_TRACK_RECORD));
    expect(mockScorecardMatchesForPaths).toHaveBeenCalledWith([SNAP_DEDUCTION_PATH]);
  });
});

describe('trackRecordClaims', () => {
  test('given track record rows then each becomes a baseline claim with its program in the title', () => {
    const [snap] = trackRecordClaims(SNAP_AND_CTC_TRACK_RECORD);

    expect(snap.row.reform_framework).toBe('baseline');
    expect(snap.row.calibration_relationship).toBe('held_out');
    expect(snap.row.program).toBe('snap');
    expect(snap.presentation?.title).toBe('SNAP — Eligible people');
    expect(snap.presentation?.externalValue).toBe('69.1M');
  });

  test('given a row without a model period then none is invented', () => {
    const [snap] = trackRecordClaims(SNAP_AND_CTC_TRACK_RECORD);

    expect(snap.presentation?.modelPeriod).toBeUndefined();
    expect(snap.presentation?.externalPeriod).toBe('2023 average month');
  });
});
