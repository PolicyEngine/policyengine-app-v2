import type { ReactNode } from 'react';
import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportCover from '@/components/flagship/report/ReportCover';
import { Button } from '@/components/ui';
import { spacing } from '@/designTokens';

/** Each line of text in a cover: its box runs from the top of its capitals to its baseline. */
const TRIMMED_TO_LETTERS = 'trim-both cap alphabetic';

/** The `text-box` an element's own style sets (jsdom keeps the value as set). */
function textBoxOf(element: Element) {
  return (element as HTMLElement).style.getPropertyValue('text-box');
}

/**
 * A report's cover: with nothing under its title, as a tracked bill's has,
 * or with everything it can show there, in a UK report; with actions or
 * without.
 */
function renderCover({ withDetails, actions }: { withDetails: boolean; actions?: ReactNode }) {
  return render(
    <ReportCover
      title="Bigger CTC"
      customBaselineLabel={withDetails ? 'Prior law' : undefined}
      details={withDetails ? ['Nationwide', null, '2026–27'] : undefined}
      runDetails={withDetails ? ['policyengine.py v. 4.18.11', 'Calculated 12 Nov. 2026'] : []}
      actions={actions}
    />,
    withDetails ? 'uk' : 'us'
  );
}

/** The cover's title, and the column it shares with what is under it. */
function titleAndColumn() {
  const title = screen.getByRole('heading', { level: 1, name: 'Bigger CTC' });
  return { title, column: title.closest('header')?.firstElementChild };
}

describe('ReportCover', () => {
  test('given nothing to show under the title then the cover holds the title alone, with no empty details under it', () => {
    // When
    renderCover({ withDetails: false });

    // Then
    const { title, column } = titleAndColumn();
    expect(column?.children).toHaveLength(1);
    expect(column?.firstElementChild).toBe(title);
  });

  test('given a title and details then each is trimmed to its letters, so the gaps between them are the space between the letters', () => {
    // When
    renderCover({ withDetails: true });

    // Then
    const lines = Array.from(titleAndColumn().column?.children ?? []);
    // The title, "Compared with Prior law", the place, year and run, and the UK fiscal year note.
    expect(lines).toHaveLength(4);
    expect(lines[2]).toHaveTextContent(
      /^Nationwide · 2026–27 · policyengine\.py v\. 4\.18\.11 · Calculated 12 Nov\. 2026$/
    );
    expect(lines.map(textBoxOf)).toEqual(lines.map(() => TRIMMED_TO_LETTERS));
  });

  test('given a comparison whose reform was archived then the cover says so after its name', () => {
    // When
    render(
      <ReportCover title="Bigger CTC" customBaselineLabel="Plan B" customBaselineArchived />,
      'us'
    );

    // Then
    expect(screen.getByText('Compared with Plan B (archived)')).toBeInTheDocument();
  });

  test('given a title and details then there is a gap between them', () => {
    // When
    renderCover({ withDetails: true });

    // Then
    expect(titleAndColumn().title.style.marginBottom).toBe(spacing.sm);
  });

  test('given buttons on the cover then it draws them light, for its dark background: a faint white fill, a thin white border and white words, brighter on hover', () => {
    // When
    renderCover({
      withDetails: true,
      actions: (
        <Button variant="secondary" size="sm">
          Save to my reports
        </Button>
      ),
    });

    // Then
    const button = screen.getByRole('button', { name: 'Save to my reports' });
    const actionsRow = screen.getByRole('banner').lastElementChild as HTMLElement;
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
      actions: <button type="button">Save to my reports</button>,
    });
    const withActions = screen.getByRole('banner');
    const rowsWithActions = withActions.style.gridTemplateRows;
    const gapWithActions = withActions.style.rowGap;
    unmount();

    // When
    renderCover({ withDetails: true });

    // Then
    const withoutActions = screen.getByRole('banner');
    expect(rowsWithActions).toBe('1fr minmax(32px, min-content)');
    expect(withoutActions.style.gridTemplateRows).toBe(rowsWithActions);
    expect(withoutActions.style.rowGap).toBe(gapWithActions);
  });
});
