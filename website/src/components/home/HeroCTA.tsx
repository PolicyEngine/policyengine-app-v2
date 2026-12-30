"use client";

import { motion } from "framer-motion";
import { colors, spacing, typography } from "@/designTokens";
import { isCalculatorCountry } from "@/lib/countries";
import { getMainAppHref } from "@/lib/toolsMenu";

const ctaVariant = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.6,
      type: "spring" as const,
      stiffness: 80,
      damping: 18,
    },
  },
};

export default function HeroCTA({ countryId }: { countryId: string }) {
  // The website has home pages for countries the calculator does not offer;
  // a button to their calculator would lead to its not-found page.
  if (!isCalculatorCountry(countryId)) {
    return null;
  }

  return (
    <motion.div
      variants={ctaVariant}
      style={{
        position: "relative",
        zIndex: 1,
        textAlign: "center",
      }}
    >
      <motion.a
        href={getMainAppHref(countryId)}
        whileHover={{ scale: 1.03 }}
        onMouseEnter={(event) => {
          event.currentTarget.style.backgroundColor = colors.primary[700];
        }}
        onMouseLeave={(event) => {
          event.currentTarget.style.backgroundColor = colors.primary[600];
        }}
        whileTap={{ scale: 0.98 }}
        style={{
          display: "inline-block",
          backgroundColor: colors.primary[600],
          color: colors.white,
          padding: `${spacing.lg} ${spacing["3xl"]}`,
          borderRadius: 40,
          fontFamily: typography.fontFamily.primary,
          fontWeight: typography.fontWeight.semibold,
          fontSize: typography.fontSize.lg,
          textDecoration: "none",
          boxShadow: `0 2px 12px ${colors.primary.alpha[40]}`,
          transition: "box-shadow 0.3s ease",
        }}
      >
        Enter PolicyEngine
      </motion.a>
    </motion.div>
  );
}
