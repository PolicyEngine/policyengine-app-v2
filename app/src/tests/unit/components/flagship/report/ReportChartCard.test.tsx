import { fireEvent, render, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ChartWatermark } from '@/components/charts';
import ChartExplanation from '@/components/flagship/report/ChartExplanation';
import ReportChartCard from '@/components/flagship/report/ReportChartCard';
import { v2EconomyReport } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { InArticle } from '@/tests/fixtures/contexts/reportLookMocks';
import { InPicture, InSharedReport } from '@/tests/fixtures/contexts/sharedChartMocks';

const { mockDownloadCsv, mockDownloadChartAsSvg, mockTrackCsv, mockTrackSvg } = vi.hoisted(() => ({
  mockDownloadCsv: vi.fn(),
  mockDownloadChartAsSvg: vi.fn(),
  mockTrackCsv: vi.fn(),
  mockTrackSvg: vi.fn(),
}));

vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackChartCsvDownloaded: mockTrackCsv,
  trackChartSvgDownload: mockTrackSvg,
}));

vi.mock('@/utils/chartUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/chartUtils')>()),
  downloadCsv: mockDownloadCsv,
  downloadChartAsSvg: mockDownloadChartAsSvg,
}));

describe('ReportChartCard', () => {
  test('given expand is clicked then the full-detail chart shows in a bounded dialog', () => {
    render(
      <ReportChartCard
        title="Winners and losers"
        focusedContent={<div>Full chart labels</div>}
        focusedChartHeight={340}
      >
        <div>Compact chart</div>
      </ReportChartCard>
    );
    expect(screen.queryByText('Full chart labels')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Winners and losers' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Full chart labels');
    expect(screen.getByText('Full chart labels').parentElement).toHaveStyle({
      height: 'min(55dvh, 340px)',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText('Compact chart')).toBeInTheDocument();
  });

  test('given a card in the grid then it fills its grid cell as a column', () => {
    render(
      <ReportChartCard title="Winners and losers">
        <div>Compact chart</div>
      </ReportChartCard>
    );
    const card = screen.getByText('Compact chart').closest('section')!;
    expect(card.style.display).toBe('flex');
    expect(card.style.flexDirection).toBe('column');
  });

  test('given a card in the grid then its frame and bordered body fill the card', () => {
    render(
      <ReportChartCard title="Winners and losers">
        <div>Compact chart</div>
      </ReportChartCard>
    );
    const chartArea = screen.getByText('Compact chart').parentElement!.parentElement!;
    const borderedBody = chartArea.parentElement!;
    const frame = borderedBody.parentElement!;
    // Without these, the section stretches but the visible box stays short.
    expect(borderedBody).toHaveClass('tw:flex', 'tw:flex-1', 'tw:flex-col');
    expect(frame).toHaveClass('tw:flex-1');
    expect(frame.parentElement!.tagName).toBe('SECTION');
  });

  test('given a half-width card then its chart area grows from the clamped minimum height', () => {
    render(
      <ReportChartCard title="Winners and losers">
        <div>Compact chart</div>
      </ReportChartCard>
    );
    const chartBox = screen.getByText('Compact chart').parentElement!;
    const chartArea = chartBox.parentElement!;
    // The chart is kept out of the row's height, so it can't hold the row tall.
    expect(chartBox.style.position).toBe('absolute');
    expect(chartBox.style.top).toBe('0px');
    expect(chartBox.style.bottom).toBe('0px');
    expect(chartArea.style.position).toBe('relative');
    expect(chartArea.style.flexGrow).toBe('1');
    expect(chartArea.style.minHeight).toBe('clamp(210px, calc((100vh - 620px) / 2), 280px)');
    expect(chartArea.style.height).toBe('');
  });

  test('given content as tall as it is long then the card has no fixed height and no enlarged copy', () => {
    render(
      <ReportChartCard title="Net income" fullWidth contentHeight="own">
        <div>Tree of amounts</div>
      </ReportChartCard>
    );

    const content = screen.getByText('Tree of amounts').parentElement!;
    expect(content.style.position).toBe('');
    expect(content.style.height).toBe('');
    expect(content.style.minHeight).toBe('');
    expect(screen.queryByRole('button', { name: /^Expand/ })).not.toBeInTheDocument();
  });

  test('given a full-width card then its chart area grows from 280px', () => {
    render(
      <ReportChartCard title="Budgetary impact" fullWidth>
        <div>Budget chart</div>
      </ReportChartCard>
    );
    const chartArea = screen.getByText('Budget chart').parentElement!.parentElement!;
    expect(chartArea.style.flexGrow).toBe('1');
    expect(chartArea.style.minHeight).toBe('280px');
  });

  test('given no full-detail chart then the dialog shows the card chart at its fixed height', () => {
    render(
      <ReportChartCard title="Budgetary impact" fullWidth>
        <div>Budget chart</div>
      </ReportChartCard>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Expand Budgetary impact' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Budget chart');
    // The dialog keeps its explicit height rather than the grid's growing chart area.
    const dialogChartBox = within(dialog).getByText('Budget chart').parentElement!;
    expect(dialogChartBox).toHaveStyle({ height: 'min(55dvh, 440px)' });
    expect(dialogChartBox.style.position).toBe('');
  });

  test('given a published report then the card is a figure with its title, switches and caption', () => {
    render(
      <InArticle caption="Source: PolicyEngine.">
        <ReportChartCard
          title="Winners and losers"
          controls={<button type="button">Relative</button>}
        >
          <div>Compact chart</div>
        </ReportChartCard>
      </InArticle>
    );

    const figure = screen.getByRole('figure', { name: 'Winners and losers' });
    expect(within(figure).getByRole('heading', { level: 3 })).toHaveTextContent(
      'Winners and losers'
    );
    expect(within(figure).getByRole('button', { name: 'Relative' })).toBeInTheDocument();
    expect(within(figure).getByText('Compact chart')).toBeInTheDocument();
    expect(figure.querySelector('figcaption')).toHaveTextContent('Source: PolicyEngine.');
  });

  test('given a published report then the card has no border and no buttons to enlarge or download it', () => {
    render(
      <InArticle>
        <ReportChartCard
          title="Winners and losers"
          downloadFilename="winners.svg"
          csvFilename="winners.csv"
          csvData={[['Decile'], ['1']]}
        >
          <div>Compact chart</div>
        </ReportChartCard>
      </InArticle>
    );

    const figure = screen.getByRole('figure', { name: 'Winners and losers' });
    expect(within(figure).queryByRole('button')).not.toBeInTheDocument();
    expect(figure.querySelector('.tw\\:border')).not.toBeInTheDocument();
  });

  test("given a chart that draws PolicyEngine's mark then a published report shows the mark once, and the app too", () => {
    const card = (
      <ReportChartCard title="Budgetary impact">
        <div>
          Budget chart
          <ChartWatermark />
        </div>
      </ReportChartCard>
    );

    const { container: article } = render(<InArticle>{card}</InArticle>);
    expect(article.querySelectorAll('img, svg')).toHaveLength(1);
    const { container: app } = render(card);
    expect(app.querySelectorAll('img')).toHaveLength(1);
  });
});

describe('ReportChartCard with downloads', () => {
  const csvData = [['Decile'], ['1']];
  const card = (
    <ReportChartCard
      title="Winners and losers"
      downloadFilename="winners.svg"
      csvFilename="winners.csv"
      csvData={csvData}
    >
      <div>Compact chart</div>
    </ReportChartCard>
  );

  beforeEach(() => {
    [mockDownloadCsv, mockDownloadChartAsSvg, mockTrackCsv, mockTrackSvg].forEach((mock) =>
      mock.mockClear()
    );
  });

  test('given a chart with a CSV and an SVG then the card has one "Download" button, after "Expand"', () => {
    render(card);

    expect(
      screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    ).toEqual(['Expand Winners and losers', 'Download']);
  });

  test('given the reader picks each download then the card saves that file, and counts it once', async () => {
    const user = userEvent.setup();
    render(card);

    await user.click(screen.getByRole('button', { name: 'Download' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download CSV' }));
    expect(mockDownloadCsv).toHaveBeenCalledWith(csvData, 'winners.csv');
    expect(mockDownloadChartAsSvg).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Download' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download SVG' }));
    const [exported, options] = mockDownloadChartAsSvg.mock.calls[0];
    expect(exported).toContainElement(screen.getByText('Compact chart'));
    expect(options).toEqual({ title: 'Winners and losers', filename: 'winners.svg' });
    expect(mockTrackCsv).toHaveBeenCalledTimes(1);
    expect(mockTrackSvg).toHaveBeenCalledTimes(1);
  });

  test('given the enlarged chart then it has the same "Download" menu', async () => {
    const user = userEvent.setup();
    render(card);
    await user.click(screen.getByRole('button', { name: 'Expand Winners and losers' }));

    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Download' }));
    await user.click(screen.getByRole('menuitem', { name: 'Download CSV' }));

    expect(mockDownloadCsv).toHaveBeenCalledWith(csvData, 'winners.csv');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('given a chart without a file to save then the card has no "Download"', () => {
    render(
      <ReportChartCard title="Winners and losers">
        <div>Compact chart</div>
      </ReportChartCard>
    );

    expect(screen.queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  });
});

describe('ReportChartCard with a chart that can be shared', () => {
  const card = (
    <ReportChartCard
      title="Winners and losers"
      share={{ card: 'winners_and_losers', positions: [] }}
      controls={<button type="button">Relative</button>}
      downloadFilename="winners.svg"
    >
      <div>Compact chart</div>
    </ReportChartCard>
  );

  test('given a report whose run succeeded then "Share" is the first of the card\'s buttons, and stays out of its downloads', () => {
    render(<InSharedReport report={v2EconomyReport()}>{card}</InSharedReport>);

    const share = screen.getByRole('button', { name: 'Share' });
    const expand = screen.getByRole('button', { name: 'Expand Winners and losers' });
    expect(share.compareDocumentPosition(expand)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(share.closest('[data-export-exclude]')).not.toBeNull();
  });

  test('given content as tall as it is long then the card has "Share" without an enlarged copy', () => {
    render(
      <InSharedReport report={v2EconomyReport()}>
        <ReportChartCard
          title="Winners and losers"
          contentHeight="own"
          share={{ card: 'winners_and_losers', positions: [] }}
        >
          <div>Tree of amounts</div>
        </ReportChartCard>
      </InSharedReport>
    );

    expect(
      screen.getAllByRole('button').map((button) => button.getAttribute('aria-label'))
    ).toEqual(['Share']);
  });

  test('given no report to share then the card has no "Share"', () => {
    render(card);

    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });

  test('given a published report\'s page then the card has no "Share"', () => {
    render(<InArticle>{card}</InArticle>);

    expect(screen.queryByRole('button', { name: 'Share' })).not.toBeInTheDocument();
  });

  test("given a link's picture then it is the chart alone, under what it shows, with PolicyEngine's mark", () => {
    const { container } = render(<InPicture>{card}</InPicture>);

    expect(screen.getByRole('heading', { name: 'A chart: as it is set' })).toBeInTheDocument();
    expect(screen.getByText('Utah · 2026')).toBeInTheDocument();
    expect(screen.getByText('Compact chart')).toBeInTheDocument();
    expect(container.querySelectorAll('img, svg')).toHaveLength(1);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test("given a link's picture then a chart's note on what it shows isn't in it", () => {
    render(
      <InPicture>
        <ChartExplanation compact>What the chart shows</ChartExplanation>
        <ChartExplanation>What the full chart shows</ChartExplanation>
      </InPicture>
    );

    expect(screen.queryByText('About this chart')).not.toBeInTheDocument();
    expect(screen.queryByText('What the full chart shows')).not.toBeInTheDocument();
  });
});
