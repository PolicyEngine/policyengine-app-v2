import { act, fireEvent, render, screen, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { DistrictChoroplethMap } from '@/components/flagship/report/DistrictChoroplethMap';
import {
  MOCK_DISTRICT_CHOROPLETH_DATA,
  MOCK_GEOJSON_FEATURE_COLLECTION,
} from '@/tests/fixtures/components/visualization/usDistrictChoroplethMapMocks';
import { InPicture } from '@/tests/fixtures/contexts/sharedChartMocks';

const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('DistrictChoroplethMap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(MOCK_GEOJSON_FEATURE_COLLECTION),
    });
  });

  test("given boundaries that fail to load then the map's message is an alert, so no picture is taken of it", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 503 });

    render(
      <InPicture>
        <DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />
      </InPicture>
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Failed to load geo data: 503');
  });

  test('given a trackpad pinch then the map zooms and reset restores the initial view', async () => {
    const { container } = render(<DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />);
    await screen.findByRole('button', { name: 'Zoom in' });
    // Let the zoomable group apply its initial centering before capturing it.
    await act(async () => {});
    const group = container.querySelector('.rsm-zoomable-group')!;
    const initialTransform = group.getAttribute('transform');
    fireEvent.wheel(group, { deltaY: -50, ctrlKey: true, clientX: 400, clientY: 200 });
    await waitFor(() => expect(group.getAttribute('transform')).not.toBe(initialTransform));
    // d3 ends a wheel gesture after 150 ms of inactivity.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reset view' }));
    await waitFor(() => expect(group.getAttribute('transform')).toBe(initialTransform));
  });

  test('given the map then no district is a tab stop', async () => {
    // Given
    const { container } = render(<DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />);

    // When
    await waitFor(() => expect(container.querySelectorAll('path.rsm-geography').length).toBe(4));

    // Then: 437 unnamed stops would sit between the zoom buttons and the lists.
    expect(container.querySelectorAll('path.rsm-geography:not([tabindex="-1"])')).toHaveLength(0);
  });

  test('given the map then screen readers hear one named image', async () => {
    // Given
    render(<DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />);

    // Then
    expect(
      await screen.findByRole('img', { name: /congressional district map/i })
    ).toBeInTheDocument();
  });

  test('given a phone then the zoom buttons and Reset view keep their size on wider screens (visual review)', async () => {
    // When
    render(<DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />);

    // Then: the shell's 40px phone minimum does not apply to them
    const zoomIn = await screen.findByRole('button', { name: 'Zoom in' });
    const controls = zoomIn.parentElement!;
    expect(controls).toContainElement(screen.getByRole('button', { name: 'Reset view' }));
    expect(controls).toHaveClass(
      'tw:max-sm:[&_[data-slot=button]]:min-h-0!',
      'tw:max-sm:[&_[data-slot=button]]:min-w-0!'
    );
  });

  test('given zoom buttons then zooming in and out changes the view', async () => {
    const { container } = render(<DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} />);
    const zoomIn = await screen.findByRole('button', { name: 'Zoom in' });
    await act(async () => {});
    const group = container.querySelector('.rsm-zoomable-group')!;
    const initialTransform = group.getAttribute('transform');
    fireEvent.click(zoomIn);
    await waitFor(() => expect(group.getAttribute('transform')).not.toBe(initialTransform));
    fireEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    await waitFor(() => expect(group.getAttribute('transform')).toBe(initialTransform));
  });

  test('given a click handler then clicking a district passes its ID', async () => {
    // Given
    const onDistrictClick = vi.fn();
    render(
      <DistrictChoroplethMap
        data={MOCK_DISTRICT_CHOROPLETH_DATA.slice(0, 3)}
        onDistrictClick={onDistrictClick}
      />
    );

    // When
    fireEvent.click(await screen.findByTestId('district-CA-12'));
    // Texas has no data, so it takes no click.
    fireEvent.click(screen.getByTestId('district-TX-23'));

    // Then
    expect(onDistrictClick).toHaveBeenCalledTimes(1);
    expect(onDistrictClick).toHaveBeenCalledWith('CA-12');
  });

  test('given a selected district then it alone is outlined and drawn last', async () => {
    // Given
    const { container } = render(
      <DistrictChoroplethMap data={MOCK_DISTRICT_CHOROPLETH_DATA} selectedDistrict="AL-01" />
    );

    // When
    const selected = await screen.findByTestId('district-AL-01');

    // Then
    expect(selected).toHaveAttribute('data-selected', 'true');
    expect(selected).toHaveAttribute('stroke-width', '1.5');
    // The same width on screen at any zoom, a state's close view too.
    expect(selected).toHaveAttribute('vector-effect', 'non-scaling-stroke');
    expect(container.querySelectorAll('[data-selected]')).toHaveLength(1);
    const paths = container.querySelectorAll('path.rsm-geography');
    expect(paths[paths.length - 1]).toBe(selected);
  });

  test.each(['geographic', 'hex'] as const)(
    "given a link's picture of one state then all of the state is in the %s map, and fills its height",
    async (visualizationType) => {
      const height = 310;
      const [west, east, south, north] = [-114, -109, 37, 42];
      const state = {
        type: 'Feature',
        id: 'UT-01',
        properties: { DISTRICT_ID: 'UT-01' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [west, north],
              [east, north],
              [east, south],
              [west, south],
              [west, north],
            ],
          ],
        },
      };
      mockFetch.mockResolvedValue({
        ok: true,
        json: () =>
          Promise.resolve({
            type: 'FeatureCollection',
            features: [...MOCK_GEOJSON_FEATURE_COLLECTION.features, state],
          }),
      });

      const { container } = render(
        <InPicture>
          <DistrictChoroplethMap
            data={[{ geoId: 'UT-01', label: "Utah's 1st", value: 100 }]}
            geoDataPath={`/one-state-${visualizationType}.geojson`}
            focusState="ut"
            visualizationType={visualizationType}
            config={{ height }}
          />
        </InPicture>
      );
      await waitFor(() => expect(container.querySelectorAll('path.rsm-geography')).toHaveLength(1));

      const shape = container.querySelector('path.rsm-geography')!;
      const numbersIn = (text: string | null) => (text?.match(/-?[\d.]+/g) ?? []).map(Number);
      const [left, top, scale] = numbersIn(
        shape.closest('g[transform]')!.getAttribute('transform')
      );
      const corners = numbersIn(shape.getAttribute('d'));
      const across = corners.filter((_, index) => index % 2 === 0).map((x) => left + scale * x);
      const down = corners.filter((_, index) => index % 2 === 1).map((y) => top + scale * y);
      expect(Math.min(...across)).toBeGreaterThan(0);
      expect(Math.max(...across)).toBeLessThan(800);
      expect(Math.min(...down)).toBeGreaterThan(0);
      expect(Math.max(...down)).toBeLessThan(height);
      expect(Math.max(...down) - Math.min(...down)).toBeGreaterThan(0.8 * height);
    }
  );
});
