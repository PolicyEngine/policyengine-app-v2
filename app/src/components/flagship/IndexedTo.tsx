import type { ComponentProps } from 'react';
import BulletedLists from '@/components/flagship/BulletedLists';
import { colors } from '@/designTokens';

/** The heading of the column that says what a value grows with. */
export const INDEXED_TO = 'Indexed to';

/** What a click on an index opens and closes. */
export interface IndexedValuesLink {
  /** The parameter whose values it opens, for assistive technology. */
  parameter: string;
  open: boolean;
  onToggle: () => void;
}

/** An index as a link, in a changed amount's green: to the values it gives, or to change it. */
export function IndexLink(props: ComponentProps<'button'>) {
  return (
    <button
      type="button"
      {...props}
      className="tw:cursor-pointer tw:underline-offset-2 tw:hover:underline"
      style={{
        maxWidth: '100%',
        padding: 0,
        border: 'none',
        background: 'transparent',
        font: 'inherit',
        textAlign: 'inherit',
        color: colors.primary[700],
      }}
    />
  );
}

/**
 * What a value is indexed to, in the "Indexed to" column of a report's table
 * and of Build's: the index's name, or, for several, a row for each. With a
 * `link`, it opens the values the index gives.
 */
export default function IndexedTo({
  names,
  link,
}: {
  names: readonly string[];
  link?: IndexedValuesLink;
}) {
  const [name = ''] = names;
  // An index whose name isn't loaded shows its path, which has no spaces to wrap at.
  const isPath = name.includes('.') && !name.includes(' ');
  const shown =
    names.length > 1 ? (
      <BulletedLists blocks={[{ labels: [...names] }]} rest="all" />
    ) : isPath ? (
      <span style={{ overflowWrap: 'anywhere' }}>{name}</span>
    ) : (
      name
    );
  if (!link) {
    return <>{shown}</>;
  }
  return (
    <IndexLink
      aria-label={`${names.join(', ')}: indexed values of ${link.parameter}`}
      aria-expanded={link.open}
      onClick={link.onToggle}
    >
      {shown}
    </IndexLink>
  );
}
