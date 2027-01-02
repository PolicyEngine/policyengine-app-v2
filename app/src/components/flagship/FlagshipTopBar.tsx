import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  IconAdjustments,
  IconBuildingBank,
  IconDotsVertical,
  IconFilePencil,
  IconGavel,
  IconHome,
  IconMap,
  IconMenu2,
} from '@tabler/icons-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { WEBSITE_URL } from '@/constants';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { clearDraftReform, useDraftReform } from '@/libs/draftReform';
import { isExploreEnabled } from '@/libs/featureFlags';
import { getToolsMenuEntries } from '@/utils/toolsMenu';
import AuthMenu from '../auth/AuthMenu';
import CountrySelector from '../homeHeader/CountrySelector';
import FlagshipBrand from './FlagshipBrand';

const NAV_ITEMS = [
  { slug: 'build', label: 'Build', icon: IconAdjustments },
  { slug: 'reforms', label: 'Reforms', icon: IconGavel },
  { slug: 'households', label: 'Households', icon: IconHome },
];

/** Current law on a map, first when its flag is on (US only). */
const EXPLORE_ITEM = { slug: 'explore', label: 'Explore', icon: IconMap };

/** Tracked bills: the bill reports a review approved. The tracker files US bills only. */
const BILLS_ITEM = { slug: 'bills', label: 'Tracked bills', icon: IconBuildingBank };

/** The sections a country's bar shows. */
export function navItemsFor(countryId: string) {
  return countryId === 'us' ? [...NAV_ITEMS, BILLS_ITEM] : NAV_ITEMS;
}

/** The website links as menu rows, with a separator between groups. */
function MoreLinkItems({
  groups,
  className,
}: {
  groups: { label: string; href: string }[][];
  className?: string;
}) {
  return (
    <>
      {groups.map((group, index) => (
        // The groups are fixed for a country, so their order is their identity.
        <Fragment key={index}>
          {index > 0 && <DropdownMenuSeparator />}
          {group.map((link) => (
            <DropdownMenuItem key={link.href} asChild className={className}>
              <a href={link.href} style={{ cursor: 'pointer' }}>
                {link.label}
              </a>
            </DropdownMenuItem>
          ))}
        </Fragment>
      ))}
    </>
  );
}

/** Height of the bar. */
export const FLAGSHIP_TOP_BAR_HEIGHT = 56;

/** Build's address under a country (`/us/build`), with or without a trailing slash. */
const BUILD_PAGE_PATH = /^\/[^/]+\/build\/?$/;

/**
 * The flagship shell's navigation: brand, then the sections (Build,
 * Reforms, saved households and, in the US, Tracked bills) and the website
 * links as one group, in one slim bar across the top. A few destinations do
 * not earn a sidebar's width. On a phone and an upright tablet the sections
 * and the links fold into one menu, so the bar keeps room for the brand, the
 * draft, the country selector and the account menu. The country selector sits
 * after the sections, and just before the folded menu's button.
 */
export default function FlagshipTopBar() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const location = useAppLocation();

  // The flag can live in localStorage, so it is read after mount: the
  // server's markup and the first client render agree.
  const [exploreOn, setExploreOn] = useState(false);
  useEffect(() => {
    setExploreOn(isExploreEnabled(countryId));
  }, [countryId]);
  const navItems = useMemo(
    () => (exploreOn ? [EXPLORE_ITEM, ...navItemsFor(countryId)] : navItemsFor(countryId)),
    [exploreOn, countryId]
  );

  // Warm the section routes so the first click on each is instant.
  useEffect(() => {
    navItems.forEach(({ slug }) => nav.prefetch?.(`/${countryId}/${slug}`));
  }, [nav, countryId, navItems]);

  // Highlight the clicked item immediately — router navigation can take
  // a beat (route compile in dev, RSC fetch in prod) and the bar should
  // not look unresponsive while it lands.
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  useEffect(() => {
    setPendingSlug(null);
  }, [location.pathname]);
  // A bill's report belongs to Tracked bills.
  const isActive = (slug: string) =>
    pendingSlug
      ? pendingSlug === slug
      : location.pathname.includes(`/${slug}`) ||
        (slug === 'bills' && location.pathname.includes('/report/bill/'));

  // The draft Build shows: the one in hand, when it is this country's.
  const draft = useDraftReform();
  const countryDraft = draft && draft.countryId === countryId ? draft : null;
  const buildOpen = BUILD_PAGE_PATH.test(location.pathname);

  // On Build, its own item starts an empty Build, as "Discard" does. Only
  // a single press does: a double click's second press, landing once
  // the first has opened Build, keeps the draft it opened. Once another
  // item is pressed, Build is being left, and its item goes back to it.
  const goTo = (slug: string, clickCount = 1) => {
    const leavingBuild = pendingSlug !== null && pendingSlug !== 'build';
    if (slug === 'build' && buildOpen && !leavingBuild && countryDraft && clickCount <= 1) {
      clearDraftReform();
    }
    setPendingSlug(slug);
    nav.push(`/${countryId}/${slug}`);
  };

  // Away from Build, an unfinished draft stays one click away.
  const draftCount = countryDraft && !buildOpen ? countryDraft.provisions.length : 0;
  const parameterWord = draftCount === 1 ? 'parameter' : 'parameters';

  const researchLink = { label: 'Research', href: `${WEBSITE_URL}/${countryId}/research` };
  const otherLinks = [
    { label: 'Model documentation', href: `${WEBSITE_URL}/${countryId}/model` },
    { label: 'API', href: `${WEBSITE_URL}/${countryId}/api` },
    { label: 'About', href: `${WEBSITE_URL}/${countryId}/team` },
    { label: 'Donate', href: `${WEBSITE_URL}/${countryId}/donate` },
    { label: 'GitHub', href: 'https://github.com/PolicyEngine' },
  ];
  // The headers' Tools menu, after Research as its own group; a country
  // without tools keeps one plain list. The headers list the main app first,
  // but this bar is the main app, so it starts at the first tool. Each tool
  // is a separate app on the website's domain, so its links are absolute.
  const toolLinks = getToolsMenuEntries(countryId).map((tool) => ({
    label: tool.label,
    href: `${WEBSITE_URL}/${countryId}/${tool.slug}`,
  }));
  const moreLinkGroups =
    toolLinks.length > 0
      ? [[researchLink], toolLinks, otherLinks]
      : [[researchLink, ...otherLinks]];

  return (
    <header
      // A phone's bar sits closer to its edges and between its items.
      className="tw:flex tw:shrink-0 tw:items-center tw:border-b tw:border-border-light tw:bg-white tw:gap-sm tw:px-md tw:sm:gap-lg tw:sm:px-lg"
      style={{
        height: FLAGSHIP_TOP_BAR_HEIGHT,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <FlagshipBrand className="tw:max-sm:h-10" style={{ padding: 0, flexShrink: 0 }} />

      {/* Below md the sections are in the menu at the end of the bar: with a
          draft open, the whole bar needs about 1,000px. */}
      <nav aria-label="Primary" className="tw:hidden tw:items-center tw:gap-1 tw:md:flex">
        {navItems.map(({ slug, label, icon: Icon }) => {
          const active = isActive(slug);
          return (
            <button
              key={slug}
              type="button"
              // A press from the keyboard counts no clicks (0): a single press.
              onClick={(event) => goTo(slug, event.detail)}
              aria-current={active ? 'page' : undefined}
              className={
                active
                  ? 'tw:bg-primary-50 tw:text-primary-700'
                  : 'tw:cursor-pointer tw:hover:bg-gray-100 tw:text-gray-700'
              }
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: spacing.xs,
                height: 34,
                padding: `0 ${spacing.md}`,
                border: 'none',
                borderRadius: spacing.radius.container,
                fontSize: typography.fontSize.sm,
                fontFamily: typography.fontFamily.primary,
                fontWeight: active ? typography.fontWeight.semibold : typography.fontWeight.medium,
              }}
            >
              <Icon size={16} style={{ flexShrink: 0 }} />
              {label}
            </button>
          );
        })}

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="More PolicyEngine links"
              className="tw:cursor-pointer tw:hover:bg-gray-100 tw:text-gray-700"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: spacing.xs,
                height: 34,
                padding: `0 ${spacing.md}`,
                border: 'none',
                borderRadius: spacing.radius.container,
                fontSize: typography.fontSize.sm,
                fontFamily: typography.fontFamily.primary,
                fontWeight: typography.fontWeight.medium,
              }}
            >
              <IconDotsVertical size={16} style={{ flexShrink: 0 }} />
              <span className="tw:hidden tw:sm:inline">More</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <MoreLinkItems groups={moreLinkGroups} />
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>

      {/* The draft chip, the country selector, a phone's menu and the
          sign-in / user menu sit together on the right. */}
      <div
        className="tw:gap-sm tw:sm:gap-lg"
        style={{ display: 'flex', alignItems: 'center', marginLeft: 'auto' }}
      >
        {draftCount > 0 && (
          <button
            type="button"
            onClick={() => nav.push(`/${countryId}/build`)}
            aria-label={`Draft · ${draftCount} ${parameterWord}`}
            // A finger's height on a phone, where the count stands alone. The
            // narrowest phones have no room for it: their menu's Build opens the draft.
            // Its resting background is a class, as an inline one would override the hover class.
            className="tw:flex tw:h-[30px] tw:cursor-pointer tw:whitespace-nowrap tw:bg-primary-50 tw:hover:bg-primary-100 tw:max-sm:h-10 tw:max-[349px]:hidden"
            style={{
              alignItems: 'center',
              gap: spacing.xs,
              padding: `0 ${spacing.md}`,
              border: 'none',
              borderRadius: 999,
              color: colors.primary[700],
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.medium,
              fontFamily: typography.fontFamily.primary,
            }}
          >
            <IconFilePencil size={15} aria-hidden />
            <span>
              <span className="tw:max-xs:hidden">Draft · </span>
              {draftCount}
            </span>
            <span className="tw:max-sm:hidden"> {parameterWord}</span>
          </button>
        )}

        {/* As tall as the sections and the more menu (34px); on a phone,
            as large as the menu button beside it (40px). */}
        <CountrySelector triggerClassName="tw:size-[34px] tw:max-sm:size-10" />

        {/* The folded menu: the sections, then the website links as in More. */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Menu"
              className="tw:flex tw:size-10 tw:shrink-0 tw:cursor-pointer tw:items-center tw:justify-center tw:text-gray-700 tw:hover:bg-gray-100 tw:md:hidden"
              style={{ border: 'none', borderRadius: spacing.radius.container }}
            >
              <IconMenu2 size={20} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="tw:min-w-[200px]">
            {navItems.map(({ slug, label, icon: Icon }) => {
              const active = isActive(slug);
              return (
                <DropdownMenuItem
                  key={slug}
                  onSelect={() => goTo(slug)}
                  aria-current={active ? 'page' : undefined}
                  className="tw:min-h-10 tw:cursor-pointer"
                  style={
                    active
                      ? { color: colors.primary[700], fontWeight: typography.fontWeight.semibold }
                      : undefined
                  }
                >
                  <Icon size={16} aria-hidden />
                  {label}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <MoreLinkItems groups={moreLinkGroups} className="tw:min-h-10" />
          </DropdownMenuContent>
        </DropdownMenu>

        {/* Sign in / user menu; renders nothing unless sign-in is enabled. */}
        <AuthMenu />
      </div>
    </header>
  );
}
