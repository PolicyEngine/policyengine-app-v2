import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  CalibrationMatchSection,
  useCalibrationMatches,
} from '@/components/flagship/CalibrationMatches';
import {
  summarizeGeographyFit,
  type CalibrationMatches,
  type GeographyCalibrationFit,
} from '@/libs/flagship/calibrationMatching';
import {
  US_LOCAL_AREA_CALIBRATION_RELEASE,
  US_NATIONAL_CALIBRATION_RELEASE,
} from '@/libs/flagship/calibrationTargets';
import {
  MICROCOSM_RELEASE_ID,
  mockCalibrationMatches,
  mockCtcLimitingMatch,
  mockDcFitRows,
  mockDcIncomeTaxRow,
} from '@/tests/fixtures/libs/flagship/calibrationMatchingMocks';
import {
  mockReportValidationSnapshot,
  NEWER_RELEASE_ID,
} from '@/tests/fixtures/libs/flagship/reportValidationMocks';
import {
  mockWalesCalibrationMatches,
  mockWalesIncomeTaxRow,
  mockWalesTotalIncomeRow,
  UK_BASIC_RATE_PATH,
  UK_RELEASE_ID,
  WALES_REGION,
} from '@/tests/fixtures/libs/flagship/ukCalibrationMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockCalibrationMatchesForPaths =
  vi.fn<(paths: string[], geography: string) => Promise<CalibrationMatches | null>>();

const mockUkCalibrationMatchesForPaths =
  vi.fn<(paths: string[], geography: string) => Promise<CalibrationMatches | null>>();

const mockCalibrationFitForGeography =
  vi.fn<(geography: string, countryId?: string) => Promise<GeographyCalibrationFit | null>>();

vi.mock('@/libs/flagship/calibrationMatching', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/calibrationMatching')>()),
  calibrationMatchesForPaths: (paths: string[], geography: string) =>
    mockCalibrationMatchesForPaths(paths, geography),
  ukCalibrationMatchesForPaths: (paths: string[], geography: string) =>
    mockUkCalibrationMatchesForPaths(paths, geography),
  calibrationFitForGeography: (geography: string, countryId?: string) =>
    mockCalibrationFitForGeography(geography, countryId),
}));

/** DC's overall fit over its five fixture targets, the three worst listed. */
const dcFit = (): GeographyCalibrationFit =>
  summarizeGeographyFit('DC', MICROCOSM_RELEASE_ID, mockDcFitRows, 3);

beforeEach(() => {
  mockCalibrationFitForGeography.mockReset();
  mockCalibrationFitForGeography.mockResolvedValue(dcFit());
});

/** A UK parameter that is also in the US dependency map. */
const UK_ELASTICITY_PATH = 'gov.simulation.capital_gains_responses.elasticity';

describe('CalibrationMatchSection', () => {
  test('given the dashboard is unreachable then an honest note renders', () => {
    render(<CalibrationMatchSection matches={null} />);

    expect(screen.getByText(/temporarily unavailable/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringContaining('calibration-diagnostics')
    );
  });

  test('given a change that reaches no model variable then the dashboard link opens the national build', () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, releaseId: null, reachedCount: 0, matches: [] }}
      />
    );

    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(
        new RegExp(
          `\\?country=us&release=${encodeURIComponent(US_NATIONAL_CALIBRATION_RELEASE)}&level=country$`
        )
      )
    );
  });

  test('given the targets loading or unavailable then the dashboard link opens the report geography’s build', () => {
    const { unmount } = render(<CalibrationMatchSection matches={undefined} geography="US" />);
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(
        new RegExp(
          `\\?country=us&release=${encodeURIComponent(US_NATIONAL_CALIBRATION_RELEASE)}&level=country$`
        )
      )
    );
    unmount();

    render(<CalibrationMatchSection matches={null} geography="KS" />);
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(
        new RegExp(
          `\\?country=us&release=${encodeURIComponent(US_LOCAL_AREA_CALIBRATION_RELEASE)}&level=state$`
        )
      )
    );
  });

  test('given matches are loading then the loading state renders', () => {
    render(<CalibrationMatchSection matches={undefined} />);

    expect(
      screen.getByRole('status', { name: 'Checking calibration targets' })
    ).toBeInTheDocument();
  });

  test('given no target of a changed program then one plain line says so', async () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, geography: 'CA', reachedCount: 33, matches: [] }}
      />
    );

    expect(screen.getByRole('heading', { name: 'Data calibration' })).toBeInTheDocument();
    expect(
      screen.getByText('No calibration target measures the programs this reform changes.')
    ).toBeInTheDocument();
    // Only the state's overall fit has a table; the reform has none.
    await screen.findByRole('heading', { name: 'California data fit' });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(screen.queryByRole('table', { name: /^(Related )?calibration targets$/i })).toBeNull();
  });

  test('given the map traces nothing the reform changes then it says so, not "no target"', () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, geography: 'US', reachedCount: 0, matches: [] }}
      />
    );

    expect(
      screen.getByText(/does not trace the parameters this reform changes/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/No calibration target measures/)).not.toBeInTheDocument();
  });

  test('given nothing measures the change but related targets do then they show as related', async () => {
    render(
      <CalibrationMatchSection
        matches={{
          ...mockCalibrationMatches,
          geography: 'VT',
          matches: [],
          related: mockCalibrationMatches.matches.slice(0, 1),
        }}
      />
    );

    // Related targets are measured, so the card must not say no target measures anything.
    expect(screen.queryByText(/No calibration target measures/)).not.toBeInTheDocument();
    expect(
      screen.getByText(/These targets in Vermont do not measure a program this reform changes/)
    ).toHaveTextContent('the change reaches them through the model');
    expect(screen.getByRole('table', { name: 'Related calibration targets' })).toBeInTheDocument();
    await screen.findByRole('heading', { name: 'Vermont data fit' });
  });

  test('given a DC CTC reform matching the DC income tax target then it shows as a direct match', async () => {
    render(
      <CalibrationMatchSection
        matches={{
          ...mockCalibrationMatches,
          geography: 'DC',
          matches: [
            {
              variable: 'state_income_tax',
              depth: 3,
              via: 'dc_income_tax',
              ring: 'mechanism',
              targets: [mockDcIncomeTaxRow],
              targetCount: 1,
              meanAbsRelativeError: 0.0646,
              worst: mockDcIncomeTaxRow,
            },
          ],
        }}
      />
    );

    const table = screen.getByRole('table', { name: 'Calibration targets' });
    expect(within(table).getByText('State income tax')).toBeInTheDocument();
    expect(within(table).getByRole('button', { name: 'Collections · t40' })).toBeInTheDocument();
    expect(within(table).getByText('6.5%')).toBeInTheDocument();
    expect(screen.queryByText(/No calibration target measures/)).not.toBeInTheDocument();
    await screen.findByRole('table', {
      name: 'Worst-fit calibration targets in District of Columbia',
    });
  });

  test('given a state report then the state’s overall data fit follows, as context', async () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, geography: 'DC', matches: [], related: [] }}
      />
    );

    // The reform-specific line comes first, then the state summary.
    expect(
      screen.getByText('No calibration target measures the programs this reform changes.')
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: 'District of Columbia data fit' })
    ).toBeInTheDocument();
    expect(mockCalibrationFitForGeography).toHaveBeenCalledWith('DC', 'us');
    expect(
      screen.getByText(
        /How well the data fits District of Columbia overall, whatever the reform changes\./
      )
    ).toHaveTextContent('5 targets, 60.0% within 10.0% of the official value');
    const table = screen.getByRole('table', {
      name: 'Worst-fit calibration targets in District of Columbia',
    });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent('Rental income');
    expect(rows[0]).toHaveTextContent('9739%');
    expect(rows[1]).toHaveTextContent('TANF');
    expect(rows[1]).toHaveTextContent('-79.3%');
    expect(rows[2]).toHaveTextContent('State income tax');
    expect(within(rows[2]).getByRole('button', { name: 'Collections · t40' })).toBeInTheDocument();
    // Dollar targets carry the currency: $3.0bn of DC income tax reads "$3B".
    expect(rows[2]).toHaveTextContent('$3B');
    expect(rows[2]).toHaveTextContent('$3.2B');
    // The dashboard reads no geography from its URL, so the link says where to pick it;
    // it opens the release the state's targets came from.
    const link = screen.getByRole('link', { name: 'View state targets in dashboard' });
    expect(link).toHaveAttribute(
      'href',
      expect.stringMatching(
        new RegExp(`\\?country=us&release=${encodeURIComponent(MICROCOSM_RELEASE_ID)}&level=state$`)
      )
    );
    expect(
      screen.getByText('Choose DC under Geography there to see only District of Columbia.')
    ).toBeInTheDocument();
  });

  test('given the state fit is unavailable then the summary says so', async () => {
    mockCalibrationFitForGeography.mockResolvedValue(null);
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, geography: 'DC', matches: [], related: [] }}
      />
    );

    expect(
      await screen.findByText(
        'The District of Columbia calibration targets are temporarily unavailable.'
      )
    ).toBeInTheDocument();
  });

  test('given a national report then no state summary is fetched or shown', async () => {
    render(<CalibrationMatchSection matches={mockCalibrationMatches} />);

    await act(async () => {});
    expect(mockCalibrationFitForGeography).not.toHaveBeenCalled();
    expect(screen.queryByText(/data fit/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('table')).toHaveLength(1);
  });

  test('given direct matches then related targets do not show', () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, related: mockCalibrationMatches.matches }}
      />
    );

    expect(screen.getByRole('table', { name: 'Calibration targets' })).toBeInTheDocument();
    expect(
      screen.queryByRole('table', { name: 'Related calibration targets' })
    ).not.toBeInTheDocument();
  });

  test('shows each target with its period, values, gap and source link', () => {
    render(<CalibrationMatchSection matches={mockCalibrationMatches} />);
    // One table, so every variable's numbers line up in the same columns.
    const table = screen.getByRole('table', { name: 'Calibration targets' });
    expect(screen.getAllByRole('table')).toHaveLength(1);
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent)
    ).toEqual(['Target', 'Period', 'Official', 'PolicyEngine', 'Gap']);
    expect(screen.getByText('Refundable Child Tax Credit')).toBeInTheDocument();
    expect(screen.getAllByText('IRS Statistics of Income · US')).toHaveLength(2);
    // Returns are counts; amounts are dollars.
    expect(screen.getByText('940K')).toBeInTheDocument();
    expect(screen.getAllByText('1M')[0]).toBeInTheDocument();
    expect(screen.getAllByText('$1M').length).toBeGreaterThan(0);
    expect(screen.getByText('$1.3M')).toBeInTheDocument();
    expect(screen.getByText('-6.0%')).toBeInTheDocument();
    expect(screen.getAllByText('2024')).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Returns' })).toHaveAttribute(
      'title',
      'irs_soi.ty2023.table_1_4.all.actc_returns@2024'
    );
    expect(screen.queryByText(/irs_soi\.ty2023/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/formula steps|How to interpret|Worth a look/i)
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'View targets' })[0]).toHaveAttribute(
      'href',
      expect.stringMatching(
        new RegExp(
          `\\?country=us&release=${encodeURIComponent(MICROCOSM_RELEASE_ID)}&source=irs_soi&level=country$`
        )
      )
    );
  });

  test('clicking a target opens its exact values and its dashboard id', () => {
    render(<CalibrationMatchSection matches={mockCalibrationMatches} />);
    fireEvent.click(screen.getByRole('button', { name: 'Returns' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Refundable Child Tax Credit · Returns')).toBeInTheDocument();
    expect(
      within(dialog).getByText('irs_soi.ty2023.table_1_4.all.actc_returns@2024')
    ).toBeInTheDocument();
    expect(within(dialog).getByText('940,000')).toBeInTheDocument();
    expect(within(dialog).getByText('1,000,000')).toBeInTheDocument();
  });

  test('given a dollar target then its exact values carry the currency', () => {
    render(<CalibrationMatchSection matches={mockCalibrationMatches} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Amount' })[0]);

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('$1,000,000')).toBeInTheDocument();
    expect(within(dialog).getByText('$1,020,000')).toBeInTheDocument();
  });

  test('given a group named for a raw model variable then it reads as words', () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, matches: [mockCtcLimitingMatch] }}
      />
    );

    expect(screen.getByText('CTC limiting tax liability')).toBeInTheDocument();
    expect(screen.queryByText(/ctc_limiting|Ctc limiting/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Amount' })).toBeInTheDocument();
  });

  test('given a pin that is still current then the card says when it was pinned', () => {
    render(
      <CalibrationMatchSection
        matches={mockCalibrationMatches}
        pin={{ snapshot: mockReportValidationSnapshot, drift: [] }}
      />
    );

    expect(
      screen.getByText(/pinned 2026-09-07; the release and model .* still current/i)
    ).toBeInTheDocument();
  });

  test('given a pin that has drifted then the card names what moved and calls the pin historical', () => {
    render(
      <CalibrationMatchSection
        matches={{ ...mockCalibrationMatches, releaseId: NEWER_RELEASE_ID }}
        pin={{
          snapshot: mockReportValidationSnapshot,
          drift: [`the calibration targets come from release ${NEWER_RELEASE_ID}`],
        }}
      />
    );

    expect(
      screen.getByText(
        new RegExp(`since then the calibration targets come from release ${NEWER_RELEASE_ID}`)
      )
    ).toBeInTheDocument();
    expect(screen.getByText(/the pinned one is historical/i)).toBeInTheDocument();
  });

  test('given matches then the data release id is collapsed under one label', () => {
    render(<CalibrationMatchSection matches={mockCalibrationMatches} />);

    expect(screen.getByText('Data release')).toBeInTheDocument();
    expect(screen.getByText(`${MICROCOSM_RELEASE_ID} · policyengine-us 1.808.0`)).not.toBeVisible();
  });
});

describe('useCalibrationMatches', () => {
  beforeEach(() => {
    mockCalibrationMatchesForPaths.mockReset();
    mockCalibrationMatchesForPaths.mockResolvedValue(mockCalibrationMatches);
  });

  test('given a UK nation report then the UK targets of that nation are fetched, not US ones', async () => {
    mockUkCalibrationMatchesForPaths.mockReset();
    mockUkCalibrationMatchesForPaths.mockResolvedValue(mockWalesCalibrationMatches);

    const { result } = renderHook(() =>
      useCalibrationMatches([UK_BASIC_RATE_PATH], WALES_REGION, 'uk')
    );

    await waitFor(() => expect(result.current).toEqual(mockWalesCalibrationMatches));
    expect(mockUkCalibrationMatchesForPaths).toHaveBeenCalledWith([UK_BASIC_RATE_PATH], 'Wales');
    expect(mockCalibrationMatchesForPaths).not.toHaveBeenCalled();
  });

  test('given a country without diagnostics then nothing is fetched', async () => {
    const { result } = renderHook(() => useCalibrationMatches([UK_ELASTICITY_PATH], 'ca', 'ca'));

    await waitFor(() => expect(result.current).toBeNull());
    expect(mockCalibrationMatchesForPaths).not.toHaveBeenCalled();
  });

  test('given the country is not known yet then nothing is fetched', async () => {
    const { result } = renderHook(() =>
      useCalibrationMatches([UK_ELASTICITY_PATH], undefined, undefined)
    );

    await act(async () => {});
    expect(result.current).toBeUndefined();
    expect(mockCalibrationMatchesForPaths).not.toHaveBeenCalled();
  });

  test('given a US state report then the state targets are fetched as before', async () => {
    const { result } = renderHook(() =>
      useCalibrationMatches([UK_ELASTICITY_PATH], 'state/ca', 'us')
    );

    await waitFor(() => expect(result.current).toEqual(mockCalibrationMatches));
    expect(mockCalibrationMatchesForPaths).toHaveBeenCalledWith([UK_ELASTICITY_PATH], 'CA');
  });
});

describe('CalibrationMatchSection for a UK report', () => {
  test('given the UK targets loading or unavailable then the dashboard link opens the UK view', () => {
    const { unmount } = render(<CalibrationMatchSection matches={undefined} countryId="uk" />);
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(/\?country=uk$/)
    );
    unmount();

    render(<CalibrationMatchSection matches={null} countryId="uk" />);
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(/\?country=uk$/)
    );
  });

  beforeEach(() => {
    mockCalibrationFitForGeography.mockResolvedValue(
      summarizeGeographyFit('Wales', UK_RELEASE_ID, [
        mockWalesIncomeTaxRow,
        mockWalesTotalIncomeRow,
      ])
    );
  });

  test('given a Wales Income Tax match then Wales’s and the UK’s targets show in pounds', async () => {
    render(<CalibrationMatchSection matches={mockWalesCalibrationMatches} />);

    const table = screen.getByRole('table', { name: 'Calibration targets' });
    expect(within(table).getByText('Income Tax')).toBeInTheDocument();
    expect(
      within(table).getByText('HM Revenue and Customs · Wales, United Kingdom')
    ).toBeInTheDocument();
    expect(
      within(table).getByRole('button', {
        name: 'Income Tax liabilities by region, total income 50,000 to 70,000',
      })
    ).toBeInTheDocument();
    expect(within(table).getByText('£1.2B')).toBeInTheDocument();
    expect(within(table).getByText('-5.0%')).toBeInTheDocument();
    // The dashboard opens on its UK view.
    expect(screen.getByRole('link', { name: /view dashboard/i })).toHaveAttribute(
      'href',
      expect.stringMatching(/\?country=uk&level=country$/)
    );
    expect(within(table).getByRole('link', { name: 'View targets' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\?country=uk&source=hmrc&level=country$/)
    );
    // The release names no US model.
    expect(screen.getByText(UK_RELEASE_ID)).not.toBeVisible();
    expect(screen.queryByText(/policyengine-us/)).not.toBeInTheDocument();
    // A nation report follows with the nation's overall fit.
    expect(await screen.findByRole('heading', { name: 'Wales data fit' })).toBeInTheDocument();
    expect(mockCalibrationFitForGeography).toHaveBeenCalledWith('Wales', 'uk');
    // The fit's rows read as their programme, else the dashboard's table name.
    const fitRows = within(
      screen.getByRole('table', { name: 'Worst-fit calibration targets in Wales' })
    )
      .getAllByRole('row')
      .slice(1);
    expect(fitRows[0]).toHaveTextContent('Income Tax');
    expect(fitRows[1]).toHaveTextContent('Survey of Personal Incomes');
    expect(screen.getByRole('link', { name: 'View UK targets in dashboard' })).toHaveAttribute(
      'href',
      expect.stringMatching(/\?country=uk&level=country$/)
    );
  });

  test('given a UK-wide report with no matched programme then one line says so, in UK wording', () => {
    render(
      <CalibrationMatchSection
        matches={{
          ...mockWalesCalibrationMatches,
          geography: 'United Kingdom',
          reachedCount: 0,
          matches: [],
        }}
      />
    );

    expect(
      screen.getByText('No calibration target measures the programmes this reform changes.')
    ).toBeInTheDocument();
    expect(screen.queryByText(/dependency map/)).not.toBeInTheDocument();
    expect(screen.queryByText(/data fit/)).not.toBeInTheDocument();
    expect(mockCalibrationFitForGeography).not.toHaveBeenCalledWith('United Kingdom', 'uk');
  });
});
