# Chart and visualization standards

This skill ensures consistent chart styling across PolicyEngine visualizations.

## Chart libraries

- **Recharts** (default) — used for all standard charts (bar, line, area, stacked bar)
- **Plotly** (exceptions only, on the website) — notebook embedded JSON and legacy blog posts
- **Canvas** (exceptions only) — a chart with tens of thousands of marks, which are too many elements for Recharts on a phone (see [Canvas charts](#canvas-charts))
- **Blog posts on policyengine.org** — ` ```chart ` blocks, rendered by the website with the ui-kit chart defaults (see [Blog post charts](#blog-post-charts))

## Recharts chart pattern

### Required imports

```tsx
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { colors } from "@/designTokens/colors";
import { spacing } from "@/designTokens/spacing";
import { ChartContainer } from "@/components/ChartContainer";
import {
  ChartWatermark,
  ImpactTooltip,
  TOOLTIP_STYLE,
} from "@/components/charts";
import { getValueBarLayout } from "@/components/flagship/report/charts/barLayout";
import { ReportBarLabel } from "@/components/flagship/report/charts/ReportBarLabel";
import {
  downloadCsv,
  getClampedChartHeight,
  RECHARTS_FONT_STYLE,
} from "@/utils/chartUtils";
```

### Chart container pattern

Always wrap charts in `ChartContainer` for consistent styling:

```tsx
<ChartContainer title={getChartTitle()} onDownloadCsv={handleDownloadCsv}>
  <Stack gap={spacing.sm}>
    <ResponsiveContainer width="100%" height={chartHeight}>
      <BarChart
        data={chartData}
        margin={{ top: 20, right: 20, bottom: 30, left: 20 }}
      >
        <XAxis dataKey="name" style={RECHARTS_FONT_STYLE} />
        <YAxis style={RECHARTS_FONT_STYLE} />
        <Tooltip content={<ImpactTooltip />} />
        <Bar
          dataKey="value"
          label={<ReportBarLabel data={chartData} layout={layout} />}
        >
          {chartData.map((entry, i) => (
            <Cell
              key={i}
              fill={entry.value < 0 ? colors.gray[600] : colors.primary[500]}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
    <ChartWatermark />
    {description}
  </Stack>
</ChartContainer>
```

### Shared chart components

Located in `app/src/components/charts/`, except `ReportBarLabel`, which is in `app/src/components/flagship/report/charts/`:

| Component        | Purpose                             | Used by                                    |
| ---------------- | ----------------------------------- | ------------------------------------------ |
| `ChartWatermark` | PolicyEngine logo below chart       | All Recharts charts                        |
| `ImpactTooltip`  | Tooltip with bold name + hover text | Poverty, inequality, distributional charts |
| `ReportBarLabel` | Formatted value above/below bars    | Poverty, inequality, distributional charts |
| `TOOLTIP_STYLE`  | Shared tooltip container CSS        | All Recharts custom tooltips               |

`ReportBarLabel` takes the chart's `layout` from `getValueBarLayout(values, labels, plotSize)` (`barLayout.ts`), which points each label away from zero and leaves room for it in the axis domain.

For charts with unique tooltip formats (earnings, MTR, winners/losers, historical), create a local tooltip component using `TOOLTIP_STYLE`:

```tsx
function CustomTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const data = payload[0].payload;
  return (
    <div style={TOOLTIP_STYLE}>
      <p style={{ fontWeight: 600, margin: 0 }}>{data.name}</p>
      <p style={{ margin: "4px 0 0", fontSize: 13, whiteSpace: "pre-wrap" }}>
        {data.detail}
      </p>
    </div>
  );
}
```

### Recharts font style

Always apply `RECHARTS_FONT_STYLE` to axes for consistent typography:

```tsx
<XAxis dataKey="name" style={RECHARTS_FONT_STYLE} />
<YAxis style={RECHARTS_FONT_STYLE} tickFormatter={formatValue} />
```

### Responsive height

```tsx
import { useMediaQuery, useViewportSize } from "@mantine/hooks";
import { getClampedChartHeight } from "@/utils/chartUtils";

const mobile = useMediaQuery("(max-width: 768px)");
const { height: viewportHeight } = useViewportSize();
const chartHeight = getClampedChartHeight(viewportHeight, mobile);
```

## Color semantics

### Bar/data colors

| Scenario                         | Color Token           | Hex              |
| -------------------------------- | --------------------- | ---------------- |
| Positive change (gains, winners) | `colors.primary[500]` | `#319795` (teal) |
| Negative change (losses, losers) | `colors.gray[600]`    | `#4B5563`        |
| Neutral/baseline                 | `colors.gray[300]`    | `#D1D5DB`        |
| Error/warning states             | `colors.error`        | `#EF4444`        |
| Success states                   | `colors.primary[500]` | `#319795`        |

### Dynamic color assignment (Recharts)

```tsx
import { Cell } from "recharts";

<Bar dataKey="value">
  {chartData.map((entry, i) => (
    <Cell
      key={i}
      fill={entry.value < 0 ? colors.gray[600] : colors.primary[500]}
    />
  ))}
</Bar>;
```

## Hover text / tooltips

### Recharts tooltips

Use JSX tooltips with `white-space: pre-wrap` for line breaks. The `wordWrap` utility in `chartMessages.ts` returns `\n` characters.

```tsx
<p style={{ whiteSpace: "pre-wrap" }}>{data.hoverText}</p>
```

### Plotly hover templates (exceptions only)

For the remaining Plotly charts, convert `\n` to `<br>` at point of use:

```tsx
customdata: labels.map((x, i) =>
  hoverMessage(x, values[i]).replaceAll("\n", "<br>"),
);
```

## Chart title pattern

Generate dynamic titles that describe the reform's impact:

```tsx
const getChartTitle = () => {
  const change = calculateChange();
  const signTerm = change > 0 ? "increase" : "decrease";

  if (change === 0) {
    return `This reform would have no effect on ${metric}`;
  }
  return `This reform would ${signTerm} ${metric} by ${formatValue(change)}`;
};
```

## CSV export pattern

Always provide CSV download functionality:

```tsx
import { downloadCsv } from "@/utils/chartUtils";

const handleDownloadCsv = () => {
  const csvData = Object.entries(dataObject).map(([key, value]) => [
    `Label ${key}`,
    value.toString(),
  ]);
  downloadCsv(csvData, "descriptive-filename.csv");
};
```

## Description pattern

Add explanatory text below charts:

```tsx
const description = (
  <Text size="sm" c="dimmed">
    PolicyEngine sorts households into ten equally-populated groups...
  </Text>
);
```

## Plotly exceptions

These charts remain on Plotly (`react-plotly.js`):

| Chart                                               | Reason                                                                   |
| --------------------------------------------------- | ------------------------------------------------------------------------ |
| `website/src/components/blog/MarkdownFormatter.tsx` | Legacy posts embed native Plotly JSON; new posts use ` ```chart ` blocks |
| `website/src/components/blog/NotebookRenderer.tsx`  | Notebooks embed native Plotly JSON                                       |

Both draw Plotly through the blog's `LazyPlot`, which loads `react-plotly.js` only in the browser:

```tsx
import { LazyPlot } from "./LazyPlot";

<LazyPlot
  data={chartData}
  layout={layout}
  config={{ displayModeBar: false, responsive: true }}
  style={{ width: "100%" }}
  useResizeHandler
/>;
```

## Canvas charts

A US nationwide or state report's charts of survey households (`HouseholdIncomeChart.tsx`,
`HouseholdDistrictChart.tsx` and `HouseholdChangeChart.tsx`) draw one circle for each household on a
canvas: tens of thousands for the nation, over 160,000 for California. For a chart like them:

- Draw the marks on the canvas, and everything with text (axis, legend, card) as HTML, with
  `TOOLTIP_STYLE` for the card. Give the canvas `role="img"` and an `aria-label`.
- Scale the canvas by `window.devicePixelRatio`, and draw all the marks of one color in one path.
- Place the marks in a Web Worker (`useCircleLayout.ts`), so the page keeps answering.
- Find the mark under the pointer by its position, with a wider reach for a finger than a mouse
  (`useHouseholdCard.ts`).
- Draw a chart that doesn't zoom with `HouseholdCanvas.tsx`, which joins the canvas, the card and its
  ring, rather than with a copy of that code.
- Give a map `useMapZoom` and `MapZoomControls`, as the app's other maps have. A state report's chart
  by district puts the buttons in a band `MAP_ZOOM_CONTROLS_BOTTOM` tall above the map, since a
  state's cells can reach its top left corner, and before the map in the page, so that the household
  card is drawn over them.
- It has no `ChartContainer` and no CSV download.

## Blog post charts

Posts draw charts as ` ```chart ` fenced blocks holding a JSON spec.
`website/src/components/blog/BlogChart.tsx` parses each block and wraps it in a figure with
title, subtitle, watermark and source line. `bar` (in `BlogChart.tsx`), `line`
(`BlogLineChart.tsx`) and `waterfall` (`BlogWaterfallChart.tsx`) draw with Recharts, Inter,
the `--chart-*` tokens and ui-kit's shared axis, grid, tooltip and legend styles. `stateMap` (`BlogStateMap.tsx`) draws an 11 by
8 tile grid shaded from `--background` to `--primary`. `heatmap` (`BlogHeatmap.tsx`) draws a shaded table
of one value per row and column pair. Each file's header comment documents
its spec.

- Put data and labels in the spec, never styling. Pick series colors by token name:
  `primary`, `secondary`, `tertiary`, `quaternary`, `quinary` or `negative`. `positive` maps
  to `--success`, which the website does not define, so it falls back to the series palette.
- Do not add matplotlib PNGs or Plotly JSON to new posts. When a post needs a chart type the
  website lacks (a line or scatter chart, say), add the type to `website/src/components/blog/`
  with tests before the post uses it.
- `line` draws series against a numeric x axis, such as a tax or benefit schedule by income.
  Give it the exact breakpoints plus regular points (every £100, say) so the tooltip has detail
  without drawing anything inexact. `"step": true` holds a series' value to the next point, for
  marginal rates; `markers` label named x values in a strip above the plot; `xFormat` formats
  the x axis; `"yIncludesZero": false` fits the y axis to levels far from zero.
- `stateMap` can shade some states gray with a label of their own (`setApart`), such as states
  whose zero means they have no tax rather than no deduction. A view's `detailKey` adds a short
  text from each row to the tooltip, such as the rule behind the value, and its `tooltip` lists
  labelled values to show there in place of the view's own.
- A `line` chart's view can carry a `note`, shown in a box below the chart, to explain that view.
- `format` and `xFormat` take `"separator": true` to group thousands (£13,036).
- A `bar` chart with several series can set `"valueLabels": false` when the labels above the
  bars would overlap; the tooltip still gives each value.
- `website/src/__tests__/components/blog-chart-posts.test.ts` fails CI when a post's chart
  block does not parse. Keep the chart's numbers identical to the tables and text beside it.
- The website builds Tailwind with the `tw:` prefix, so ui-kit components that rely on
  unprefixed utility classes render unstyled there. Style blog chart parts inline with the
  `:root` token variables (`--chart-1`, `--foreground`, `--muted-foreground`, `--border`,
  `--font-sans`).
- For a newsletter or social image of a chart, screenshot the chart as the live post renders
  it (headless Chromium at 2x) instead of re-plotting it.

## Anti-patterns

```tsx
// WRONG - Hardcoded colors
fill="#319795"
fill={value > 0 ? 'green' : 'red'}

// CORRECT - Token colors
fill={colors.primary[500]}
fill={entry.value < 0 ? colors.gray[600] : colors.primary[500]}

// WRONG - Hardcoded dimensions
style={{ height: 500 }}

// CORRECT - Responsive height
<ResponsiveContainer width="100%" height={chartHeight}>

// WRONG - No container
<BarChart ... />

// CORRECT - With container
<ChartContainer title={title} onDownloadCsv={handleCsv}>
  <ResponsiveContainer ...>
    <BarChart ... />
  </ResponsiveContainer>
  <ChartWatermark />
</ChartContainer>

// WRONG - Using <br> in Recharts tooltip text
hoverText: message.replaceAll('\n', '<br>')

// CORRECT - Use \n with pre-wrap
<p style={{ whiteSpace: 'pre-wrap' }}>{data.hoverText}</p>

// WRONG - Inline tooltip styles
<div style={{ background: '#fff', border: '1px solid #E2E8F0', ... }}>

// CORRECT - Use shared TOOLTIP_STYLE
import { TOOLTIP_STYLE } from '@/components/charts';
<div style={TOOLTIP_STYLE}>
```
