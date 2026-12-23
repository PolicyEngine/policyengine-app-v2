/**
 * Whether the Reforms page's search holds for a text: every word of the
 * search is in it, in any order and either case. An empty search holds for
 * every text.
 */
export function matchesLibrarySearch(query: string, text: string): boolean {
  const searchedText = text.toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => searchedText.includes(word));
}
