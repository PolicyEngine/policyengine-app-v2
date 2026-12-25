import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { Button } from '@/components/ui';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** Each line of text in a cover: its box runs from the top of its capitals to its baseline. */
const TRIMMED_TO_LETTERS = 'trim-both cap alphabetic';

/** The `text-box` an element's own style sets (jsdom keeps the value as set). */
function textBoxOf(element: Element) {
  return (element as HTMLElement).style.getPropertyValue('text-box');
}

/**
 * A report's cover: with nothing under its title, as a tracked bill's has,
 * or with every detail ReportView writes itself, in a UK report; with
 * actions or without.
 */
function renderCover({
  withDetails,
  coverActions,
}: {
  withDetails: boolean;
  coverActions?: ReactNode;
}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Bigger CTC"
        sourceNote="Hand-built"
        provisions={[]}
        year="2026"
        output={createMockSocietyWideOutput()}
        calibration={null}
        trackRecord={null}
        populationLabel={withDetails ? 'Nationwide' : undefined}
        customBaselineLabel={withDetails ? 'Prior law' : undefined}
        coverActions={coverActions}
      />
    </QueryClientProvider>,
    withDetails ? 'uk' : 'us'
  );
}

describe('ReportView cover', () => {
  test('given nothing to show under the title then the cover holds the title alone, with no empty details under it', () => {
    // When
    renderCover({ withDetails: false });

    // Then
    const title = screen.getByRole('heading', { level: 1, name: 'Bigger CTC' });
    const titleAndDetails = title.closest('header')?.firstElementChild;
    expect(titleAndDetails?.children).toHaveLength(1);
    expect(titleAndDetails?.firstElementChild).toBe(title);
    expect(parseFloat(title.style.marginBottom || '0')).toBe(0);
  });

  test('given a title and details then each is trimmed to its letters, so the gaps between them are the space between the letters', () => {
    // When
    renderCover({ withDetails: true });

    // Then
    const title = screen.getByRole('heading', { level: 1, name: 'Bigger CTC' });
    const lines = Array.from(title.closest('header')?.firstElementChild?.children ?? []);
    // The title, "Compared with Prior law", "Nationwide · 2026–27" and the UK fiscal year note.
    expect(lines).toHaveLength(4);
    expect(lines.map(textBoxOf)).toEqual(lines.map(() => TRIMMED_TO_LETTERS));
  });

  test('given a title and details then the details sit 16px under the title, and 8px apart from each other', () => {
    // When
    renderCover({ withDetails: true });

    // Then
    const title = screen.getByRole('heading', { level: 1, name: 'Bigger CTC' });
    const titleAndDetails = title.closest('header')?.firstElementChild as HTMLElement;
    const gapBetweenLines = parseFloat(titleAndDetails.style.gap);
    const spaceUnderTitle = gapBetweenLines + parseFloat(title.style.marginBottom || '0');
    expect(spaceUnderTitle).toBe(16);
    expect(gapBetweenLines).toBe(8);
  });

  test('given buttons on the cover then it draws them light, for its dark background: a faint white fill, a thin white border and white words, brighter on hover', () => {
    // When
    renderCover({
      withDetails: true,
      coverActions: (
        <Button variant="secondary" size="sm">
          Save to my reports
        </Button>
      ),
    });

    // Then
    const button = screen.getByRole('button', { name: 'Save to my reports' });
    const actionsRow = screen.getByRole('heading', { level: 1 }).closest('header')
      ?.lastElementChild as HTMLElement;
    expect(actionsRow).toContainElement(button);
    // jsdom applies no Tailwind styles, so the row's classes are checked:
    // each sets its style on every button inside the row. The hover
    // brightening is Tailwind's `hover:`, as the buttons' own is, so it
    // applies only where a pointer can hover: a tapped button on a touch
    // screen doesn't stay brighter than the rest.
    for (const lightStyle of [
      'tw:[&_[data-slot=button]]:bg-white/10',
      'tw:[&_[data-slot=button]]:border',
      'tw:[&_[data-slot=button]]:border-white/25',
      'tw:[&_[data-slot=button]]:text-white',
      'tw:[&_[data-slot=button]]:shadow-none',
      'tw:[&_[data-slot=button]]:hover:bg-white/20',
      'tw:[&_[data-slot=button]]:focus-visible:border-white',
      'tw:[&_[data-slot=button]]:focus-visible:ring-white/50',
    ]) {
      expect(actionsRow).toHaveClass(lightStyle);
    }
  });

  test("given no actions then the cover keeps their row, at a small button's height, so it is as tall as a cover with them", () => {
    // Given
    const { unmount } = renderCover({
      withDetails: true,
      coverActions: <button type="button">Save to my reports</button>,
    });
    const withActions = screen.getByRole('heading', { level: 1 }).closest('header');
    const rowsWithActions = withActions?.style.gridTemplateRows;
    const gapWithActions = withActions?.style.rowGap;
    unmount();

    // When
    renderCover({ withDetails: true });

    // Then
    const withoutActions = screen.getByRole('heading', { level: 1 }).closest('header');
    expect(rowsWithActions).toBe('1fr minmax(32px, min-content)');
    expect(withoutActions?.style.gridTemplateRows).toBe(rowsWithActions);
    expect(withoutActions?.style.rowGap).toBe(gapWithActions);
  });
});
