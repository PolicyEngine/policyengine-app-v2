import { fireEvent, render, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { normalizeSocietyWideOutput } from '@/adapters/societyWideOutputNormalizer';
import type { UKBreakdownWithheldAreas } from '@/adapters/ukLocalAreaBreakdownAdapter';
import UKLocalAreaMaps, {
  areaNation,
  ukAreaDetailFigures,
} from '@/components/flagship/report/UKLocalAreaMaps';
import { LIST_SHAPE_UK_RESULT } from '@/tests/fixtures/adapters/societyWideOutputNormalizerMocks';
import {
  WALES_EMPTY_LIST_WITHHELD_CONSTITUENCIES,
  WALES_LISTED_WITHHELD_CONSTITUENCIES,
  WALES_LISTED_WITHHELD_LOCAL_AUTHORITIES,
} from '@/tests/fixtures/adapters/ukLocalAreaBreakdownAdapterMocks';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  UK_LOCAL_AREAS_OUTPUT,
  UK_LOCAL_AREAS_OUTPUT_GOWER_UNCODED,
  UK_LOCAL_AREAS_OUTPUT_NO_CODES,
  UK_WIDE_REGION,
  WALES_REGION,
} from '@/tests/fixtures/components/flagship/report/ukLocalAreaMapsMocks';
import { NATIONAL_OUTPUT_WITHOUT_AREAS } from '@/tests/fixtures/components/flagship/report/ukLocalAreaSectionMocks';
import {
  ALL_WITHHELD_CONSTITUENCIES,
  SOME_WITHHELD_CONSTITUENCIES,
  SOME_WITHHELD_LOCAL_AUTHORITIES,
} from '@/tests/fixtures/components/report/UKLocalAreaComputePanelMocks';
import {
  ALDERSHOT_CODE,
  boundariesReading,
  CARDIFF_CODE,
  CARDIFF_EAST_CODE,
  CLWYD_EAST_CODE,
  GOWER_CODE,
  HARTLEPOOL_CODE,
  MAP_LEGEND_NAME,
  mockUKBoundaryFetch,
  MONMOUTHSHIRE_CODE,
  NOT_REPORTED_TEXT,
} from '@/tests/fixtures/components/visualization/choropleth/ukAreaChoroplethMapMocks';
import {
  CARDIFF_EAST_NAME,
  CARDIFF_NORTH_CODE,
  CARDIFF_NORTH_NAME,
  LISTED_WITHHELD_WELSH_CONSTITUENCY_CODES,
  LISTED_WITHHELD_WELSH_LOCAL_AUTHORITY_CODES,
  NEWPORT_CODE,
  SWANSEA_CODE,
  SWANSEA_NAME,
  WELSH_CONSTITUENCY_COUNT,
  WELSH_LOCAL_AUTHORITY_COUNT,
} from '@/tests/fixtures/components/visualization/choropleth/ukHexLayoutMocks';
import { NO_DATA_TEXT } from '@/tests/fixtures/components/visualization/hexMapMocks';
import {
  chartSharedBy,
  InPicture,
  InSharedReport,
} from '@/tests/fixtures/contexts/sharedChartMocks';
import {
  EXPECTED_CONSTITUENCY_COUNT,
  EXPECTED_LOCAL_AUTHORITY_COUNT,
} from '@/tests/fixtures/data/uk_geography/ukGeographyReference';
import { NORMALIZED_BREAKDOWN } from '@/tests/fixtures/hooks/useUKLocalAreaBreakdownMocks';
import {
  MOCK_UK_REPORT_OUTPUT_NO_LA_FIELD,
  MOCK_UK_REPORT_OUTPUT_WITH_LA,
  MOCK_UK_REPORT_OUTPUT_WITH_PRE_2023_LA,
} from '@/tests/fixtures/pages/local-authority/localAuthorityComponentMocks';
import {
  hatchedAreaCodes,
  HEX_MAP_OMISSION_NOTE_PATTERN,
  isPointyTopped,
  noDataHexagon,
  noDataHexagons,
} from '@/tests/fixtures/pages/report-output/ukHexMapPlacementMocks';
import { subscribeToEvents } from '@/utils/analytics';

function hexagon(container: HTMLElement, name: string): Element {
  return container.querySelector(`[data-area-id="${name}"]`)!;
}

/** The hexagons of areas the result leaves out, which have no value. */
function withheldHexagons(container: HTMLElement): Element[] {
  return [...container.querySelectorAll('[data-missing-area-id]')];
}

/** A withheld area's hexagon, by its ONS code. */
function withheldHexagon(container: HTMLElement, code: string): Element | null {
  return container.querySelector(`[data-missing-area-id="${code}"]`);
}

/** An area's boundary on the geographic map, by its ONS code. */
function boundary(code: string): Promise<HTMLElement> {
  return screen.findByTestId(`area-${code}`);
}

/** A hexagon's vertices, in drawing order. */
function vertices(polygon: Element): [number, number][] {
  return (polygon.getAttribute('points') ?? '')
    .trim()
    .split(' ')
    .map((pair) => pair.split(',').map(Number) as [number, number]);
}

async function showHexMap(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('tab', { name: 'Hex grid' }));
}

beforeEach(() => {
  vi.stubGlobal('fetch', mockUKBoundaryFetch());
});

describe('UKLocalAreaMaps', () => {
  test('given a UK report then it opens on the constituency map', async () => {
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />, 'uk');

    expect(screen.getByRole('tab', { name: 'Constituencies', selected: true })).toBeInTheDocument();
    expect(
      screen.getByText('Absolute household income change by constituency')
    ).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: MAP_LEGEND_NAME })).toBeInTheDocument();
  });

  test('given a phone then each choice is a row of its own, and finding an area shares a row with the download', async () => {
    // When
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />, 'uk');

    // Then
    const areaKind = screen.getByRole('tab', { name: 'Constituencies' }).closest('[role=tablist]')!;
    const row = areaKind.parentElement!.parentElement!.parentElement!;
    expect(row).toHaveClass(
      'tw:max-sm:flex-col',
      'tw:max-sm:[&_[data-slot=segmented-control]]:flex',
      'tw:max-sm:[&_[data-slot=segmented-control]>button]:flex-1'
    );
    expect(areaKind.parentElement!.parentElement).toHaveClass('tw:max-sm:flex-col');
    const mode = screen.getByRole('tab', { name: 'Absolute' }).closest('[role=tablist]')!;
    expect(mode.parentElement!.parentElement).toHaveClass(
      'tw:max-sm:col-span-2',
      'tw:max-sm:order-first'
    );
    expect(mode.parentElement!.parentElement!.parentElement).toHaveClass(
      'tw:max-sm:grid',
      'tw:max-sm:grid-cols-[1fr_auto]'
    );
  });

  test("given a phone then its three controls keep their height on wider screens, as the US districts card's (visual review)", async () => {
    // When
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />, 'uk');

    // Then: the row holding the map type, the area kind and the change shown
    const areaKind = screen.getByRole('tab', { name: 'Constituencies' }).closest('[role=tablist]')!;
    const row = areaKind.parentElement!.parentElement!.parentElement!;
    expect(row).toContainElement(screen.getByRole('tab', { name: 'Hex grid' }));
    expect(row).toContainElement(screen.getByRole('tab', { name: 'Absolute' }));
    expect(row).toHaveClass('tw:max-sm:[&_[data-slot=segmented-control]]:h-7!');
  });

  test('given local authorities chosen then it shows the local authority map', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />, 'uk');

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(
      screen.getByText('Absolute household income change by local authority')
    ).toBeInTheDocument();
  });

  test('given the map switched then one event names the area, and the open one sends nothing', async () => {
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />, 'uk');

    await user.click(screen.getByRole('tab', { name: 'Constituencies' }));
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(listener.mock.calls).toEqual([
      ['event', 'local_area_map_toggled', { country_id: 'uk', area: 'local_authorities' }],
    ]);
  });

  test('given a result in the API list shape then both maps have data', async () => {
    const user = userEvent.setup();
    const output = normalizeSocietyWideOutput({
      ...MOCK_UK_REPORT_OUTPUT_WITH_LA,
      constituency_impact: LIST_SHAPE_UK_RESULT.constituency_impact,
      local_authority_impact: LIST_SHAPE_UK_RESULT.local_authority_impact,
    } as unknown as typeof MOCK_UK_REPORT_OUTPUT_WITH_LA);
    render(<UKLocalAreaMaps output={output} />, 'uk');

    expect(screen.queryByText('No constituency data available')).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));
    expect(screen.queryByText('No local authority data available')).not.toBeInTheDocument();
  });

  test('given no local authority data then the card says so', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT_NO_CODES} />, 'uk');

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(screen.getByText('No local authority data available')).toBeInTheDocument();
  });

  test('given a hexagon clicked then its details show with the nation and pound and percent changes', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(hexagon(container, 'Clwyd East'));

    const details = screen.getByRole('region', { name: 'Clwyd East details' });
    expect(within(details).getByText('Wales')).toBeInTheDocument();
    expect(within(details).getByText('Average household income change')).toBeInTheDocument();
    expect(within(details).getByText('-£355')).toBeInTheDocument();
    expect(within(details).getByText('Relative household income change')).toBeInTheDocument();
    expect(within(details).getByText('-1.3%')).toBeInTheDocument();
    expect(hexagon(container, 'Clwyd East')).toHaveAttribute('data-selected', 'true');
  });

  test('given the selected hexagon clicked again then its details close', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(hexagon(container, 'Gower'));
    await user.click(hexagon(container, 'Gower'));

    expect(screen.queryByRole('region', { name: 'Gower details' })).not.toBeInTheDocument();
    expect(container.querySelector('[data-selected]')).not.toBeInTheDocument();
  });

  test('given a ranked area clicked then its details show and its row is pressed', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(screen.getByRole('button', { name: 'Show details for Gower' }));

    expect(screen.getByRole('region', { name: 'Gower details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show details for Gower' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(hexagon(container, 'Gower')).toHaveAttribute('data-selected', 'true');
  });

  test('given details open then Escape or the close button clears them', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    await user.click(screen.getByRole('button', { name: 'Show details for Gower' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Gower details' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Show details for Gower' }));
    await user.click(screen.getByRole('button', { name: 'Close constituency details' }));
    expect(screen.queryByRole('region', { name: 'Gower details' })).not.toBeInTheDocument();
  });

  test('given the area finder then its border colour is a class, so its hover border shows (review round 9)', () => {
    // When
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // Then: an inline border colour would override the hover class
    const finder = screen.getByRole('button', { name: /find a constituency/i });
    expect(finder).toHaveClass('tw:border-border-light', 'tw:hover:border-border-medium');
    expect(finder.style.borderColor).toBe('');
  });

  test('given an area found by name then its details show', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    await user.click(screen.getByRole('button', { name: /find a constituency/i }));
    await user.keyboard('Monmouth');
    await user.keyboard('{Enter}');

    expect(screen.getByRole('region', { name: 'Monmouthshire details' })).toBeInTheDocument();
  });

  test('given the area kind switched then the selection clears', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(hexagon(container, 'Gower'));
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(screen.queryByRole('region', { name: /details/ })).not.toBeInTheDocument();
    await user.click(hexagon(container, 'Cardiff'));
    expect(screen.getByRole('region', { name: 'Cardiff details' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Close local authority details' })
    ).toBeInTheDocument();
  });

  test('given relative mode then the rankings show percentages', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    await user.click(screen.getByRole('tab', { name: 'Relative' }));

    expect(
      screen.getByText('Relative household income change by constituency')
    ).toBeInTheDocument();
    const gower = screen.getByRole('button', { name: 'Show details for Gower' });
    expect(within(gower).getByText('0.7%')).toBeInTheDocument();
  });

  test('given a Wales report without codes then the details name Wales from the region', async () => {
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT_NO_CODES} region={WALES_REGION} />, 'uk');

    // Without codes the hex map draws no hexagons, so choose the area from the rankings.
    await user.click(screen.getByRole('button', { name: 'Show details for Gower' }));

    const details = screen.getByRole('region', { name: 'Gower details' });
    expect(within(details).getByText('Wales')).toBeInTheDocument();
  });

  test('given the hex map then its logo has padding clear of the frame', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    expect(container.querySelector('img')!.parentElement!.style.padding).toBe('4px 8px');
  });
});

describe('UKLocalAreaMaps geographic map', () => {
  test('given a UK report then the geographic map is the default, not the hex map', async () => {
    // When
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // Then
    expect(screen.getByRole('tab', { name: 'Geographic', selected: true })).toBeInTheDocument();
    expect(await boundary(CLWYD_EAST_CODE)).toBeInTheDocument();
    expect(container.querySelector('[data-area-id]')).not.toBeInTheDocument();
  });

  test('given Hex grid chosen then the hex map replaces the geographic map', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await boundary(CLWYD_EAST_CODE);

    // When
    await showHexMap(user);

    // Then
    expect(hexagon(container, 'Clwyd East')).toBeInTheDocument();
    expect(screen.queryByTestId(`area-${CLWYD_EAST_CODE}`)).not.toBeInTheDocument();
  });

  test('given areas with codes then the hex map places them from the app’s layout, tiled', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await boundary(CLWYD_EAST_CODE);

    // When
    await showHexMap(user);

    // Then: each at its own layout position
    const hexagons = ['Clwyd East', 'Monmouthshire', 'Gower'].map((name) =>
      hexagon(container, name)
    );
    const firstVertices = new Set(hexagons.map((polygon) => vertices(polygon)[0].join(',')));
    expect(firstVertices.size).toBe(3);
    const points = vertices(hexagons[0]);
    // Tiled hexagons are pointy-topped: the top and bottom vertices share an x.
    expect(points[1][0]).toBeCloseTo(points[4][0], 5);
  });

  test('given areas without codes then the hex map draws none of them', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT_NO_CODES} />, 'uk');

    // When
    await showHexMap(user);

    // Then
    expect(container.querySelectorAll('[data-area-id]')).toHaveLength(0);
  });

  test('given one area without a code then the hex map draws the others, tiled', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(
      <UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT_GOWER_UNCODED} />,
      'uk'
    );
    await boundary(CLWYD_EAST_CODE);

    // When
    await showHexMap(user);

    // Then
    const drawn = [...container.querySelectorAll('[data-area-id]')];
    expect(drawn.map((polygon) => polygon.getAttribute('data-area-id'))).toEqual([
      'Clwyd East',
      'Monmouthshire',
    ]);
    const points = vertices(drawn[0]);
    // Tiled hexagons are pointy-topped: the top and bottom vertices share an x.
    expect(points[1][0]).toBeCloseTo(points[4][0], 5);
  });

  test('given one area without a code then no note says the hex map leaves it out', async () => {
    // Given
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT_GOWER_UNCODED} />, 'uk');
    await boundary(CLWYD_EAST_CODE);

    // When
    await showHexMap(user);

    // Then
    expect(screen.queryByText(HEX_MAP_OMISSION_NOTE_PATTERN)).not.toBeInTheDocument();
  });

  test('given a saved result with pre-2023 local authority codes then the hex map leaves those authorities out and draws the others, tiled', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(
      <UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_PRE_2023_LA} />,
      'uk'
    );
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // When
    await showHexMap(user);

    // Then
    const drawn = [...container.querySelectorAll('[data-area-id]')];
    expect(drawn.map((polygon) => polygon.getAttribute('data-area-id'))).toEqual([
      'Hartlepool',
      'Darlington',
    ]);
    expect(drawn.every(isPointyTopped)).toBe(true);
  });

  test('given a saved result with pre-2023 local authority codes then no note says the hex map leaves them out', async () => {
    // Given
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_PRE_2023_LA} />, 'uk');
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // When
    await showHexMap(user);

    // Then
    expect(screen.queryByText(HEX_MAP_OMISSION_NOTE_PATTERN)).not.toBeInTheDocument();
  });

  test('given the hex map chosen then switching the area kind keeps it', async () => {
    // Given
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // Then
    expect(hexagon(container, 'Cardiff')).toBeInTheDocument();
  });

  test('given the map type switched then no local area event is sent', async () => {
    // Given
    const user = userEvent.setup();
    const listener = vi.fn();
    onTestFinished(subscribeToEvents(listener));
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // When
    await showHexMap(user);
    await user.click(screen.getByRole('tab', { name: 'Geographic' }));

    // Then: as the US district map, whose toggle sends no event.
    expect(listener).not.toHaveBeenCalled();
  });

  test('given local authorities chosen then their boundaries show, joined by code', async () => {
    // Given
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));
    fireEvent.mouseEnter(await boundary(CARDIFF_CODE));

    // Then
    const tooltip = screen.getByRole('tooltip');
    expect(within(tooltip).getByText('Cardiff')).toBeInTheDocument();
    expect(within(tooltip).getByText('-£197')).toBeInTheDocument();
  });

  test('given an area clicked on the geographic map then its details show and it is outlined', async () => {
    // Given
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // When
    fireEvent.click(await boundary(GOWER_CODE));

    // Then
    const details = screen.getByRole('region', { name: 'Gower details' });
    expect(within(details).getByText('£237')).toBeInTheDocument();
    expect(await boundary(GOWER_CODE)).toHaveAttribute('data-selected', 'true');
  });

  test('given a ranked area clicked then the geographic map outlines it', async () => {
    // Given
    const user = userEvent.setup();
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await boundary(MONMOUTHSHIRE_CODE);

    // When
    await user.click(screen.getByRole('button', { name: 'Show details for Monmouthshire' }));

    // Then
    expect(await boundary(MONMOUTHSHIRE_CODE)).toHaveAttribute('data-selected', 'true');
  });

  test('given a breakdown that withheld an area then its boundary reads not reported', async () => {
    // Given
    render(
      <UKLocalAreaMaps
        output={UK_LOCAL_AREAS_OUTPUT}
        region={WALES_REGION}
        withheld={{
          constituency: SOME_WITHHELD_CONSTITUENCIES,
          local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES,
        }}
      />,
      'uk'
    );

    // When
    fireEvent.mouseEnter(await boundary(CARDIFF_EAST_CODE));

    // Then
    const tooltip = screen.getByRole('tooltip');
    expect(within(tooltip).getByText('Cardiff East')).toBeInTheDocument();
    expect(within(tooltip).getByText(NOT_REPORTED_TEXT)).toBeInTheDocument();
  });

  test('given a saved level beside a breakdown level then its boundary without a result reads no data, not withheld', async () => {
    // Given: constituencies saved, local authorities from the breakdown
    render(
      <UKLocalAreaMaps
        output={UK_LOCAL_AREAS_OUTPUT}
        region={WALES_REGION}
        withheld={{ local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES }}
      />,
      'uk'
    );

    // When
    fireEvent.mouseEnter(await boundary(CARDIFF_EAST_CODE));

    // Then
    expect(within(screen.getByRole('tooltip')).getByText('No data')).toBeInTheDocument();
  });

  test('given a breakdown level beside a saved one then its boundary without a result reads not reported', async () => {
    // Given: constituencies saved, local authorities from the breakdown, UK-wide
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps
        output={UK_LOCAL_AREAS_OUTPUT}
        region={UK_WIDE_REGION}
        withheld={{ local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES }}
      />,
      'uk'
    );
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // When: Hartlepool has no result
    fireEvent.mouseEnter(await boundary(HARTLEPOOL_CODE));

    // Then
    expect(within(screen.getByRole('tooltip')).getByText(NOT_REPORTED_TEXT)).toBeInTheDocument();
  });

  test('given a saved result without an area then its boundary reads no data, not withheld', async () => {
    // Given
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} region={WALES_REGION} />, 'uk');

    // When
    fireEvent.mouseEnter(await boundary(CARDIFF_EAST_CODE));

    // Then
    expect(within(screen.getByRole('tooltip')).getByText('No data')).toBeInTheDocument();
  });

  test('given an approximate area then its tooltip marks it and gives its 90% range', async () => {
    // Given
    render(
      <UKLocalAreaMaps
        output={
          {
            ...UK_LOCAL_AREAS_OUTPUT,
            constituency_impact: {
              by_constituency: {
                Gower: {
                  average_household_income_change: 120,
                  relative_household_income_change: 0.004,
                  average_household_income_change_lower: 40,
                  average_household_income_change_upper: 210,
                  code: GOWER_CODE,
                  disclosure_tier: 'approximate',
                },
              },
            },
          } as typeof UK_LOCAL_AREAS_OUTPUT
        }
        region={WALES_REGION}
      />,
      'uk'
    );

    // When
    fireEvent.mouseEnter(await boundary(GOWER_CODE));

    // Then
    const tooltip = screen.getByRole('tooltip');
    expect(within(tooltip).getByText('90% range £40 to £210')).toBeInTheDocument();
    expect(within(tooltip).getByText('Approximate estimate')).toBeInTheDocument();
  });

  test('given a Wales report then the geographic map draws only Welsh areas', async () => {
    // When
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} region={WALES_REGION} />, 'uk');

    // Then
    expect(await boundary(GOWER_CODE)).toBeInTheDocument();
    expect(screen.queryByTestId(`area-${ALDERSHOT_CODE}`)).not.toBeInTheDocument();
  });

  test('given a UK-wide report then the geographic map draws every nation', async () => {
    // When
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} region={UK_WIDE_REGION} />, 'uk');

    // Then
    expect(await boundary(ALDERSHOT_CODE)).toBeInTheDocument();
  });

  test('given absolute mode then the geographic legend reads in pounds', async () => {
    // When
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');

    // Then: the scale runs from the largest loss's size to the same gain.
    const legend = await screen.findByRole('img', { name: 'Color scale legend' });
    expect(within(legend).getByText('£355')).toBeInTheDocument();
    expect(within(legend).getByText('-£355')).toBeInTheDocument();
  });

  test('given the geographic map then it is the US district map’s height', async () => {
    // When
    render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await boundary(GOWER_CODE);

    // Then
    expect(
      screen.getByRole('img', { name: /constituency map/i }).closest('[style*="height: 460px"]')
    ).not.toBeNull();
  });
});

describe('UKLocalAreaMaps map controls and legend', () => {
  function legendTicks(container: HTMLElement): string[] {
    return [...container.querySelectorAll('svg text')].map((text) => text.textContent ?? '');
  }

  test('given absolute mode then the hex legend reads in pounds', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    const ticks = legendTicks(container);
    expect(ticks).toContain('£0');
    expect(ticks.every((tick) => tick.includes('£'))).toBe(true);
  });

  test('given relative mode then the hex legend reads in percentages', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(screen.getByRole('tab', { name: 'Relative' }));

    const ticks = legendTicks(container);
    expect(ticks).toContain('0.0%');
    expect(ticks).toContain('1.3%');
    expect(ticks.every((tick) => tick.endsWith('%'))).toBe(true);
  });

  test('given the map zoomed in then a hexagon click still shows its details', async () => {
    const user = userEvent.setup();
    const { container } = render(<UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} />, 'uk');
    await showHexMap(user);

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    await user.click(hexagon(container, 'Gower'));

    expect(screen.getByRole('region', { name: 'Gower details' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset view' })).toBeInTheDocument();
  });
});

describe('areaNation', () => {
  const area = {
    average_household_income_change: 0,
    relative_household_income_change: 0,
  };

  test('given ONS codes then each names its nation', () => {
    expect(areaNation({ ...area, code: 'E14001063' })).toBe('England');
    expect(areaNation({ ...area, code: 'W07000081' })).toBe('Wales');
    expect(areaNation({ ...area, code: 'S14000021' })).toBe('Scotland');
    expect(areaNation({ ...area, code: 'N06000001' })).toBe('Northern Ireland');
  });

  test('given no code then the region names the nation, and a UK-wide region names none', () => {
    expect(areaNation(area, WALES_REGION)).toBe('Wales');
    expect(areaNation(area, UK_WIDE_REGION)).toBeNull();
    expect(areaNation(area)).toBeNull();
  });
});

describe('ukAreaDetailFigures', () => {
  test('given a change that rounds to zero then it reads zero with no minus', () => {
    const figures = ukAreaDetailFigures({
      average_household_income_change: -0.4,
      relative_household_income_change: -0,
    });

    expect(figures.map((figure) => figure.value)).toEqual(['£0', '0.0%']);
  });
});

describe('UKLocalAreaMaps disclosure-controlled areas', () => {
  const breakdownOutput = {
    ...NATIONAL_OUTPUT_WITHOUT_AREAS,
    constituency_impact: NORMALIZED_BREAKDOWN.constituency_impact,
    local_authority_impact: NORMALIZED_BREAKDOWN.local_authority_impact,
  } as typeof NATIONAL_OUTPUT_WITHOUT_AREAS;
  const approximateConstituency =
    NORMALIZED_BREAKDOWN.constituency_impact.by_constituency['East Kilbride and Strathaven'];

  test('given withheld areas then each map says how many of its areas were not reported', async () => {
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps
        output={breakdownOutput}
        region={UK_WIDE_REGION}
        withheld={{
          constituency: SOME_WITHHELD_CONSTITUENCIES,
          local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES,
        }}
      />,
      'uk'
    );

    expect(screen.getByText(/^12 of 650 constituencies are not reported\./)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(screen.getByText(/^2 of 361 local authorities are not reported\./)).toBeInTheDocument();
  });

  test('given local authorities that cannot be counted then the map says why areas may be missing, with no count', async () => {
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps
        output={breakdownOutput}
        region={UK_WIDE_REGION}
        withheld={{ constituency: SOME_WITHHELD_CONSTITUENCIES, local_authority: null }}
      />,
      'uk'
    );

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(
      screen.getByText(/^Local authorities whose estimates fail the survey data’s disclosure rules/)
    ).toBeInTheDocument();
  });

  test('given every area withheld then the map says so with its count', () => {
    render(
      <UKLocalAreaMaps
        output={
          {
            ...breakdownOutput,
            constituency_impact: { by_constituency: {} },
          } as typeof breakdownOutput
        }
        region={UK_WIDE_REGION}
        withheld={{ constituency: ALL_WITHHELD_CONSTITUENCIES, local_authority: null }}
      />,
      'uk'
    );

    expect(screen.getByText(/^650 of 650 constituencies are not reported\./)).toBeInTheDocument();
  });

  test('given an approximate area then the map notes it and its details mark it with its 90% ranges', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <UKLocalAreaMaps output={breakdownOutput} region={UK_WIDE_REGION} />,
      'uk'
    );
    expect(screen.getByText(/^1 constituency is approximate:/)).toBeInTheDocument();
    await showHexMap(user);

    await user.click(hexagon(container, 'East Kilbride and Strathaven'));

    const details = screen.getByRole('region', { name: 'East Kilbride and Strathaven details' });
    expect(within(details).getByText('Approximate')).toBeInTheDocument();
    expect(within(details).getByText('£40 to £210')).toBeInTheDocument();
  });

  test('given an approximate area then its detail figures add the estimate tier and both 90% ranges', () => {
    const figures = ukAreaDetailFigures(approximateConstituency);

    expect(figures).toEqual([
      { label: 'Average household income change', value: '£120' },
      { label: 'Average household income change, 90% range', value: '£40 to £210' },
      { label: 'Relative household income change', value: '0.40%' },
      { label: 'Relative household income change, 90% range', value: '0.10% to 0.70%' },
      { label: 'Estimate', value: 'Approximate' },
    ]);
  });
});

describe('UKLocalAreaMaps missing levels', () => {
  test('given a level the result does not hold then the map shows the content given for it', async () => {
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps
        output={MOCK_UK_REPORT_OUTPUT_NO_LA_FIELD as any}
        missingLevelContent={<p>Compute these areas</p>}
      />,
      'uk'
    );
    expect(screen.queryByText('Compute these areas')).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(screen.getByText('Compute these areas')).toBeInTheDocument();
    expect(screen.queryByText('No local authority data available')).not.toBeInTheDocument();
  });

  test('given a level computed with no areas left then it says there is no data, not the content for a missing level', async () => {
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps
        output={{
          ...MOCK_UK_REPORT_OUTPUT_WITH_LA,
          local_authority_impact: { by_local_authority: {} },
        }}
        missingLevelContent={<p>Compute these areas</p>}
      />,
      'uk'
    );

    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    expect(screen.getByText('No local authority data available')).toBeInTheDocument();
    expect(screen.queryByText('Compute these areas')).not.toBeInTheDocument();
  });
});

describe('UKLocalAreaMaps withheld areas on the hex map', () => {
  const breakdownWithheld = {
    constituency: SOME_WITHHELD_CONSTITUENCIES,
    local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES,
  };
  const breakdownOutput = {
    ...NATIONAL_OUTPUT_WITHOUT_AREAS,
    constituency_impact: NORMALIZED_BREAKDOWN.constituency_impact,
    local_authority_impact: NORMALIZED_BREAKDOWN.local_authority_impact,
  } as typeof NATIONAL_OUTPUT_WITHOUT_AREAS;

  /** v3's local-area maps of `output`, with the hex grid chosen. */
  async function renderHexMap(props: Parameters<typeof UKLocalAreaMaps>[0]) {
    const user = userEvent.setup();
    const view = render(<UKLocalAreaMaps {...props} />, 'uk');
    await screen.findByRole('img', { name: MAP_LEGEND_NAME });
    await showHexMap(user);
    return { ...view, user };
  }

  test('given a Wales breakdown then the hex map draws every Welsh constituency, the withheld ones without a value', async () => {
    // When
    const { container } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    // Then: three with results, and Wales's other 29 withheld
    expect(container.querySelectorAll('[data-area-id]')).toHaveLength(3);
    expect(withheldHexagons(container).length).toBe(WELSH_CONSTITUENCY_COUNT - 3);
    expect(withheldHexagon(container, CARDIFF_EAST_CODE)).toBeInTheDocument();
  });

  test('given a Wales breakdown then the local authority hex map draws every Welsh local authority', async () => {
    // Given
    const { container, user } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // Then: Cardiff and Powys with results, and Wales's other 20 withheld
    expect(container.querySelectorAll('[data-area-id]')).toHaveLength(2);
    expect(withheldHexagons(container).length).toBe(WELSH_LOCAL_AUTHORITY_COUNT - 2);
    expect(withheldHexagon(container, SWANSEA_CODE)).toBeInTheDocument();
  });

  test('given a UK-wide breakdown then the hex maps draw all 650 constituencies and 361 local authorities', async () => {
    // Given: one constituency and one local authority with results
    const { container, user } = await renderHexMap({
      output: breakdownOutput,
      region: UK_WIDE_REGION,
      withheld: breakdownWithheld,
    });

    // Then
    expect(container.querySelectorAll('svg polygon').length).toBe(EXPECTED_CONSTITUENCY_COUNT);
    expect(withheldHexagons(container).length).toBe(EXPECTED_CONSTITUENCY_COUNT - 1);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // Then
    expect(container.querySelectorAll('svg polygon').length).toBe(EXPECTED_LOCAL_AUTHORITY_COUNT);
    expect(withheldHexagons(container).length).toBe(EXPECTED_LOCAL_AUTHORITY_COUNT - 1);
  });

  test('given a withheld hexagon hovered then its tooltip names it and reads not reported', async () => {
    // Given
    const { container, user } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    // When
    await user.hover(withheldHexagon(container, CARDIFF_EAST_CODE)!);

    // Then
    expect(screen.getByText(`${CARDIFF_EAST_NAME}: ${NOT_REPORTED_TEXT}`)).toBeInTheDocument();
  });

  test('given a withheld local authority hovered then its tooltip names it and reads not reported', async () => {
    // Given
    const { container, user } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // When
    await user.hover(withheldHexagon(container, SWANSEA_CODE)!);

    // Then
    expect(screen.getByText(`${SWANSEA_NAME}: ${NOT_REPORTED_TEXT}`)).toBeInTheDocument();
  });

  test('given withheld areas then the rankings list only the areas with results', async () => {
    // When
    const { container } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    // Then
    expect(withheldHexagons(container).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: /^Show details for / })).toHaveLength(3);
    expect(
      screen.queryByRole('button', { name: `Show details for ${CARDIFF_EAST_NAME}` })
    ).not.toBeInTheDocument();
  });

  test('given a withheld hexagon clicked then no details show', async () => {
    // Given
    const { container, user } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    const cardiffEast = withheldHexagon(container, CARDIFF_EAST_CODE);
    expect(cardiffEast).toBeInTheDocument();

    // When
    await user.click(cardiffEast!);

    // Then
    expect(screen.queryByRole('region', { name: /details$/ })).not.toBeInTheDocument();
  });

  test('given a saved result then the hex map draws only its areas, with no withheld ones', async () => {
    // When
    const { container } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
    });

    // Then
    expect(container.querySelectorAll('svg polygon')).toHaveLength(3);
    expect(withheldHexagons(container).length).toBe(0);
  });

  test('given a breakdown of a saved level and a computed one then only the computed level draws withheld areas', async () => {
    // Given: constituencies saved, local authorities from the breakdown
    const { container, user } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT,
      region: WALES_REGION,
      withheld: { local_authority: SOME_WITHHELD_LOCAL_AUTHORITIES },
    });

    // Then
    expect(withheldHexagons(container).length).toBe(0);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // Then
    expect(withheldHexagons(container).length).toBe(WELSH_LOCAL_AUTHORITY_COUNT - 2);
  });

  test('given a breakdown area without a code then the hex map leaves it off, draws the others tiled, and draws no withheld areas', async () => {
    // When
    const { container } = await renderHexMap({
      output: UK_LOCAL_AREAS_OUTPUT_GOWER_UNCODED,
      region: WALES_REGION,
      withheld: breakdownWithheld,
    });

    // Then: Gower might be any of the Welsh constituencies the result lacks, so none reads as withheld
    const drawn = [...container.querySelectorAll('[data-area-id]')];
    expect(drawn.map((polygon) => polygon.getAttribute('data-area-id'))).toEqual([
      'Clwyd East',
      'Monmouthshire',
    ]);
    expect(drawn.every(isPointyTopped)).toBe(true);
    expect(withheldHexagons(container).length).toBe(0);
  });
});

describe('UKLocalAreaMaps areas a breakdown lists as withheld', () => {
  const listedWithheld = {
    constituency: WALES_LISTED_WITHHELD_CONSTITUENCIES,
    local_authority: WALES_LISTED_WITHHELD_LOCAL_AUTHORITIES,
  };

  /** v3's local-area maps of the Welsh fixture, with the hex grid chosen. */
  async function renderHexMap(withheld: UKBreakdownWithheldAreas) {
    const user = userEvent.setup();
    const view = render(
      <UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} region={WALES_REGION} withheld={withheld} />,
      'uk'
    );
    await screen.findByRole('img', { name: MAP_LEGEND_NAME });
    await showHexMap(user);
    return { ...view, user };
  }

  test('given a breakdown’s list then the hex map hatches only the listed constituencies', async () => {
    // When
    const { container } = await renderHexMap(listedWithheld);

    // Then
    expect(hatchedAreaCodes(container)).toEqual(LISTED_WITHHELD_WELSH_CONSTITUENCY_CODES);
  });

  test('given a breakdown’s list then a constituency it leaves out but does not list reads no data', async () => {
    // Given
    const { container, user } = await renderHexMap(listedWithheld);

    // When
    await user.hover(noDataHexagon(container, CARDIFF_NORTH_CODE)!);

    // Then
    expect(noDataHexagons(container)).toHaveLength(
      WELSH_CONSTITUENCY_COUNT - 3 - LISTED_WITHHELD_WELSH_CONSTITUENCY_CODES.length
    );
    expect(screen.getByText(`${CARDIFF_NORTH_NAME}: ${NO_DATA_TEXT}`)).toBeInTheDocument();
  });

  test('given a no-data hexagon clicked then no details show, and the rankings list only the areas with results', async () => {
    // Given
    const { container, user } = await renderHexMap(listedWithheld);
    const cardiffNorth = noDataHexagon(container, CARDIFF_NORTH_CODE);
    expect(cardiffNorth).toBeInTheDocument();

    // When
    await user.click(cardiffNorth!);

    // Then
    expect(screen.queryByRole('region', { name: /details$/ })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Show details for / })).toHaveLength(3);
    expect(
      screen.queryByRole('button', { name: `Show details for ${CARDIFF_NORTH_NAME}` })
    ).not.toBeInTheDocument();
  });

  test('given a breakdown’s list then the local authority hex map hatches only the listed local authorities, and the others read no data', async () => {
    // Given
    const { container, user } = await renderHexMap(listedWithheld);

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));

    // Then
    expect(hatchedAreaCodes(container)).toEqual(LISTED_WITHHELD_WELSH_LOCAL_AUTHORITY_CODES);
    expect(noDataHexagon(container, NEWPORT_CODE)).toBeInTheDocument();
    expect(noDataHexagons(container)).toHaveLength(
      WELSH_LOCAL_AUTHORITY_COUNT - 2 - LISTED_WITHHELD_WELSH_LOCAL_AUTHORITY_CODES.length
    );
  });

  test('given an empty list then the hex map hatches nothing and every absent constituency reads no data', async () => {
    // When
    const { container } = await renderHexMap({
      constituency: WALES_EMPTY_LIST_WITHHELD_CONSTITUENCIES,
    });

    // Then
    expect(hatchedAreaCodes(container)).toEqual([]);
    expect(noDataHexagons(container)).toHaveLength(WELSH_CONSTITUENCY_COUNT - 3);
  });

  test('given no list then every absent constituency is hatched, as before, and none reads no data', async () => {
    // When
    const { container } = await renderHexMap({ constituency: SOME_WITHHELD_CONSTITUENCIES });

    // Then
    expect(hatchedAreaCodes(container)).toHaveLength(WELSH_CONSTITUENCY_COUNT - 3);
    expect(noDataHexagons(container)).toHaveLength(0);
  });
});

describe('UKLocalAreaMaps geographic map with a breakdown’s list of withheld codes', () => {
  /** v3's local-area maps of the Welsh fixture, on the geographic map. */
  async function renderGeographicMap(withheld: UKBreakdownWithheldAreas) {
    const user = userEvent.setup();
    render(
      <UKLocalAreaMaps output={UK_LOCAL_AREAS_OUTPUT} region={WALES_REGION} withheld={withheld} />,
      'uk'
    );
    await screen.findByRole('img', { name: MAP_LEGEND_NAME });
    return { user };
  }

  test('given a breakdown’s list then only the listed boundaries read not reported, and the others without a result no data', async () => {
    // When
    await renderGeographicMap({ constituency: WALES_LISTED_WITHHELD_CONSTITUENCIES });

    // Then
    expect(boundariesReading(NOT_REPORTED_TEXT)).toEqual(LISTED_WITHHELD_WELSH_CONSTITUENCY_CODES);
    expect(boundariesReading(NO_DATA_TEXT)).toEqual([CARDIFF_NORTH_CODE]);
  });

  test('given a breakdown’s list then the local authority map reads not reported only for the listed ones', async () => {
    // Given
    const { user } = await renderGeographicMap({
      local_authority: WALES_LISTED_WITHHELD_LOCAL_AUTHORITIES,
    });

    // When
    await user.click(screen.getByRole('tab', { name: 'Local authorities' }));
    await screen.findByTestId(`area-${NEWPORT_CODE}`);

    // Then
    expect(boundariesReading(NOT_REPORTED_TEXT)).toEqual(
      LISTED_WITHHELD_WELSH_LOCAL_AUTHORITY_CODES
    );
    expect(boundariesReading(NO_DATA_TEXT)).toEqual([NEWPORT_CODE]);
  });

  test('given an empty list then every boundary without a result reads no data', async () => {
    // When
    await renderGeographicMap({ constituency: WALES_EMPTY_LIST_WITHHELD_CONSTITUENCIES });

    // Then
    expect(boundariesReading(NOT_REPORTED_TEXT)).toEqual([]);
    expect(boundariesReading(NO_DATA_TEXT)).toHaveLength(3);
  });

  test('given no list then every boundary without a result reads not reported, as before', async () => {
    // When
    await renderGeographicMap({ constituency: SOME_WITHHELD_CONSTITUENCIES });

    // Then
    expect(boundariesReading(NOT_REPORTED_TEXT)).toHaveLength(3);
    expect(boundariesReading(NO_DATA_TEXT)).toEqual([]);
  });
});

describe('UKLocalAreaMaps shared from a report', () => {
  const report = v2EconomyReport({ country_id: 'uk', region_code: 'uk' });

  test('given the switches moved then "Share" posts the map as it is set', async () => {
    // Given
    const { container } = render(
      <InSharedReport report={report}>
        <UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />
      </InSharedReport>,
      'uk'
    );

    // When
    await userEvent.click(screen.getByRole('tab', { name: 'Local authorities' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Hex grid' }));
    await userEvent.click(screen.getByRole('tab', { name: 'Relative' }));

    // Then
    expect(await chartSharedBy(container)).toBe('local_areas_map.local-authorities.hex.relative');
  });

  test('given the map\'s buttons then "Share" comes first, as on the chart cards', () => {
    // When
    render(
      <InSharedReport report={report}>
        <UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />
      </InSharedReport>,
      'uk'
    );

    // Then
    const share = screen.getByRole('button', { name: 'Share' });
    const download = screen.getByRole('button', { name: 'Download map' });
    expect(share.compareDocumentPosition(download)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test("given a link to the map then its switches are the link's", () => {
    // When
    render(
      <InSharedReport
        report={report}
        search="?tab=districts&chart=local_areas_map.local-authorities.hex.relative"
      >
        <UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />
      </InSharedReport>,
      'uk'
    );

    // Then
    ['Local authorities', 'Hex grid', 'Relative'].forEach((name) =>
      expect(screen.getByRole('tab', { name })).toHaveAttribute('aria-selected', 'true')
    );
  });

  test("given a link's picture then it is the map alone", () => {
    // When
    render(
      <InSharedReport report={report} search="?chart=local_areas_map.constituencies.hex.absolute">
        <InPicture>
          <UKLocalAreaMaps output={MOCK_UK_REPORT_OUTPUT_WITH_LA} />
        </InPicture>
      </InSharedReport>,
      'uk'
    );

    // Then
    expect(screen.getByRole('heading', { name: 'A chart: as it is set' })).toBeInTheDocument();
    expect(screen.queryByRole('tab')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Biggest gains/)).not.toBeInTheDocument();
  });
});
