import BulletedLists from '@/components/flagship/BulletedLists';

/** The heading of the column that says what a value grows with. */
export const INDEXED_TO = 'Indexed to';

/**
 * What a value is indexed to, in the "Indexed to" column of a report's table
 * and of Build's: the index's name, or, for several, a row for each.
 */
export default function IndexedTo({ names }: { names: readonly string[] }) {
  if (names.length > 1) {
    return <BulletedLists blocks={[{ labels: [...names] }]} rest="all" />;
  }
  const [name = ''] = names;
  // An index whose name isn't loaded shows its path, which has no spaces to wrap at.
  const isPath = name.includes('.') && !name.includes(' ');
  return isPath ? <span style={{ overflowWrap: 'anywhere' }}>{name}</span> : <>{name}</>;
}
