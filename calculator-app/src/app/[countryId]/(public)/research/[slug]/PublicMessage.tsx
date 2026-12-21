import type { ReactNode } from "react";
import { colors, spacing, typography } from "@/designTokens";

/** What a page says when there is no report to show. */
export function PublicMessage({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  /** What the reader can do next. */
  children: ReactNode;
}) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: spacing.lg,
        padding: `${spacing["5xl"]} ${spacing.lg}`,
        textAlign: "center",
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <h1
        style={{
          margin: 0,
          fontSize: typography.fontSize["3xl"],
          fontWeight: typography.fontWeight.bold,
        }}
      >
        {title}
      </h1>
      <p style={{ margin: 0, color: colors.text.secondary }}>{description}</p>
      {children}
    </div>
  );
}
