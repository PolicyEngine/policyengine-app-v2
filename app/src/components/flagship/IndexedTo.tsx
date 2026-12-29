import BulletedLists from '@/components/flagship/BulletedLists';

/** The heading of the column that says what a value grows with. */
export const INDEXED_TO = 'Indexed to';

/**
 * What a value is indexed to, in the "Indexed to" column of a report's table
 * and of Build's: the index's name, or, for several, a row for each.
 */
export default function IndexedTo({ names }: { names: readonly string[] }) {
  return names.length > 1 ? (
    <BulletedLists blocks={[{ labels: [...names] }]} rest="all" />
  ) : (
    <>{names[0]}</>
  );
}
