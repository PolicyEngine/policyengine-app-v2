# Research Content Structure Guide

## Purpose
This skill orientates contributors to how PolicyEngine structures articles and interactive applications for the Research page. Tools (apps that work for any household under current law) list under Tools instead; see "Tools stay off the Research page" below.

## Overview

PolicyEngine uses two separate JSON files to manage content:
- **`posts.json`** - Stores research articles and blog posts
- **`apps.json`** - Stores interactive applications and calculators

## Content Structure

### Articles (`posts.json`)

Articles are blog posts and research pieces. Each entry includes:

**Required fields:**
- `title` - Article title
- `description` - Brief summary
- `date` - Publication date (YYYY-MM-DD or YYYY-MM-DD HH:MM:SS)
- `filename` - Markdown filename (e.g., `article-slug.md`)
- `image` - Image filename from `/public/images/posts/`
- `authors` - Array of author IDs (must match entries in `authors.json`)
- `tags` - Array of tags (location tags like `us`, `uk` and topic tags like `policy`, `featured`)

**Example:**
```json
{
  "title": "How removing the two-child benefit limit would affect the UK",
  "description": "Removing the two-child limit would cost £2.8 billion in 2026-27 and reduce child poverty by 15.7%.",
  "date": "2025-10-06 11:00:00",
  "tags": ["uk", "policy", "featured"],
  "authors": ["vahid-ahmadi"],
  "filename": "uk-two-child-limit.md",
  "image": "uk-reeves.jpg"
}
```

### Interactive Apps (`apps.json`)

Interactive applications and calculators that can be embedded on the site. Each entry includes:

**Required fields:**
- `type` - Embedding method (see types below)
- `slug` - URL-safe identifier (becomes `/{countryId}/{slug}`)
- `title` - App title
- `description` - Brief summary
- `source` - URL of the hosted application
- `tags` - Array of tags (location and topic)
- `countryId` - Country code (`us`, `uk`, etc.) - used for routing

**Optional field (for tools):**
- `toolsMenu` - `{ "label": "..." }` marks the entry as a tool and lists it in the header Tools menus and the homepage Tools grid under that label. Never combine it with `displayWithResearch`.

**Optional fields (for Research page display):**
- `displayWithResearch` - Boolean flag to show on Research page alongside articles
- `image` - Image filename from `/public/images/posts/` (required if `displayWithResearch` is true)
- `date` - Publication date (YYYY-MM-DD) (required if `displayWithResearch` is true)
- `authors` - Array of author IDs (required if `displayWithResearch` is true)

**Important:** If `displayWithResearch: true` is set but required fields (`image`, `date`, `authors`) are missing, a console error will be logged.

**Example (tool, listed under Tools):**
```json
{
  "type": "iframe",
  "slug": "aca-calc",
  "title": "ACA calculator",
  "description": "See what a household would pay for its benchmark marketplace plan in 2026 and 2027 under current law, and in 2027 under H.R. 1834, which would revive the enhanced premium tax credits.",
  "source": "https://aca-calc.vercel.app/?embedded=true",
  "tags": ["us", "healthcare", "policy", "interactives"],
  "countryId": "us",
  "toolsMenu": { "label": "ACA calculator" }
}
```

**Example (app displayed on Research page):**
```json
{
  "type": "iframe",
  "slug": "two-child-limit-comparison",
  "title": "Two-child limit calculator",
  "description": "Explore policy reforms to the two-child benefit limit and their impacts on households, government spending, and child poverty.",
  "source": "https://uk-two-child-limit-app.vercel.app",
  "tags": ["uk", "featured", "policy", "interactives"],
  "countryId": "uk",
  "displayWithResearch": true,
  "image": "young-child-exemption-two-child-limit.jpg",
  "date": "2025-10-28",
  "authors": ["vahid-ahmadi"]
}
```

## App Types

The `type` field determines how the interactive is embedded:

### `streamlit`
For Streamlit apps hosted on `*.streamlit.app`. The app is embedded with `?embedded=true` appended.
- Use for: Streamlit-based calculators and tools
- Source URL pattern: `https://*.streamlit.app`

### `iframe`
For standard iframe embeds. The source URL is embedded directly as-is.
- Use for: Any web app that works in a standard iframe
- **Most common and versatile option**
- Can be used for standalone apps or apps displayed on the Research page

### `obbba-iframe`
For OBBBA-specific interactive visualizations requiring special handling.
- Use for: OBBBA scatter plots and related visualizations
- Source URL pattern: `https://policyengine.github.io/obbba-*`

### `custom`
For apps requiring custom React component handling (advanced use case).
- Requires additional `component` field specifying the component name
- Rarely used

## Routing

**No custom react-router-dom configuration needed!**

Apps are automatically routed based on their JSON configuration:
- Route pattern: `/{countryId}/{slug}`
- Example: An app with `countryId: "us"` and `slug: "aca-calc"` becomes `/us/aca-calc`
- The country ID is used to restrict access (users accessing wrong country are auto-redirected)

## Research Page Display

Both articles and interactive apps can appear on the Research page (`/us/research`, `/uk/research`, etc.):

**Articles:** Automatically appear (from `posts.json`)

**Interactive apps**

To list an app in Research, use an entry without `toolsMenu` and set these fields.

1. Set `displayWithResearch: true`
2. Add `image` field (filename from `/public/images/posts/`)
3. Add `date` field (YYYY-MM-DD)
4. Add `authors` array (author IDs from `authors.json`)

**Tools stay off the Research page.** A tool works for any household under current law, and the Research page holds work on one policy, bill, event or finding. An entry with `toolsMenu` lists under Tools (the header menus and the homepage Tools grid), so leave `displayWithResearch` off it. `posts-and-apps-data.test.ts` fails if a tool sets both.

The Research listing accepts any app type that meets these requirements. The `type` field determines how the app is embedded.

## Quick Reference

| To add... | File | Required fields | Optional |
|-----------|------|----------------|----------|
| Blog article | `posts.json` | title, description, date, filename, image, authors, tags | - |
| Interactive app (standalone) | `apps.json` | type, slug, title, description, source, tags, countryId | - |
| Interactive app (on Research page) | `apps.json` | type, slug, title, description, source, tags, countryId, displayWithResearch, image, date, authors | - |

## Common Workflows

### Adding a blog article
1. Create markdown file in `/src/data/posts/articles/{slug}.md`
2. Add image to `/public/images/posts/{image-name}.jpg`
3. Add entry to `posts.json` with all required fields
4. Article appears automatically on Research page

### Adding a standalone interactive
1. Host the app externally (Streamlit, Vercel, etc.)
2. Add entry to `apps.json` with appropriate `type` (usually `iframe` or `streamlit`)
3. App is accessible at `/{countryId}/{slug}`

### Adding an interactive to Research page

Use this workflow for entries without `toolsMenu`.

1. Host the app externally
2. Add image to `/public/images/posts/{image-name}.jpg`
3. Add entry to `apps.json` with appropriate `type` (usually `iframe`)
4. Set `displayWithResearch: true`
5. Include all research metadata: `image`, `date`, `authors`
6. Appears on Research page alongside articles

## Best Practices

- **Slugs**: Use lowercase with hyphens (e.g., `two-child-limit-comparison`)
- **Images**: Use descriptive names, store in `/public/images/posts/`
- **Tags**: Include both location (`us`, `uk`) and topic tags (`policy`, `featured`, `interactives`)
- **Type selection**: Use `iframe` for most embeds, `streamlit` for Streamlit apps, `obbba-iframe` for OBBBA visualizations
- Follow the [Research Page Display](#research-page-display) requirements when listing an app with research
- **Country routing**: Always set correct `countryId` - users accessing wrong country are auto-redirected
- **Validation**: If you set `displayWithResearch: true`, make sure to include `image`, `date`, and `authors` to avoid console errors
