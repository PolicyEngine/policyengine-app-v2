import { fireEvent, render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import { ChartWatermark } from '@/components/charts';
import ReportChartCard from '@/components/flagship/report/ReportChartCard';
import { InArticle } from '@/tests/fixtures/contexts/reportLookMocks';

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
