import { useState } from 'react';
import { colors, spacing, typography } from '@/designTokens';
import { NO_OPTIONS, shownHeading, type NameBlock } from '@/libs/flagship/nameLabels';

/** A list longer than this shows its first options, then a way to see the rest. */
const SHOWN_OPTIONS = 8;
/** One or two options past the first SHOWN_OPTIONS show too, rather than a row that says so. */
const SPARE_OPTIONS = 2;

/** The dot before an option, wherever the app writes a list's options out. */
export function OptionDot() {
  return (
    <span
      style={{
        flexShrink: 0,
        width: 5,
        height: 5,
        borderRadius: '50%',
        background: colors.gray[400],
      }}
    />
  );
}

/**
 * How a long list shows: 'button', its first options and a button for the
 * rest; 'text', how many more there are, where a button can't go; or 'all'
 * of them, as a change to a list does.
 */
export type ListRest = 'button' | 'text' | 'all';

/** One list's options, an option a row after a dot, under its heading and its name. */
function BulletedList({
  block,
  first,
  heading,
  rest,
}: {
  block: NameBlock;
  first: boolean;
  /** Its heading, unless the block before it shows the same one. */
  heading?: string;
  rest: ListRest;
}) {
  const [expanded, setExpanded] = useState(false);
  const { listName, labels } = block;
  const long = rest !== 'all' && labels.length > SHOWN_OPTIONS + SPARE_OPTIONS;
  const shown = long && !expanded ? labels.slice(0, SHOWN_OPTIONS) : labels;
  const hidden = labels.length - SHOWN_OPTIONS;
  return (
    <span
      style={{
        display: 'block',
        // A new heading stands further off than the next list under one heading.
        marginTop: heading && !first ? spacing.xs : undefined,
      }}
    >
      {heading && <span style={{ display: 'block' }}>{heading}</span>}
      {listName && (
        // The text's own color, so a changed value's tells what changed, not where.
        <span style={{ display: 'block', color: colors.text.primary }}>{`${listName}:`}</span>
      )}
      {labels.length > 0 ? (
        // Spans with a list's roles: a <ul> can't go in a button or in a row of text.
        <span role="list" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {shown.map((label, index) => (
            <span
              key={index}
              role="listitem"
              style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}
            >
              {/* As tall as a row of text, so the dot sits at its middle. */}
              <span
                aria-hidden
                style={{ display: 'flex', flexShrink: 0, alignItems: 'center', height: '1lh' }}
              >
                <OptionDot />
              </span>
              <span style={{ minWidth: 0 }}>{label}</span>
            </span>
          ))}
        </span>
      ) : (
        !block.heading && NO_OPTIONS
      )}
      {long &&
        (rest === 'text' ? (
          <span style={{ display: 'block' }}>{`and ${hidden} more`}</span>
        ) : (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded((open) => !open)}
            className="tw:cursor-pointer tw:underline-offset-2 tw:hover:underline"
            style={{
              marginTop: 2,
              padding: 0,
              border: 'none',
              background: 'transparent',
              font: 'inherit',
              fontWeight: typography.fontWeight.medium,
              color: colors.primary[700],
              textAlign: 'left',
            }}
          >
            {expanded ? 'Show fewer' : `Show ${hidden} more`}
          </button>
        ))}
    </span>
  );
}

/**
 * The one way the app writes out a list's options: an option a row after
 * a dot, as Build's "Current law" box shows them, never comma-separated.
 * Each block is a list under its heading: "Removed", then what a change
 * takes out. Several lists changed alike share one heading, each under its
 * name and a colon. A list reads from the left wherever it sits; `rest`
 * says how a long one shows.
 */
export default function BulletedLists({
  blocks,
  rest = 'button',
}: {
  blocks: readonly NameBlock[];
  rest?: ListRest;
}) {
  return (
    <span
      data-bulleted-lists
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        textAlign: 'left',
        whiteSpace: 'normal',
        // A code has no spaces: it wraps rather than running past its column.
        overflowWrap: 'anywhere',
      }}
    >
      {blocks.map((block, index) => (
        <BulletedList
          key={index}
          block={block}
          first={index === 0}
          heading={shownHeading(blocks, index)}
          rest={rest}
        />
      ))}
    </span>
  );
}
