/**
 * Finds what a draft post still has to fill in.
 *
 * A placeholder in a post is written `[[FILL: what goes here]]`, in the
 * article, in its chart blocks and in its posts.json entry. `findMarkers`
 * finds every marker, half-edited ones included. `findGaps` finds a figure
 * left out without a marker: an empty table cell, or a chart row with no
 * value whose label doesn't say the figure is withheld.
 */

import { CHART_FENCE } from "@/components/blog/chartReadingText";

const MARKERS = [
  // `[[FILL`, or any `FILL:` whose brackets an edit broke.
  /\[\[\s*FILL\b[^\]\n]*\]{0,2}|\bFILL\s*:[^\]\n]*\]{0,2}/gi,
  // Notes to self in other formats, but not a link's text.
  /\[(?:TBC|TODO|CHECK|PENDING|Pending)\b[^\]\n]*\](?!\()/g,
];

export function findMarkers(text: string): string[] {
  return MARKERS.flatMap((marker) => text.match(marker) ?? []);
}

interface ChartLike {
  title?: string;
  xKey?: string;
  series?: { key: string }[];
  data?: Record<string, unknown>[];
}

const saysWithheld = (text: unknown) =>
  typeof text === "string" && /withheld/i.test(text);

function chartGaps(raw: string): string[] {
  const spec = JSON.parse(raw) as ChartLike;
  const { xKey, series, data } = spec;
  if (!xKey || !series || !data) return [];
  return data
    .filter(
      (row) =>
        series.some((s) => row[s.key] === undefined) &&
        !saysWithheld(row[xKey]),
    )
    .map((row) => `${spec.title ?? "chart"}: no value at ${row[xKey]}`);
}

/** A row's cells, without the empty strings outside its outer pipes. */
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

function tableGaps(markdown: string): string[] {
  const lines = markdown.replace(CHART_FENCE, "").split(/\r?\n/);
  return lines.flatMap((line, i) => {
    if (!line.trim().startsWith("|")) return [];
    // A header row is the one above the dashes.
    const isDashes = (l: string | undefined) =>
      l !== undefined && /^\|[\s|:-]+$/.test(l.trim());
    if (isDashes(line) || isDashes(lines[i + 1])) return [];
    const row = cells(line);
    return row.includes("") ? [`table row "${row[0]}": an empty cell`] : [];
  });
}

/** Figures left out without a marker. A withheld one reads "withheld". */
export function findGaps(markdown: string): string[] {
  return [
    ...[...markdown.matchAll(CHART_FENCE)].flatMap((m) => chartGaps(m[1])),
    ...tableGaps(markdown),
  ];
}
