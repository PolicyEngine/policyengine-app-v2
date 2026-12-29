import { useEffect, useId, useMemo, useRef } from 'react';
import { IconChevronRight, IconX } from '@tabler/icons-react';
import { Spinner } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { buildPolicyTreeIndex, folderContents, folderTrail } from '@/libs/flagship/policyTreeIndex';
import { ParameterTreeNode } from '@/types/metadata';
import FolderCard from './FolderCard';
import FolderRow from './FolderRow';
import ParameterRow from './ParameterRow';

interface PolicyBrowserProps {
  tree: ParameterTreeNode | null;
  /** Parameters the draft can take; everything else is left out. */
  addablePaths: Set<string>;
  draftPaths: Set<string>;
  /** The open folder, or null for the top level. Owned by the page. */
  path: string | null;
  onNavigate: (path: string | null) => void;
  onAdd: (path: string) => void;
  onClose: () => void;
  /** What the close button in an open folder's breadcrumb row is called. */
  closeLabel: string;
  /** Formatted current-law value for a parameter row. */
  valueFor: (path: string) => string | null;
  /** What the browser is called: its heading for assistive tech, and the landmark's name. */
  heading?: string;
  /** The first crumb, back to the top level. */
  topLabel?: string;
}

/** What the policy browser shows, however the tree was read. */
export interface PolicyBrowserViewProps {
  /** Shown in place of the tree until the level is in (null once it is). */
  placeholder: React.ReactNode | null;
  /** The top level's folders. */
  roots: ParameterTreeNode[];
  /** The open folder's trail from the top level, itself last; empty at the top level. */
  trail: ParameterTreeNode[];
  folders: ParameterTreeNode[];
  parameters: ParameterTreeNode[];
  /** How many parameters a reform can change at or below a folder. */
  count: (path: string) => number;
  draftPaths: Set<string>;
  onNavigate: (path: string | null) => void;
  onAdd: (path: string) => void;
  onClose: () => void;
  /** What the close button in an open folder's breadcrumb row is called. */
  closeLabel: string;
  valueFor: (path: string) => string | null;
  /** The open folder's current-law values are still loading. */
  valuesLoading?: boolean;
  /** Above the open folder's list: what is loading, or what failed. */
  valuesNotice?: React.ReactNode;
  /** What the browser is called: its heading for assistive tech, and the landmark's name. */
  heading?: string;
  /** The first crumb, back to the top level. */
  topLabel?: string;
}

/** The padding of Build's tree panel: a level keeps this much above it in view. */
const PANEL_PADDING_PX = parseFloat(spacing.lg);

/**
 * How far down the window `element` can show: below the window's own top,
 * and below the top of each ancestor that scrolls. Build's tree panel
 * scrolls inside itself, and the page's content area, which starts under
 * the top bar, scrolls around it, so either can hide the top of a folder
 * that is still inside the window.
 */
function visibleTopFor(element: HTMLElement): number {
  let visibleTop = 0;
  for (let ancestor = element.parentElement; ancestor; ancestor = ancestor.parentElement) {
    const { overflowY } = getComputedStyle(ancestor);
    if (overflowY === 'auto' || overflowY === 'scroll') {
      visibleTop = Math.max(visibleTop, ancestor.getBoundingClientRect().top);
    }
  }
  return visibleTop;
}

/**
 * The policy tree as a first-class way in, beside search. The top level
 * is a grid of programs; inside one, a folder is a breadcrumb, its name,
 * and a single list — subfolders that open, then parameters that add.
 * One way to move (the breadcrumb), one list to read.
 */
export function PolicyBrowserView({
  placeholder,
  roots,
  trail,
  folders,
  parameters,
  count,
  draftPaths,
  onNavigate,
  onAdd,
  onClose,
  closeLabel,
  valueFor,
  valuesLoading = false,
  valuesNotice = null,
  heading = 'Browse the policy tree',
  topLabel = 'All programs',
}: PolicyBrowserViewProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();
  const current = trail[trail.length - 1];
  const ancestors = trail.slice(0, -1);

  // Deep in a long folder, opening the next one, or going back to the top
  // level, should show its top. The heading marks that top, also while a
  // level loads. 'nearest' moves the panel and the page only as far as each
  // needs.
  useEffect(() => {
    const levelTop = headingRef.current;
    if (
      levelTop &&
      levelTop.getBoundingClientRect().top - PANEL_PADDING_PX < visibleTopFor(levelTop)
    ) {
      levelTop.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [current?.name]);

  return (
    <section aria-labelledby={headingId}>
      {/* The page's Search | Browse switch already names this view;
          the heading stays for assistive tech and the landmark's name.
          It is also what scrolls into view: the tree shows only in Build's
          tree panel, so the scroll stops with the panel's top in view. */}
      <h2
        ref={headingRef}
        id={headingId}
        className="tw:sr-only"
        style={{ scrollMarginTop: PANEL_PADDING_PX }}
      >
        {heading}
      </h2>

      {placeholder ? (
        placeholder
      ) : !current ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))',
            gap: spacing.md,
          }}
        >
          {roots.map((node) => (
            <FolderCard
              key={node.name}
              node={node}
              count={count(node.name)}
              onOpen={() => onNavigate(node.name)}
            />
          ))}
        </div>
      ) : (
        <div>
          {/* A breadcrumb that wraps keeps the button beside its first row. On a
              phone the button is 40px to press, and its margins keep the row
              as tall as its text. */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: spacing.sm,
              marginBottom: spacing.xs,
            }}
          >
            <nav aria-label="Policy tree location" style={{ flex: 1, minWidth: 0 }}>
              <ol
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '2px 4px',
                  lineHeight: 1.4,
                  // The first row is as tall as the close button, so the two
                  // line up.
                  minHeight: 24,
                  margin: 0,
                  padding: '2px 0',
                  listStyle: 'none',
                  fontSize: typography.fontSize.sm,
                }}
              >
                <Crumb label={topLabel} onOpen={() => onNavigate(null)} />
                {ancestors.map((node) => (
                  <Crumb key={node.name} label={node.label} onOpen={() => onNavigate(node.name)} />
                ))}
              </ol>
            </nav>
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className="tw:cursor-pointer tw:bg-transparent tw:text-gray-500 tw:hover:bg-gray-100 tw:max-sm:-m-sm tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
              style={{
                display: 'inline-flex',
                flexShrink: 0,
                padding: spacing.xs,
                border: 'none',
                borderRadius: spacing.radius.container,
              }}
            >
              <IconX size={16} />
            </button>
          </div>

          <h3
            style={{
              margin: `0 0 ${spacing.lg}`,
              fontSize: typography.fontSize['2xl'],
              fontWeight: typography.fontWeight.semibold,
              letterSpacing: '-0.01em',
              color: colors.text.primary,
            }}
          >
            {current.label}
          </h3>

          {valuesNotice && <div style={{ marginBottom: spacing.md }}>{valuesNotice}</div>}

          <div
            style={{
              border: `1px solid ${colors.border.light}`,
              borderRadius: spacing.radius.feature,
              background: colors.background.primary,
              overflow: 'hidden',
            }}
          >
            {folders.map((node, i) => (
              <FolderRow
                key={node.name}
                node={node}
                count={count(node.name)}
                divided={i > 0}
                onOpen={() => onNavigate(node.name)}
              />
            ))}
            {parameters.map((node, i) => (
              <ParameterRow
                key={node.name}
                node={node}
                value={valueFor(node.name)}
                valueLoading={valuesLoading}
                inDraft={draftPaths.has(node.name)}
                divided={folders.length > 0 || i > 0}
                onAdd={() => onAdd(node.name)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

/** The policy browser over the whole metadata tree (the v1 routes). */
export default function PolicyBrowser({
  tree,
  addablePaths,
  draftPaths,
  path,
  onNavigate,
  onAdd,
  onClose,
  closeLabel,
  valueFor,
  heading,
  topLabel,
}: PolicyBrowserProps) {
  const index = useMemo(
    () => (tree ? buildPolicyTreeIndex(tree, addablePaths) : null),
    [tree, addablePaths]
  );
  // A path the tree does not hold (stale, or a search folder the tree
  // groups differently) falls back to the top level rather than a blank.
  const folder = path && index?.nodes.get(path) ? path : null;
  const trail = useMemo(() => (index && folder ? folderTrail(index, folder) : []), [index, folder]);
  const contents = useMemo(
    () => (index && folder ? folderContents(index, folder) : null),
    [index, folder]
  );

  return (
    <PolicyBrowserView
      placeholder={
        index ? null : (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: spacing.sm,
              padding: spacing['3xl'],
              border: `1px dashed ${colors.border.medium}`,
              borderRadius: spacing.radius.feature,
              fontSize: typography.fontSize.sm,
              color: colors.text.secondary,
            }}
          >
            <Spinner size="sm" />
            Loading the policy tree…
          </div>
        )
      }
      roots={index?.roots ?? []}
      trail={trail}
      folders={contents?.folders ?? []}
      parameters={contents?.parameters ?? []}
      count={(node) => index?.counts.get(node) ?? 0}
      draftPaths={draftPaths}
      onNavigate={onNavigate}
      onAdd={onAdd}
      onClose={onClose}
      closeLabel={closeLabel}
      valueFor={valueFor}
      heading={heading}
      topLabel={topLabel}
    />
  );
}

/** The abbreviation that ends a folder's name: "IRS" of "Internal Revenue Service (IRS)". */
export function folderAbbreviation(label: string): string | undefined {
  // One word with two capitals or more, so "(extended)" is not one.
  return label.match(/\(([^\s()]*[A-Z][^\s()]*[A-Z][^\s()]*)\)$/)?.[1];
}

function Crumb({ label, onOpen }: { label: string; onOpen: () => void }) {
  const abbreviation = folderAbbreviation(label);
  return (
    <li style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
      <button
        type="button"
        onClick={onOpen}
        aria-label={abbreviation && label}
        className="tw:cursor-pointer tw:text-gray-500 tw:underline-offset-2 tw:hover:text-primary-700 tw:hover:underline"
        style={{
          padding: 0,
          border: 'none',
          background: 'transparent',
          font: 'inherit',
          textAlign: 'left',
        }}
      >
        {/* On a phone, where long names wrap, only the abbreviation. */}
        {abbreviation ? (
          <>
            <span className="tw:max-sm:hidden">{label}</span>
            <span className="tw:sm:hidden">{abbreviation}</span>
          </>
        ) : (
          label
        )}
      </button>
      <IconChevronRight
        size={13}
        aria-hidden
        style={{ color: colors.text.tertiary, flexShrink: 0 }}
      />
    </li>
  );
}
