import { fireEvent, renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import FlagshipTopBar, { navItemsFor } from '@/components/flagship/FlagshipTopBar';
import { colors, spacing } from '@/designTokens';
import { countryIds } from '@/libs/countries';
import {
  addDraftProvision,
  clearDraftReform,
  getDraftReform,
  resumeDraftFor,
  startDraftReform,
} from '@/libs/draftReform';
import { setExploreEnabled } from '@/libs/featureFlags';
import {
  BILL_REPORT_PATH_WITH_BUILD,
  CHANGED_CTC_BASE_AMOUNT,
  clickIsCancelled,
  linkRows,
  menuRows,
  openMoreMenu,
  openPhoneMenu,
  OTHER_LINK_ROWS,
  startDraftWithOneChange,
  WEBSITE_URL,
} from '@/tests/fixtures/components/flagship/topBarFixtures';
import { MOCK_COUNTRIES } from '@/tests/fixtures/components/homeHeader/CountrySelectorMocks';
import { getToolsMenuEntries, type ToolsMenuEntry } from '@/utils/toolsMenu';

const mockNavigate = vi.fn();
let mockPathname = '/us/build';

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => ({ pathname: mockPathname, search: '' }),
    useParams: () => ({ countryId: mockPathname.split('/')[1] }),
  };
});

/** Each country's tools, as the headers' Tools menu lists them, so these tests follow apps.json. */
const COUNTRIES_WITH_TOOLS = countryIds
  .map((countryId): [string, ToolsMenuEntry[]] => [countryId, getToolsMenuEntries(countryId)])
  .filter(([, tools]) => tools.length > 0);

/** Every click a link should let through, on every tool row in both menus: one case each. */
const CLICKS: [string, MouseEventInit][] = [
  ['plain', {}],
  ['Shift', { shiftKey: true }],
  ['Cmd', { metaKey: true }],
  ['Ctrl', { ctrlKey: true }],
];
const MENUS = [
  ['more', openMoreMenu],
  ['phone', openPhoneMenu],
] as const;
const TOOL_ROW_CLICKS = COUNTRIES_WITH_TOOLS.flatMap(([countryId, tools]) =>
  MENUS.flatMap(([menu, openToolsMenu]) =>
    tools.flatMap((tool) =>
      CLICKS.map(
        ([click, init]) => [countryId, click, tool.label, menu, init, openToolsMenu] as const
      )
    )
  )
);

function renderTopBar(countryId = 'us') {
  mockPathname = `/${countryId}/build`;
  return renderWithCountry(<FlagshipTopBar />, countryId, mockPathname);
}

/** A section's item in the bar's primary navigation. */
function primaryNavItem(label: string) {
  return within(screen.getByRole('navigation', { name: 'Primary' })).getByRole('button', {
    name: label,
  });
}

/** The Build item in each place the bar offers it: the bar's sections, and a phone's menu. */
const BUILD_ITEMS: [string, () => Promise<HTMLElement>][] = [
  ['the bar', async () => primaryNavItem('Build')],
  [
    "a phone's menu",
    async () => within(await openPhoneMenu()).getByRole('menuitem', { name: 'Build' }),
  ],
];

describe('FlagshipTopBar', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearDraftReform();
  });

  test('given the bar renders then the sections and the more menu are in the primary navigation', () => {
    renderTopBar();

    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(primary).toContainElement(screen.getByRole('button', { name: 'Build' }));
    expect(primary).toContainElement(screen.getByRole('button', { name: 'Reforms' }));
    expect(primary).toContainElement(
      screen.getByRole('button', { name: /more policyengine links/i })
    );
  });

  test('given the Explore flag then Explore is the first section', async () => {
    setExploreEnabled(true);
    renderTopBar();

    const explore = await screen.findByRole('button', { name: 'Explore' });
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(primary.querySelectorAll('button')[0]).toBe(explore);
    setExploreEnabled(false);
  });

  test('given no Explore flag then the bar has no Explore section', () => {
    renderTopBar();

    expect(screen.queryByRole('button', { name: 'Explore' })).not.toBeInTheDocument();
  });

  test('given the US then Tracked bills is the last section', () => {
    // Given
    renderTopBar('us');

    // Then
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(primary).toContainElement(screen.getByRole('button', { name: 'Tracked bills' }));
    expect(navItemsFor('us').map((item) => item.label)).toEqual([
      'Build',
      'Reforms',
      'Households',
      'Tracked bills',
    ]);
  });

  test('given the UK then there is no Tracked bills section, since the tracker files US bills only', () => {
    // Given
    renderTopBar('uk');

    // Then
    expect(screen.queryByRole('button', { name: 'Tracked bills' })).not.toBeInTheDocument();
  });

  test('given Tracked bills is clicked then it navigates to the section', async () => {
    // Given
    const user = userEvent.setup();
    renderTopBar('us');

    // When
    await user.click(screen.getByRole('button', { name: 'Tracked bills' }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith('/us/bills');
  });

  test("given a bill's report is open then Tracked bills is marked current", () => {
    // Given
    mockPathname = '/us/report/bill/ga-hb111-2027';

    // When
    renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

    // Then
    expect(screen.getByRole('button', { name: 'Tracked bills' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('button', { name: 'Reforms' })).not.toHaveAttribute('aria-current');
  });

  test('given the Ask page is paused then it has no nav item', () => {
    renderTopBar();

    expect(screen.queryByRole('button', { name: 'Ask' })).not.toBeInTheDocument();
  });

  test('given the current route then its nav item is marked current', () => {
    renderTopBar();

    expect(screen.getByRole('button', { name: 'Build' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Reforms' })).not.toHaveAttribute('aria-current');
  });

  test('given a nav item is clicked then it navigates and is marked current at once', async () => {
    const user = userEvent.setup();
    renderTopBar();

    await user.click(screen.getByRole('button', { name: 'Reforms' }));

    expect(mockNavigate).toHaveBeenCalledWith('/us/reforms');
    expect(screen.getByRole('button', { name: 'Reforms' })).toHaveAttribute('aria-current', 'page');
  });

  test('given Households is clicked then it opens the saved households page, marked current at once', async () => {
    // Given
    const user = userEvent.setup();
    renderTopBar();
    const primary = screen.getByRole('navigation', { name: 'Primary' });

    // When
    await user.click(within(primary).getByRole('button', { name: 'Households' }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith('/us/households');
    expect(within(primary).getByRole('button', { name: 'Households' })).toHaveAttribute(
      'aria-current',
      'page'
    );
  });

  test('given the saved households page is loaded then Households is marked current', () => {
    // Given
    mockPathname = '/us/households';

    // When
    renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

    // Then
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(primary).getByRole('button', { name: 'Households' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(within(primary).getByRole('button', { name: 'Build' })).not.toHaveAttribute(
      'aria-current'
    );
  });

  test('given the brand is clicked then it navigates to the Build landing', async () => {
    const user = userEvent.setup();
    renderTopBar();

    await user.click(screen.getByRole('button', { name: 'PolicyEngine' }));

    expect(mockNavigate).toHaveBeenCalledWith('/us/build');
  });

  test('given the more menu is opened then the website links are offered', async () => {
    const user = userEvent.setup();
    renderTopBar();

    await user.click(screen.getByRole('button', { name: /more policyengine links/i }));

    expect(await screen.findByRole('menuitem', { name: 'Research' })).toHaveAttribute(
      'href',
      expect.stringContaining('/us/research')
    );
    expect(screen.getByRole('menuitem', { name: 'GitHub' })).toBeInTheDocument();
  });

  test('given a draft on the build page then the bar does not link to it again', () => {
    startDraftReform('us', 'manual');
    addDraftProvision('us', {
      path: 'gov.irs.credits.ctc.amount.base',
      breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
      unit: 'currency-USD',
      baselineValue: 2000,
      value: 2000,
    });

    renderTopBar();

    // The mocked location is /us/build, where the draft already is.
    expect(screen.queryByRole('button', { name: /draft ·/i })).not.toBeInTheDocument();
  });

  test('given a draft away from Build then its Draft button has its resting background as a class, so its hover background shows (review round 9)', () => {
    // Given
    startDraftWithOneChange('us');
    mockPathname = '/us/reforms';

    // When
    renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

    // Then: an inline background would override the hover class
    const draftButton = screen.getByRole('button', { name: /draft ·/i });
    expect(draftButton).toHaveClass('tw:bg-primary-50', 'tw:hover:bg-primary-100');
    expect(draftButton.style.background).toBe('');
  });

  test('given a draft away from Build then the bar leaves room for the account menu on narrow screens', () => {
    // Given
    startDraftWithOneChange('us');
    mockPathname = '/us/reforms';

    // When
    renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

    // Then: the sections fold into the menu until the whole bar fits, ...
    expect(screen.getByRole('navigation', { name: 'Primary' })).toHaveClass(
      'tw:hidden',
      'tw:md:flex'
    );
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveClass('tw:md:hidden');
    // ... and the Draft button shortens to its count on a phone, keeping its full name
    const draftButton = screen.getByRole('button', { name: 'Draft · 1 parameter' });
    expect(within(draftButton).getByText('Draft ·')).toHaveClass('tw:max-xs:hidden');
    expect(draftButton).toHaveClass('tw:max-[349px]:hidden');
    expect(draftButton.style.display).toBe('');
  });

  describe('the Build item', () => {
    test.each(BUILD_ITEMS)(
      'given Build open with a draft then pressing Build in %s clears the draft',
      async (_place, findBuildItem) => {
        // Given
        const user = userEvent.setup();
        startDraftWithOneChange('us');
        renderTopBar();

        // When
        await user.click(await findBuildItem());

        // Then — as "Discard" does, so Build shows its empty "Build a reform" page,
        // and the press still goes to Build, as before
        expect(getDraftReform()).toBeNull();
        expect(mockNavigate).toHaveBeenCalledWith('/us/build');
      }
    );

    test.each(BUILD_ITEMS)(
      'given another page then pressing Build in %s keeps the draft',
      async (_place, findBuildItem) => {
        // Given
        const user = userEvent.setup();
        const draft = startDraftWithOneChange('us');
        mockPathname = '/us/reforms';
        renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

        // When
        await user.click(await findBuildItem());

        // Then — Build opens on the draft, as before
        expect(mockNavigate).toHaveBeenCalledWith('/us/build');
        expect(getDraftReform()).toMatchObject({
          startedAt: draft.startedAt,
          provisions: [CHANGED_CTC_BASE_AMOUNT],
        });
      }
    );

    test('given Build open with a draft then pressing Build from the keyboard clears the draft', async () => {
      // Given
      const user = userEvent.setup();
      startDraftWithOneChange('us');
      renderTopBar();
      primaryNavItem('Build').focus();

      // When
      await user.keyboard('{Enter}');

      // Then
      expect(getDraftReform()).toBeNull();
    });

    test('given a double click on Build has just opened Build then its second press keeps the draft', () => {
      // Given — the first press, from another page, opened Build on the draft
      const draft = startDraftWithOneChange('us');
      renderTopBar();

      // When — the second press lands on Build
      fireEvent.click(primaryNavItem('Build'), { detail: 2 });

      // Then
      expect(mockNavigate).toHaveBeenCalledWith('/us/build');
      expect(getDraftReform()).toMatchObject({ startedAt: draft.startedAt });
    });

    test('given Reforms was just pressed on Build then pressing Build before Reforms opens keeps the draft', async () => {
      // Given — the mocked address stays /us/build, as it does until Reforms opens
      const user = userEvent.setup();
      const draft = startDraftWithOneChange('us');
      renderTopBar();
      await user.click(primaryNavItem('Reforms'));

      // When
      await user.click(primaryNavItem('Build'));

      // Then — the press goes back to Build, on the draft
      expect(mockNavigate).toHaveBeenLastCalledWith('/us/build');
      expect(getDraftReform()).toMatchObject({ startedAt: draft.startedAt });
    });

    test('given a bill report whose address holds "/build" then pressing Build keeps the draft', async () => {
      // Given
      const user = userEvent.setup();
      const draft = startDraftWithOneChange('us');
      mockPathname = BILL_REPORT_PATH_WITH_BUILD;
      renderWithCountry(<FlagshipTopBar />, 'us', mockPathname);

      // When
      await user.click(primaryNavItem('Build'));

      // Then — Build opens on the draft
      expect(mockNavigate).toHaveBeenCalledWith('/us/build');
      expect(getDraftReform()).toMatchObject({ startedAt: draft.startedAt });
    });

    test('given Build open with a draft then pressing Reforms keeps the draft', async () => {
      // Given
      const user = userEvent.setup();
      const draft = startDraftWithOneChange('us');
      renderTopBar();

      // When
      await user.click(primaryNavItem('Reforms'));

      // Then
      expect(mockNavigate).toHaveBeenCalledWith('/us/reforms');
      expect(getDraftReform()).toMatchObject({ startedAt: draft.startedAt });
    });

    test('given UK Build open with the US draft in hand then pressing Build keeps the US draft', async () => {
      // Given — UK Build shows its own empty page; the US draft waits for US Build
      const user = userEvent.setup();
      const usDraft = startDraftWithOneChange('us');
      renderTopBar('uk');

      // When
      await user.click(primaryNavItem('Build'));

      // Then
      expect(mockNavigate).toHaveBeenCalledWith('/uk/build');
      expect(getDraftReform()).toMatchObject({ countryId: 'us', startedAt: usDraft.startedAt });
    });

    test('given UK Build open with its draft and the US draft set aside then pressing Build clears only the UK draft', async () => {
      // Given — starting the UK draft set the US one aside
      const user = userEvent.setup();
      const usDraft = startDraftWithOneChange('us');
      startDraftWithOneChange('uk');
      renderTopBar('uk');

      // When
      await user.click(primaryNavItem('Build'));

      // Then — US Build still brings the US draft back
      expect(getDraftReform()).toBeNull();
      expect(resumeDraftFor('us')).toMatchObject({ countryId: 'us', startedAt: usDraft.startedAt });
    });
  });

  test("given a phone's menu is opened then it offers the sections and the website links", async () => {
    // Given — the menu button a phone shows in place of the sections
    const user = userEvent.setup();
    renderTopBar();

    // When
    await user.click(screen.getByRole('button', { name: 'Menu' }));

    // Then
    expect(await screen.findByRole('menuitem', { name: 'Build' })).toHaveAttribute(
      'aria-current',
      'page'
    );
    expect(screen.getByRole('menuitem', { name: 'Reforms' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Research' })).toHaveAttribute(
      'href',
      expect.stringContaining('/us/research')
    );
  });

  test("given a section is chosen from a phone's menu then it navigates there", async () => {
    // Given
    const user = userEvent.setup();
    renderTopBar();
    await user.click(screen.getByRole('button', { name: 'Menu' }));

    // When
    await user.click(await screen.findByRole('menuitem', { name: 'Reforms' }));

    // Then
    expect(mockNavigate).toHaveBeenCalledWith('/us/reforms');
  });

  test("given the bar renders then the country selector follows the sections and comes just before a phone's menu", () => {
    // Given
    renderTopBar();

    // When
    const selector = screen.getByRole('button', { name: /country selector/i });

    // Then — as in the legacy header: after its sections on a wide screen,
    // and just before the menu button on a phone
    const buttonsInOrder = screen.getAllByRole('button');
    const selectorPosition = buttonsInOrder.indexOf(selector);
    const moreLinksButton = screen.getByRole('button', { name: /more policyengine links/i });
    expect(screen.getByRole('navigation', { name: 'Primary' })).not.toContainElement(selector);
    expect(buttonsInOrder.indexOf(moreLinksButton)).toBeLessThan(selectorPosition);
    expect(buttonsInOrder[selectorPosition + 1]).toBe(screen.getByRole('button', { name: 'Menu' }));
  });

  test('given the country selector is opened then it offers exactly the US and the UK', async () => {
    // Given
    const user = userEvent.setup();
    renderTopBar();
    const buttonsBeforeOpening = screen.getAllByRole('button');

    // When
    await user.click(screen.getByRole('button', { name: /country selector/i }));

    // Then
    const countryOptions = screen
      .getAllByRole('button')
      .filter((button) => !buttonsBeforeOpening.includes(button));
    expect(countryOptions).toHaveLength(MOCK_COUNTRIES.length);
    MOCK_COUNTRIES.forEach((country, index) => {
      expect(countryOptions[index]).toHaveTextContent(country.label);
    });
  });

  test('given the UK is chosen from the country selector then it navigates to the same path under the UK', async () => {
    // Given
    const user = userEvent.setup();
    renderTopBar();
    await user.click(screen.getByRole('button', { name: /country selector/i }));

    // When
    await user.click(screen.getByRole('button', { name: /united kingdom/i }));

    // Then — the mocked location is /us/build
    expect(mockNavigate).toHaveBeenCalledWith('/uk/build');
  });

  test("given the bar's white background then the country selector's globe icon is dark", () => {
    // When
    renderTopBar();

    // Then
    const globeIcon = screen
      .getByRole('button', { name: /country selector/i })
      .querySelector('svg');
    expect(globeIcon).toHaveAttribute('stroke', colors.gray[700]);
  });

  test("given the bar renders then the country selector's button carries the bar's button sizes", () => {
    // When
    renderTopBar();

    // Then — the sections and the more menu are 34px tall; a phone's
    // menu button, the bar's other button there, is 40px square
    expect(screen.getByRole('button', { name: /more policyengine links/i }).style.height).toBe(
      '34px'
    );
    expect(screen.getByRole('button', { name: /country selector/i })).toHaveClass(
      'tw:size-[34px]',
      'tw:max-sm:size-10'
    );
  });

  test("given the bar renders then the country selector's hover square has the bar's button corners", () => {
    // When
    renderTopBar();

    // Then
    const moreButton = screen.getByRole('button', { name: /more policyengine links/i });
    expect(moreButton.style.borderRadius).toBe(spacing.radius.container);
    expect(screen.getByRole('button', { name: /country selector/i }).style.borderRadius).toBe(
      moreButton.style.borderRadius
    );
  });

  describe('tools menu', () => {
    test('given the US then CliffWatch links its page on the website', async () => {
      // Given
      renderTopBar('us');

      // When
      await openMoreMenu();

      // Then
      expect(screen.getByRole('menuitem', { name: 'CliffWatch' })).toHaveAttribute(
        'href',
        `${WEBSITE_URL}/us/cliffwatch`
      );
    });

    // The UK calculator uses this bar too.
    test('given the UK then UK CliffWatch links its page on the website', async () => {
      // Given
      renderTopBar('uk');

      // When
      await openMoreMenu();

      // Then
      expect(screen.getByRole('menuitem', { name: 'UK CliffWatch' })).toHaveAttribute(
        'href',
        `${WEBSITE_URL}/uk/uk-cliff-watch`
      );
    });

    test.each(COUNTRIES_WITH_TOOLS)(
      'given %s then the more menu lists its tools after Research, in the Tools menu order, as their own group',
      async (countryId, tools) => {
        // Given
        renderTopBar(countryId);

        // When
        const menu = await openMoreMenu();

        // Then
        expect(linkRows(menu)).toEqual([
          { tag: 'A', label: 'Research', href: `${WEBSITE_URL}/${countryId}/research` },
          '—',
          // The bar is the main app, so the tools start at the first tool.
          ...tools.map((tool) => ({
            tag: 'A',
            label: tool.label,
            href: `${WEBSITE_URL}/${countryId}/${tool.slug}`,
          })),
          '—',
          ...OTHER_LINK_ROWS.map((label) => expect.objectContaining({ label })),
        ]);
      }
    );

    test.each(countryIds)(
      "given %s then a phone's menu offers the sections, then the same website links as the more menu, in order",
      async (countryId) => {
        // Given
        const { unmount } = renderTopBar(countryId);
        const moreRows = linkRows(await openMoreMenu());
        unmount();

        // When
        renderTopBar(countryId);
        const phoneMenu = await openPhoneMenu();

        // Then
        const sections = navItemsFor(countryId).map((item) => item.label);
        expect(menuRows(phoneMenu).slice(0, sections.length + 1)).toEqual([...sections, '—']);
        expect(linkRows(phoneMenu, sections.length + 1)).toEqual(moreRows);
      }
    );

    test.each(countryIds)(
      "given %s then every row of a phone's menu is a finger's height",
      async (countryId) => {
        // Given
        renderTopBar(countryId);

        // When
        await openPhoneMenu();

        // Then
        for (const row of screen.getAllByRole('menuitem')) {
          expect(row).toHaveClass('tw:min-h-10');
        }
      }
    );

    test.each(countryIds)(
      'given %s then the more menu keeps its compact rows, each with a pointer',
      async (countryId) => {
        // Given
        renderTopBar(countryId);

        // When
        await openMoreMenu();

        // Then
        for (const row of screen.getAllByRole('menuitem')) {
          expect(row).not.toHaveClass('tw:min-h-10');
          expect(row).toHaveStyle({ cursor: 'pointer' });
        }
      }
    );

    test.each(TOOL_ROW_CLICKS)(
      'given %s then a %s click on %s in the %s menu is left to the browser, and closes the menu',
      async (countryId, _click, label, _menu, init, openToolsMenu) => {
        // Given
        renderTopBar(countryId);
        const row = within(await openToolsMenu()).getByRole('menuitem', { name: label });
        expect(row).not.toHaveAttribute('target');

        // When
        const cancelled = clickIsCancelled(row, init);

        // Then
        expect(cancelled).toBe(false);
        await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
      }
    );
  });
});
