/**
 * The kinds of source that cite PolicyEngine. Each citation in
 * citations.json names one, and the citations page draws a section per kind
 * in this order.
 */
export const CITATION_CATEGORIES = [
  {
    id: "government",
    label: "Government",
    description: "Legislatures, agencies and elected officials",
  },
  {
    id: "research",
    label: "Academic and research",
    description: "Universities, journals and research institutes",
  },
  {
    id: "think-tank",
    label: "Think tanks and nonprofits",
    description: "Policy organizations and advocacy groups",
  },
  {
    id: "news",
    label: "News and media",
    description: "Newspapers, broadcasters and online media",
  },
] as const;

export type CitationCategory = (typeof CITATION_CATEGORIES)[number]["id"];

export function isCitationCategory(value: unknown): value is CitationCategory {
  return CITATION_CATEGORIES.some((category) => category.id === value);
}
