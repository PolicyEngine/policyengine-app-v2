"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import HeroSection from "@/components/static/HeroSection";
import OptimisedImage from "@/components/ui/OptimisedImage";
import { Container } from "@/components/ui/Container";
import { Text } from "@/components/ui/Text";
import {
  CITATION_CATEGORIES,
  type CitationCategory,
} from "@/data/citationCategories";
import citationsData from "@/data/citations.json";
import { colors, spacing, typography } from "@/designTokens";

interface Citation {
  /** Headline or title of the citing article */
  title: string;
  /** Name of the outlet (e.g. "The New York Times") */
  outlet: string;
  /** Publication date in YYYY-MM-DD format. Sets the order; cards do not show it. */
  date: string;
  /** URL to the original article */
  url: string;
  /** Screenshot image filename in public/assets/citations/ */
  image: string;
  /** Tags for filtering (country + topic) */
  tags: string[];
  /** Kind of source, which sets the section the card appears in */
  category: CitationCategory;
  /** Whether to feature this citation prominently at the top */
  featured?: boolean;
}

const locationLabels: Record<string, string> = {
  all: "All",
  us: "US",
  uk: "UK",
  ca: "Canada",
  global: "Global",
};

function CitationCard({
  citation,
  large,
}: {
  citation: Citation;
  large?: boolean;
}) {
  return (
    <a
      href={citation.url}
      target="_blank"
      rel="noopener noreferrer"
      style={{
        textDecoration: "none",
        color: "inherit",
        height: "100%",
        display: "block",
      }}
    >
      <div
        style={{
          borderRadius: spacing.radius.container,
          overflow: "hidden",
          border: `1px solid ${colors.border.light}`,
          transition: "box-shadow 0.2s ease, transform 0.2s ease",
          cursor: "pointer",
          backgroundColor: colors.white,
          height: "100%",
          display: "flex",
          flexDirection: "column",
        }}
        className="tw:hover:shadow-lg tw:hover:-translate-y-0.5"
      >
        <div
          style={{
            width: "100%",
            flex: large ? "1 1 0" : undefined,
            aspectRatio: large ? undefined : "16 / 9",
            minHeight: large ? "200px" : undefined,
            backgroundColor: colors.gray[100],
            overflow: "hidden",
          }}
        >
          <OptimisedImage
            src={`/assets/citations/${citation.image}`}
            alt={`${citation.title} — ${citation.outlet}`}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
            onError={(e) => {
              const target = e.currentTarget;
              target.style.display = "none";
              const parent = target.parentElement;
              if (parent) {
                parent.style.display = "flex";
                parent.style.alignItems = "center";
                parent.style.justifyContent = "center";
                parent.style.padding = "24px";
                parent.innerHTML = `<span style="color: ${colors.gray[400]}; font-family: ${typography.fontFamily.primary}; font-size: 18px; font-weight: 600; text-align: center;">${citation.outlet}</span>`;
              }
            }}
          />
        </div>
        <div style={{ padding: spacing.lg }}>
          <Text
            size="xs"
            style={{
              color: colors.primary[600],
              fontWeight: 600,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              marginBottom: spacing.xs,
            }}
          >
            {citation.outlet}
          </Text>
          <Text
            size={large ? "md" : "sm"}
            style={{
              color: colors.gray[800],
              fontWeight: large ? 600 : 500,
              lineHeight: 1.4,
              display: "-webkit-box",
              WebkitLineClamp: large ? 4 : 3,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {citation.title}
          </Text>
        </div>
      </div>
    </a>
  );
}

function LocationFilter({
  selected,
  onChange,
  options,
}: {
  selected: string;
  onChange: (value: string) => void;
  options: string[];
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: spacing.xs,
        flexWrap: "wrap",
      }}
    >
      {options.map((option) => {
        const isActive = selected === option;
        return (
          <button
            key={option}
            type="button"
            onClick={() => onChange(option)}
            style={{
              padding: `${spacing.xs} ${spacing.md}`,
              borderRadius: "999px",
              border: `1px solid ${isActive ? colors.primary[500] : colors.border.light}`,
              backgroundColor: isActive ? colors.primary[500] : colors.white,
              color: isActive ? colors.white : colors.gray[600],
              fontSize: "14px",
              fontFamily: typography.fontFamily.primary,
              fontWeight: isActive ? 600 : 400,
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            {locationLabels[option] || option}
          </button>
        );
      })}
    </div>
  );
}

function FeaturedLayout({ citations }: { citations: Citation[] }) {
  const [hero, ...side] = citations;
  if (!hero) {
    return null;
  }

  if (side.length === 0) {
    return <CitationCard citation={hero} large />;
  }

  const topSide = side.slice(0, 2);
  const overflow = side.slice(2);

  return (
    <div
      style={{ display: "flex", flexDirection: "column", gap: spacing["2xl"] }}
    >
      <div
        style={{
          display: "flex",
          gap: spacing["2xl"],
        }}
        className="tw:max-md:flex-col"
      >
        {/* Large card on the left — takes 2/3 width */}
        <div style={{ flex: "2 1 0", minWidth: 0 }}>
          <CitationCard citation={hero} large />
        </div>

        {/* Two smaller cards stacked on the right — takes 1/3 width */}
        <div
          style={{
            flex: "1 1 0",
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
            gap: spacing["2xl"],
          }}
        >
          {topSide.map((citation, i) => (
            <CitationCard
              key={`side-${citation.url}-${i}`}
              citation={citation}
            />
          ))}
        </div>
      </div>

      {/* Any remaining featured citations flow into a grid below */}
      {overflow.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
            gap: spacing["2xl"],
          }}
        >
          {overflow.map((citation, i) => (
            <CitationCard
              key={`overflow-${citation.url}-${i}`}
              citation={citation}
            />
          ))}
        </div>
      )}
    </div>
  );
}

type CitationSectionSummary = {
  id: CitationCategory;
  label: string;
  citations: Citation[];
};

function CountBadge({ count }: { count: number }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        minWidth: "28px",
        padding: `2px ${spacing.sm}`,
        borderRadius: "999px",
        backgroundColor: colors.primary[50],
        color: colors.primary[700],
        fontSize: typography.fontSize.sm,
        fontWeight: 600,
        lineHeight: 1.4,
      }}
    >
      {count}
    </span>
  );
}

function SectionNav({ sections }: { sections: CitationSectionSummary[] }) {
  return (
    <nav
      aria-label="Citation sections"
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.lg,
        marginBottom: spacing["3xl"],
        borderRadius: spacing.radius.container,
        backgroundColor: colors.gray[50],
        border: `1px solid ${colors.border.light}`,
      }}
    >
      <Text
        span
        size="sm"
        style={{
          color: colors.gray[600],
          fontWeight: 600,
          marginRight: spacing.xs,
        }}
      >
        Jump to
      </Text>
      {sections.map(({ id, label, citations }) => (
        <a
          key={id}
          href={`#citations-${id}`}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: spacing.sm,
            padding: `${spacing.xs} ${spacing.md}`,
            borderRadius: "999px",
            backgroundColor: colors.white,
            color: colors.gray[800],
            fontFamily: typography.fontFamily.primary,
            fontSize: typography.fontSize.sm,
            fontWeight: 500,
            textDecoration: "none",
          }}
          className="tw:border tw:border-solid tw:border-gray-200 tw:hover:border-primary-500"
        >
          {label}
          <CountBadge count={citations.length} />
        </a>
      ))}
    </nav>
  );
}

function SectionHeader({
  id,
  label,
  description,
  count,
}: {
  id: CitationCategory;
  label: string;
  description: string;
  count: number;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: spacing.md,
        paddingLeft: spacing.lg,
        borderLeft: `4px solid ${colors.primary[500]}`,
        marginBottom: spacing["2xl"],
      }}
    >
      <div>
        <div style={{ display: "flex", alignItems: "center", gap: spacing.md }}>
          <Text
            id={`citations-${id}`}
            component="h2"
            style={{
              fontSize: typography.fontSize["2xl"],
              fontWeight: 700,
              color: colors.gray[800],
              lineHeight: 1.3,
              scrollMarginTop: "96px",
            }}
          >
            {label}
          </Text>
          <CountBadge count={count} />
        </div>
        <Text
          size="sm"
          style={{ color: colors.gray[600], marginTop: spacing.xs }}
        >
          {description}
        </Text>
      </div>
    </div>
  );
}

export default function CitationsClient({ countryId }: { countryId: string }) {
  const [locationFilter, setLocationFilter] = useState(countryId);

  const citations = citationsData as Citation[];

  // Derive available location options from the data
  const locationOptions = useMemo(() => {
    const countryTags = new Set<string>();
    for (const c of citations) {
      for (const tag of c.tags) {
        if (["us", "uk", "ca", "global"].includes(tag)) {
          countryTags.add(tag);
        }
      }
    }
    return [
      "all",
      ...["us", "uk", "ca", "global"].filter((t) => countryTags.has(t)),
    ];
  }, [citations]);

  const countryCitations = useMemo(() => {
    if (locationFilter === "all") {
      return citations;
    }
    return citations.filter(
      (c) => c.tags.includes(locationFilter) || c.tags.includes("global"),
    );
  }, [citations, locationFilter]);

  // Featured citations keep their JSON order (so you control the hero card)
  const featuredCitations = useMemo(
    () => countryCitations.filter((c) => c.featured),
    [countryCitations],
  );

  // Every citation (including featured) appears in the section for its kind
  // of source, newest first. Empty sections are left out.
  const citationSections = useMemo(() => {
    const byDate = [...countryCitations].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    return CITATION_CATEGORIES.map(({ id, label, description }) => ({
      id,
      label,
      description,
      citations: byDate.filter((c) => c.category === id),
    })).filter((section) => section.citations.length > 0);
  }, [countryCitations]);

  return (
    <div>
      <HeroSection
        title="Citations"
        description={
          <>
            PolicyEngine research and tools cited in the press and by
            policymakers. The{" "}
            <Link
              href={`/${countryId}/users`}
              className="tw:text-text-link tw:underline tw:underline-offset-2 tw:hover:text-text-link-hover"
            >
              Who uses PolicyEngine
            </Link>{" "}
            page lists {countryId === "uk" ? "organisations" : "organizations"}{" "}
            that have used PolicyEngine&apos;s models and API.
          </>
        }
      />

      <Container size="xl" className="tw:py-xl">
        <div style={{ marginBottom: spacing.xl }}>
          <LocationFilter
            selected={locationFilter}
            onChange={setLocationFilter}
            options={locationOptions}
          />
        </div>

        {countryCitations.length === 0 ? (
          <div
            className="tw:text-center"
            style={{
              padding: spacing["3xl"],
              backgroundColor: colors.gray[50],
              borderRadius: spacing.radius.container,
            }}
          >
            <Text style={{ color: colors.gray[500] }}>No citations yet.</Text>
          </div>
        ) : (
          <>
            {citationSections.length > 1 && (
              <SectionNav sections={citationSections} />
            )}

            {/* Featured */}
            {featuredCitations.length > 0 && (
              <section style={{ marginBottom: spacing["3xl"] }}>
                <Text
                  size="lg"
                  style={{
                    fontWeight: 600,
                    color: colors.gray[800],
                    marginBottom: spacing.xl,
                  }}
                >
                  Featured
                </Text>
                <FeaturedLayout citations={featuredCitations} />
              </section>
            )}

            {/* One section per kind of source, each sorted by date */}
            {citationSections.map(
              ({ id, label, description, citations: sectionCitations }) => (
                <section
                  key={id}
                  aria-labelledby={`citations-${id}`}
                  style={{
                    paddingTop: spacing["3xl"],
                    marginBottom: spacing["3xl"],
                    borderTop: `1px solid ${colors.border.light}`,
                  }}
                >
                  <SectionHeader
                    id={id}
                    label={label}
                    description={description}
                    count={sectionCitations.length}
                  />
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns:
                        "repeat(auto-fill, minmax(280px, 1fr))",
                      gap: spacing["2xl"],
                    }}
                  >
                    {sectionCitations.map((citation, i) => (
                      <CitationCard
                        key={`${id}-${citation.url}-${i}`}
                        citation={citation}
                      />
                    ))}
                  </div>
                </section>
              ),
            )}
          </>
        )}
      </Container>
    </div>
  );
}
