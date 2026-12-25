import { useAppPathname } from '@/contexts/LocationContext';
import {
  isFlagshipPagePath,
  isFullBleedPagePath,
  isPublishPagePath,
  isSettingsPagePath,
} from '@/libs/flagship/shellRoutes';
import FlagshipTopBar from './FlagshipTopBar';
import { SIDE_PANEL_SLOT_ID } from './SidePanel';

interface FlagshipShellProps {
  children: React.ReactNode;
}

/**
 * On a phone, the shared controls — buttons (also those with a tooltip),
 * inputs, selects, tabs and the buttons that open a menu or a picker —
 * are at least 40px tall, the size of a fingertip, and an icon button as
 * wide. A segmented control's options are as tall. Wider screens keep
 * each control's own size.
 */
const PHONE_TOUCH_TARGETS = [
  'tw:max-sm:[&_:is([data-slot=button],button[data-slot=tooltip-trigger],[data-slot=input],[data-slot=select-trigger],[data-slot=tabs-trigger],button[aria-haspopup])]:min-h-10',
  'tw:max-sm:[&_:is([data-slot=button],button[data-slot=tooltip-trigger])]:min-w-10',
  'tw:max-sm:[&_[data-slot=segmented-control]]:h-12',
].join(' ');

/**
 * The layout of a v3 page: the touch targets and a closer page edge on a
 * phone, where the right plane moves under the content.
 */
const FLAGSHIP_LAYOUT = {
  root: `tw:h-dvh tw:overflow-hidden tw:flex tw:flex-col ${PHONE_TOUCH_TARGETS}`,
  row: 'tw:flex tw:flex-1 tw:min-h-0 tw:max-sm:flex-col',
  main: 'tw:flex-1 tw:min-w-0 tw:min-h-0 tw:overflow-y-auto tw:overflow-x-hidden tw:p-lg tw:sm:p-2xl tw:bg-gray-50',
  slot: 'tw:shrink-0 tw:flex tw:h-full tw:max-sm:h-auto tw:bg-gray-50',
};

/**
 * A v3 page that draws to the edges (Explore's map): no padding, and on
 * wider screens no scrolling, since the page fills the area itself. On a
 * phone it scrolls, with the map on top and the place card under it.
 */
const FULL_BLEED_LAYOUT = {
  ...FLAGSHIP_LAYOUT,
  main: 'tw:relative tw:flex-1 tw:min-w-0 tw:min-h-0 tw:overflow-y-auto tw:overflow-x-hidden tw:lg:overflow-hidden tw:bg-gray-50',
};

/**
 * The layout of the workspace's other pages (account, administration,
 * invitation and sign-in callback), the same on every screen.
 */
const ACCOUNT_PAGES_LAYOUT = {
  root: 'tw:h-screen tw:overflow-hidden tw:flex tw:flex-col',
  row: 'tw:flex tw:flex-1 tw:min-h-0',
  main: 'tw:flex-1 tw:min-w-0 tw:overflow-y-auto tw:overflow-x-hidden tw:p-[24px] tw:bg-gray-50',
  slot: 'tw:shrink-0 tw:flex tw:h-full tw:bg-gray-50',
};

/**
 * The side margin every page without a sidebar sits within, defined here
 * once: a share of the content area's width at each breakpoint, the
 * content filling the rest, rather than a column of fixed width. The
 * account and admin settings pages, which have a sidebar, keep their own
 * (see SettingsLayout). The publish page fills the content area to its
 * edges, its settings down one side (see PublicationEditor), and gives
 * this margin itself to what it shows without its form. A full-bleed
 * page (Explore) has no margin.
 */
export const SIDE_MARGIN = 'tw:sm:px-[2%] tw:md:px-[4%] tw:lg:px-[6%] tw:2xl:px-[8%]';

/** Whether the page at `pathname` sets its own margin, or has none, outside the shared one. */
function setsOwnMargin(pathname: string): boolean {
  return (
    isSettingsPagePath(pathname) || isPublishPagePath(pathname) || isFullBleedPagePath(pathname)
  );
}

/**
 * The flagship shell: a slim top bar (brand, sections, website links)
 * over the content area and the right plane for side panels. The bar
 * stays one slim row on every viewport, so content always has the full
 * width. On a phone the plane moves under the content, where a side
 * panel keeps a slim bar across the bottom (see SidePanel).
 */
export default function FlagshipShell({ children }: FlagshipShellProps) {
  const pathname = useAppPathname();
  const layout = isFullBleedPagePath(pathname)
    ? FULL_BLEED_LAYOUT
    : isFlagshipPagePath(pathname)
      ? FLAGSHIP_LAYOUT
      : ACCOUNT_PAGES_LAYOUT;

  // data-flagship-shell: where a phone's drawer finds the page it covers (see SidePanel).
  return (
    <div data-flagship-shell className={layout.root}>
      <FlagshipTopBar />

      <div className={layout.row}>
        <main className={layout.main}>
          {setsOwnMargin(pathname) ? children : <div className={SIDE_MARGIN}>{children}</div>}
        </main>
        {/* The right plane: SidePanel portals its content here, so the
            panel is a real column of the shell — outside the scrolling
            content, full height by construction — rather than a
            floating box inside it. Empty (zero width) on pages
            without a companion. */}
        <div id={SIDE_PANEL_SLOT_ID} className={layout.slot} />
      </div>
    </div>
  );
}
