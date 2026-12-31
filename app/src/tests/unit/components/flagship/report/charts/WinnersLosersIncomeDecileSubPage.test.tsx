import React from 'react';
import { render, screen } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ColumnWidthContext } from '@/components/article/columnWidth';
import { WINNERS_LOSERS_COLORS } from '@/components/flagship/report/charts/distributionalChartUtils';
import WinnersLosersIncomeDecileSubPage, {
  WinnersLosersTooltip,
} from '@/components/flagship/report/charts/WinnersLosersIncomeDecileSubPage';
import { columnOfWidth } from '@/tests/fixtures/components/article/columnWidthMocks';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';
import { downloadChartAsSvg } from '@/utils/chartUtils';

const PAYLOAD = [{ dataKey: 'Gain less than 5%', value: 0.141, fill: '#319795' }];
/** The card's plot width at desktop, and a chart's height before its box clips it. */
const CHART_WIDTH = 546;
const CHART_HEIGHT = 153;

vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: vi.fn(() => 'us') }));

// jsdom has no layout: each chart draws at a fixed size, and its box clips it.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) =>
      React.cloneElement(children, { width: CHART_WIDTH, height: CHART_HEIGHT } as any),
  };
});

/** An element's size: its own width and height, clipped by every box around it with a fixed height. */
function layoutRect(this: Element): DOMRect {
  const own = (name: 'width' | 'height') => {
    const attribute = Number.parseFloat(this.getAttribute(name) ?? '');
    const style = Number.parseFloat((this as HTMLElement).style?.[name] ?? '');
    return Number.isFinite(attribute) ? attribute : Number.isFinite(style) ? style : 0;
  };
  let height = own('height');
  for (let box = this.parentElement; box; box = box.parentElement) {
    if (/^\d+(\.\d+)?px$/.test(box.style.height)) {
      height = Math.min(height, Number.parseFloat(box.style.height));
    }
  }
  const width = own('width');
  return { x: 0, y: 0, left: 0, top: 0, right: width, bottom: height, width, height } as DOMRect;
}

/** The SVG file the card's download makes from the rendered chart. */
async function exportedSvg(container: HTMLElement): Promise<Document> {
  let blob: Blob | undefined;
  // jsdom has no object URLs: the file is caught as it is handed over.
  Object.assign(URL, {
    createObjectURL: (value: Blob) => {
      blob = value;
      return 'blob:chart';
    },
    revokeObjectURL: () => undefined,
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  downloadChartAsSvg(container, { title: 'Winners and losers', filename: 'winners.svg' });
  expect(blob).toBeDefined();
  const text = await new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob!);
  });
  return new DOMParser().parseFromString(text, 'image/svg+xml');
}

describe('WinnersLosersTooltip', () => {
  test('given the All row then it names everyone the shares count: people', () => {
    render(<WinnersLosersTooltip active payload={PAYLOAD} label="All" />);

    expect(screen.getByText('All people')).toBeInTheDocument();
    expect(screen.queryByText('All households')).not.toBeInTheDocument();
  });

  test('given a decile row then it names the decile', () => {
    render(<WinnersLosersTooltip active payload={PAYLOAD} label="3" />);

    expect(screen.getByText('Decile 3')).toBeInTheDocument();
  });
});

describe('WinnersLosersIncomeDecileSubPage with compared runs', () => {
  test('given compared runs then each row draws one stacked bar per run, the oldest palest', () => {
    // Given: two runs of the report, oldest first
    const comparedRuns = [
      { key: 'October 29, 2026 · policyengine.py v. 4.18.11', output: REPORT_4332_OUTPUT },
      { key: 'November 26, 2026 · policyengine.py v. 4.20.0', output: REPORT_4332_OUTPUT },
    ];

    // When
    const { container } = render(
      <WinnersLosersIncomeDecileSubPage
        output={REPORT_4332_OUTPUT}
        comparedRuns={comparedRuns}
        compact
        fillHeight
      />
    );

    // Then: the All chart, then the deciles' chart, each with a "No change" bar for each run
    const [allChart, decileChart] = Array.from(container.querySelectorAll('.recharts-wrapper'));
    const noChangeOpacities = (chart: Element) =>
      Array.from(chart.querySelectorAll('path.recharts-rectangle'))
        .filter((bar) => bar.getAttribute('fill') === WINNERS_LOSERS_COLORS['No change'])
        .map((bar) => Number(bar.getAttribute('fill-opacity') ?? 1));
    expect(noChangeOpacities(allChart)).toEqual([0.25, 1]);
    const decileOpacities = noChangeOpacities(decileChart);
    expect(decileOpacities).toHaveLength(20);
    expect(decileOpacities.slice(0, 4)).toEqual([0.25, 1, 0.25, 1]);
    expect(
      Array.from(screen.getByRole('list', { name: 'Versions' }).querySelectorAll('li')).map(
        (item) => item.textContent
      )
    ).toEqual(comparedRuns.map((run) => run.key));
  });
});

describe('WinnersLosersIncomeDecileSubPage download', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(layoutRect);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('given the compact card then the SVG keeps the All row and the legend', async () => {
    // Given: the card's compact chart, its All row 28px tall.
    const { container } = render(
      <WinnersLosersIncomeDecileSubPage output={REPORT_4332_OUTPUT} compact fillHeight />
    );

    // When
    const svg = await exportedSvg(container);

    // Then
    const texts = Array.from(svg.querySelectorAll('text')).map((text) => text.textContent);
    expect(texts).toContain('All');
    expect(texts).toEqual(
      expect.arrayContaining([
        'Gain more than 5%',
        'Gain less than 5%',
        'No change',
        'Loss less than 5%',
        'Loss more than 5%',
      ])
    );
  });
});

/** Where each of the key's entries sits, from its group's translate(x, y). */
function keyPlaces() {
  return [...screen.getByLabelText('Legend').querySelectorAll('g')].map((entry) => {
    const [, x, y] = /translate\(([\d.]+),\s*([\d.]+)\)/.exec(entry.getAttribute('transform')!)!;
    return { name: entry.textContent, x: Number(x), y: Number(y) };
  });
}

describe('WinnersLosersIncomeDecileSubPage on a phone', () => {
  beforeEach(() => {
    mockScreenWidth(SCREEN_WIDTHS.PHONE);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('given a phone then the key is two columns, gains then losses (audit 52, visual review)', () => {
    // When
    render(<WinnersLosersIncomeDecileSubPage output={REPORT_4332_OUTPUT} />);

    // Then: the gains and no change down the first column, the losses down the second
    const places = keyPlaces();
    expect(places.map((place) => place.name)).toEqual([
      'Gain more than 5%',
      'Gain less than 5%',
      'No change',
      'Loss less than 5%',
      'Loss more than 5%',
    ]);
    expect(places.slice(0, 3).map((place) => place.x)).toEqual([0, 0, 0]);
    expect(places[3].x).toBeGreaterThan(0);
    expect(places[4].x).toBe(places[3].x);
    expect([places[3].y, places[4].y]).toEqual([places[0].y, places[1].y]);
  });

  test('given a wide screen then the key is one column', () => {
    // Given
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);

    // When
    render(<WinnersLosersIncomeDecileSubPage output={REPORT_4332_OUTPUT} />);

    // Then
    expect(new Set(keyPlaces().map((place) => place.x))).toEqual(new Set([0]));
  });

  test.each([
    ['its card', true],
    ['its own page', false],
  ])('given %s then the key sits under the chart', (_place, fillHeight) => {
    // When
    render(
      <WinnersLosersIncomeDecileSubPage output={REPORT_4332_OUTPUT} fillHeight={fillHeight} />
    );

    // Then: under a phone's width, of the window or of the column the page is drawn in
    const key = screen.getByLabelText('Legend').parentElement!;
    expect(key).toHaveClass(
      'tw:max-sm:px-0',
      'tw:max-sm:pt-sm',
      'tw:@max-[48rem]/article:px-0',
      'tw:@max-[48rem]/article:pt-sm'
    );
    expect(key.parentElement).toHaveClass(
      'tw:flex',
      'tw:max-sm:flex-col',
      'tw:@max-[48rem]/article:flex-col'
    );
  });

  test("given a column as narrow as a phone's in a desktop window, as in the publish page's preview, then the key is two columns", () => {
    // Given
    mockScreenWidth(SCREEN_WIDTHS.DESKTOP);

    // When
    render(
      <ColumnWidthContext.Provider value={columnOfWidth(516)}>
        <WinnersLosersIncomeDecileSubPage output={REPORT_4332_OUTPUT} />
      </ColumnWidthContext.Provider>
    );

    // Then
    expect(new Set(keyPlaces().map((place) => place.x)).size).toBe(2);
  });
});
