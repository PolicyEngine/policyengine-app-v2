import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import RunComparisonBarChart, {
  type RunComparisonBarChartProps,
} from '@/components/flagship/report/charts/RunComparisonBarChart';
import { colors } from '@/designTokens/colors';

const size = vi.hoisted(() => ({ width: 700, height: 260 }));

vi.mock('@/hooks/useCurrentCountry', () => ({ useCurrentCountry: vi.fn(() => 'us') }));

// jsdom has no layout, so the container hands the chart a fixed size; bars
// draw at once, since Recharts shows bar labels only once bars stop growing.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    Bar: (props: React.ComponentProps<typeof actual.Bar>) => (
      <actual.Bar {...props} isAnimationActive={false} />
    ),
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) => (
      <div style={{ width: size.width, height: size.height }}>
        {React.cloneElement(children, { width: size.width, height: size.height } as any)}
      </div>
    ),
  };
});

/** Labels show once the chart has measured its plot. */
const LABELS_SHOWN = { timeout: 3000 };

const CATEGORIES = ['Children', 'Adults', 'All'];
const RUN_KEYS = [
  'October 29, 2026 · policyengine.py v. 4.18.11',
  'November 12, 2026 · policyengine.py v. 4.19.0',
  'November 26, 2026 · policyengine.py v. 4.20.0',
  'December 3, 2026 · policyengine.py v. 4.21.0',
  'December 16, 2026 · policyengine.py v. 4.22.0',
];
/** Each run's changes, oldest first: the later runs' a little larger. */
const RUN_CHANGES = [
  [-0.05, -0.02, -0.03],
  [-0.06, -0.025, -0.035],
  [-0.07, -0.03, -0.04],
  [-0.08, -0.035, -0.045],
  [-0.09, -0.04, -0.05],
];

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function chartProperties(runCount: number): RunComparisonBarChartProps {
  return {
    categories: CATEGORIES,
    runs: RUN_CHANGES.slice(0, runCount).map((changes, index) => ({
      key: RUN_KEYS[index],
      bars: changes.map((value) => ({ value, label: percent(value) })),
    })),
    fill: (value) => (value < 0 ? colors.primary[500] : colors.gray[600]),
    formatTick: (value) => percent(value),
    axisTitles: ['Poverty change (%)', 'Change (%)'],
    zeroLine: true,
  };
}

/** Each run's bars, oldest first: its opacity and its fill. */
const barsByRun = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.recharts-bar')).map((bar) =>
    Array.from(bar.querySelectorAll('path.recharts-rectangle')).map((rectangle) => ({
      fill: rectangle.getAttribute('fill'),
      opacity: Number(rectangle.getAttribute('fill-opacity') ?? 1),
    }))
  );

const valueLabels = (container: HTMLElement) =>
  Array.from(container.querySelectorAll('.recharts-label-list text')).map(
    (label) => label.textContent
  );

/**
 * Moves the pointer over the first category's bars. jsdom lays nothing out,
 * so the chart's box is given the size the chart draws at, from which
 * Recharts places the pointer.
 */
function hoverFirstCategory(container: HTMLElement) {
  const wrapper = container.querySelector('.recharts-wrapper') as HTMLElement;
  vi.spyOn(wrapper, 'getBoundingClientRect').mockReturnValue({
    x: 0,
    y: 0,
    left: 0,
    top: 0,
    right: size.width,
    bottom: size.height,
    width: size.width,
    height: size.height,
    toJSON: () => ({}),
  });
  Object.defineProperty(wrapper, 'offsetWidth', { configurable: true, value: size.width });
  Object.defineProperty(wrapper, 'offsetHeight', { configurable: true, value: size.height });
  const firstBar = container.querySelector('.recharts-bar path.recharts-rectangle')!;
  const x = Number(firstBar.getAttribute('x')) + Number(firstBar.getAttribute('width')) / 2;
  fireEvent.mouseMove(wrapper, { clientX: x, clientY: size.height / 2 });
}

describe('RunComparisonBarChart', () => {
  test('given three runs then each category has three bars, the oldest palest, each with its value', async () => {
    // When
    const { container } = render(<RunComparisonBarChart {...chartProperties(3)} />);

    // Then
    await screen.findByText('-7.0%', undefined, LABELS_SHOWN);
    const bars = barsByRun(container);
    expect(bars).toHaveLength(3);
    expect(bars.map((run) => run.length)).toEqual([3, 3, 3]);
    expect(bars.map((run) => run[0].opacity)).toEqual([0.25, 0.625, 1]);
    expect(bars.flat().every((bar) => bar.fill === colors.primary[500])).toBe(true);
    expect([...valueLabels(container)].sort()).toEqual(
      RUN_CHANGES.slice(0, 3).flat().map(percent).sort()
    );
    const key = screen.getByRole('list', { name: 'Versions' });
    expect(
      within(key)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(RUN_KEYS.slice(0, 3));
  });

  test('given five runs then only the newest bar of each category has its value', async () => {
    // When
    const { container } = render(<RunComparisonBarChart {...chartProperties(5)} />);

    // Then
    await screen.findByText('-9.0%', undefined, LABELS_SHOWN);
    expect(barsByRun(container).map((run) => run.length)).toEqual([3, 3, 3, 3, 3]);
    expect([...valueLabels(container)].sort()).toEqual(['-4.0%', '-5.0%', '-9.0%']);
  });

  test("given a category hovered then the tooltip lists every run's value", async () => {
    // Given
    const { container } = render(<RunComparisonBarChart {...chartProperties(3)} />);
    await screen.findByText('-7.0%', undefined, LABELS_SHOWN);

    // When: the pointer over the first category's bars
    hoverFirstCategory(container);

    // Then
    const tooltip = await waitFor(() => {
      const shown = container.querySelector('.recharts-tooltip-wrapper');
      expect(shown).toHaveTextContent('Children');
      return shown as HTMLElement;
    });
    expect(Array.from(tooltip.querySelectorAll('li')).map((line) => line.textContent)).toEqual([
      `${RUN_KEYS[0]}: -5.0%`,
      `${RUN_KEYS[1]}: -6.0%`,
      `${RUN_KEYS[2]}: -7.0%`,
    ]);
  });

  test("given one run then each category has one solid bar with its value, its chart's hover text and no key", async () => {
    // Given
    const properties = chartProperties(1);

    // When
    const { container } = render(
      <RunComparisonBarChart
        {...properties}
        hoverTexts={CATEGORIES.map((name) => `This reform would lower poverty among ${name}`)}
      />
    );

    // Then
    await screen.findByText('-5.0%', undefined, LABELS_SHOWN);
    expect(barsByRun(container)).toEqual([
      [
        { fill: colors.primary[500], opacity: 1 },
        { fill: colors.primary[500], opacity: 1 },
        { fill: colors.primary[500], opacity: 1 },
      ],
    ]);
    expect(valueLabels(container)).toEqual(['-5.0%', '-2.0%', '-3.0%']);
    expect(screen.queryByRole('list', { name: 'Versions' })).not.toBeInTheDocument();

    // When: the pointer over the first category's bar
    hoverFirstCategory(container);

    // Then: the chart's own hover text
    await waitFor(() =>
      expect(container.querySelector('.recharts-tooltip-wrapper')).toHaveTextContent(
        'This reform would lower poverty among Children'
      )
    );
  });
});
