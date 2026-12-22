"use client";

import { createContext, useContext } from "react";
import dynamic from "next/dynamic";
import type { PublishedReportCardProperties } from "@/components/flagship/publishedReport/PublishedReportCard";
import { colors, spacing } from "@/designTokens";
import { OUTPUT_CARD_HEIGHTS } from "@/libs/flagship/outputCards";

/** The height of the card that is loading: `dynamic` passes its `loading` nothing of the card's. */
const CardHeightContext = createContext(0);

/** Keeps the card's place, so that the text below it doesn't move when it draws. */
function CardPlaceholder() {
  return (
    <div
      role="status"
      aria-label="Loading the chart"
      style={{
        height: useContext(CardHeightContext),
        borderRadius: spacing.radius.container,
        background: colors.gray[100],
      }}
    />
  );
}

const PublishedReportCard = dynamic(
  () =>
    import("@/components/flagship/publishedReport/PublishedReportCard").then(
      (module) => module.PublishedReportCard,
    ),
  { ssr: false, loading: CardPlaceholder },
);

/** A card of a published report, loaded and drawn in the browser. */
export function LazyPublishedReportCard(
  properties: PublishedReportCardProperties,
) {
  return (
    <CardHeightContext.Provider value={OUTPUT_CARD_HEIGHTS[properties.cardKey]}>
      <PublishedReportCard {...properties} />
    </CardHeightContext.Provider>
  );
}
