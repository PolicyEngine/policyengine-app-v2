import { renderWithCountry, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import FlagshipShell from '@/components/flagship/FlagshipShell';
import SidePanel from '@/components/flagship/SidePanel';
import { clearDraftReform } from '@/libs/draftReform';
import { mockScreenWidth, SCREEN_WIDTHS } from '@/tests/fixtures/hooks/useMediaQueryMocks';

/** The app v3 pages, which get the phone layout. */
const FLAGSHIP_PATHS = [
  '/us/build',
  '/us/reforms',
  '/us/report/abc123',
  '/uk/report/bill/hr-1',
  '/us/report/abc123/publish',
];

/** The workspace's other pages, which keep one layout on every screen. */
const ACCOUNT_PATHS = [
  '/us/account',
  '/us/account/data',
  '/us/admin/users',
  '/us/admin/invitations',
  '/us/invitations/accept',
  '/us/callback',
];

/** The shell's classes before the phone layout, which those pages keep. */
const ACCOUNT_PAGES_CLASSES = {
  root: 'tw:h-screen tw:overflow-hidden tw:flex tw:flex-col',
  main: 'tw:flex-1 tw:min-w-0 tw:overflow-y-auto tw:overflow-x-hidden tw:p-[24px] tw:bg-gray-50',
  slot: 'tw:shrink-0 tw:flex tw:h-full tw:bg-gray-50',
};

/** The shared side margin: a share of the width at each breakpoint. */
const SIDE_MARGIN_CLASSES = [
  'tw:sm:px-[2%]',
  'tw:md:px-[4%]',
  'tw:lg:px-[6%]',
  'tw:2xl:px-[8%]',
] as const;

/** The account and admin settings pages, which have a sidebar and keep their own margin. */
const SETTINGS_PATHS = [
  '/us/account',
  '/us/account/data',
  '/us/admin/users',
  '/us/admin/invitations',
];

/**
 * The page where an author publishes a report, which fills the content area
 * to its edges: its settings down one side and the page's preview beside them.
 */
const PUBLISH_PATHS = ['/us/report/abc123/publish', '/uk/report/abc123/publish/'];

/**
 * The pages with the shared side margin: every page without a sidebar, the
 * reports too, and a bill report whose ID is "publish".
 */
const SIDE_MARGIN_PATHS = [...FLAGSHIP_PATHS, ...ACCOUNT_PATHS, '/us/report/bill/publish'].filter(
  (path) => !SETTINGS_PATHS.includes(path) && !PUBLISH_PATHS.includes(path)
);

function renderShell(path: string, children: React.ReactNode = 'Page content') {
  const countryId = path.split('/')[1];
  const view = renderWithCountry(<FlagshipShell>{children}</FlagshipShell>, countryId, path);
  const root = view.container.querySelector('[data-flagship-shell]') as HTMLElement;
  const slot = view.container.querySelector('#flagship-side-panel-slot') as HTMLElement;
  return { ...view, root, slot };
}

describe('FlagshipShell', () => {
  beforeEach(() => {
    clearDraftReform();
  });

  test.each(FLAGSHIP_PATHS)('given the v3 page %s then it gets the phone layout', (path) => {
    // When
    const { root, slot } = renderShell(path);

    // Then
    expect(root.className).toContain('tw:max-sm:[&_[data-slot=segmented-control]]:h-12');
    expect(root).toHaveClass('tw:h-dvh');
    expect(screen.getByRole('main')).toHaveClass('tw:p-lg', 'tw:sm:p-2xl');
    expect(slot).toHaveClass('tw:max-sm:h-auto');
  });

  test.each(SIDE_MARGIN_PATHS)(
    'given the page %s then its content sits within the shared side margin',
    (path) => {
      // When
      renderShell(path);

      // Then
      const content = screen.getByText('Page content');
      expect(content.parentElement).toBe(screen.getByRole('main'));
      expect(content).toHaveClass(...SIDE_MARGIN_CLASSES);
    }
  );

  test.each(SETTINGS_PATHS)(
    'given the settings page %s, which has a sidebar, then it keeps its own margin, not the shared one (audit 111, 114, visual review)',
    (path) => {
      // When
      renderShell(path, <p>Page content</p>);

      // Then
      const content = screen.getByText('Page content');
      expect(content.parentElement).toBe(screen.getByRole('main'));
    }
  );

  test('given Explore, which draws to the edges, then it has no padding and no side margin', () => {
    // When
    renderShell('/us/explore', <p>Page content</p>);

    // Then
    const main = screen.getByRole('main');
    expect(screen.getByText('Page content').parentElement).toBe(main);
    expect(main).not.toHaveClass('tw:p-lg');
    expect(main).toHaveClass('tw:lg:overflow-hidden');
  });

  test.each(PUBLISH_PATHS)(
    'given the publish page %s, which fills the content area to its edges, then it is not inside the shared side margin',
    (path) => {
      // When
      renderShell(path, <p>Page content</p>);

      // Then — no empty column of margin beside its settings
      const content = screen.getByText('Page content');
      expect(content.parentElement).toBe(screen.getByRole('main'));
    }
  );

  test.each(ACCOUNT_PATHS)(
    'given the account page %s then it keeps one layout on every screen',
    (path) => {
      // When
      const { root, slot } = renderShell(path);

      // Then — no phone touch targets, padding or plane under the content
      expect(root.className).toBe(ACCOUNT_PAGES_CLASSES.root);
      expect(root.className).not.toContain('max-sm');
      expect(screen.getByRole('main').className).toBe(ACCOUNT_PAGES_CLASSES.main);
      expect(slot.className).toBe(ACCOUNT_PAGES_CLASSES.slot);
    }
  );
});

describe('FlagshipShell on a phone', () => {
  beforeEach(() => {
    clearDraftReform();
    sessionStorage.clear();
    mockScreenWidth(SCREEN_WIDTHS.PHONE);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('given the side panel opens as a drawer then the page under it is out of reach', async () => {
    // Given
    const user = userEvent.setup();
    renderShell(
      '/us/report/abc123',
      <SidePanel title="Adjust parameters" defaultOpen={false}>
        <p>panel body</p>
      </SidePanel>
    );

    // When
    await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // Then — a modal drawer; the page and the top bar are inert
    expect(screen.getByRole('dialog', { name: 'Adjust parameters' })).toHaveAttribute(
      'aria-modal',
      'true'
    );
    expect(screen.getByRole('main', { hidden: true })).toHaveAttribute('inert');
    expect(screen.getByRole('banner', { hidden: true })).toHaveAttribute('inert');
  });

  test('given the drawer closes then the page is in reach again', async () => {
    // Given
    const user = userEvent.setup();
    renderShell(
      '/us/report/abc123',
      <SidePanel title="Adjust parameters" defaultOpen={false}>
        <p>panel body</p>
      </SidePanel>
    );
    await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));

    // When
    await user.keyboard('{Escape}');

    // Then
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('main')).not.toHaveAttribute('inert');
    expect(screen.getByRole('banner')).not.toHaveAttribute('inert');
  });
});
