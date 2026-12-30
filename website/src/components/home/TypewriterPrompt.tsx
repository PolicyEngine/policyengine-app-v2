"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { colors, spacing, typography } from "@/designTokens";

const UK_PROMPTS = [
  "the impact of raising the basic rate to 25p",
  "how a £2,000 UBI would affect child poverty",
  "revenue from a 50p additional rate",
  "how removing the benefit cap affects single parents",
  "whether Universal Credit cuts push families into poverty",
  "how reducing the UC taper rate to 45% helps workers",
  "how raising NI thresholds affects low-income workers",
  "the poverty impact of a £25/week child benefit increase",
  "how raising the higher rate threshold affects middle earners",
  "how doubling the marriage allowance affects couples",
  "the impact of lowering the additional rate threshold",
];

const US_PROMPTS = [
  "how tripling the standard deduction affects median income",
  "the poverty impact of expanding the Child Tax Credit",
  "the distributional impact of expanding the EITC",
  "the impact of removing the SALT cap on high earners",
  "the poverty impact of doubling SNAP benefits",
  "how a flat tax at 25% compares to the current system",
  "who pays more from eliminating the payroll tax cap",
  "how raising the top rate to 45% affects revenue",
  "who benefits from expanding the Child and Dependent Care Credit",
  "how increasing SSI benefits affects poverty",
  "how capping itemized deductions at $50,000 affects revenue",
  "the impact of restoring the expanded CTC permanently",
];

// Inject cursor blink keyframes once into document head
function ensureCursorBlinkStyle() {
  if (
    typeof document !== "undefined" &&
    !document.querySelector("[data-cursor-blink]")
  ) {
    const style = document.createElement("style");
    style.setAttribute("data-cursor-blink", "");
    style.textContent = `@keyframes cursorBlink { 0%, 100% { opacity: 1; } 50% { opacity: 0; } }`;
    document.head.appendChild(style);
  }
}

const TYPE_SPEED = 28; // ms per character
const DELETE_SPEED = 18; // ms per character (faster)
const PAUSE_AFTER_TYPE = 2400; // ms to hold after finishing typing
const PAUSE_AFTER_DELETE = 350; // ms pause before typing next

export default function TypewriterPrompt({
  countryId,
}: {
  countryId: string;
}) {
  useEffect(ensureCursorBlinkStyle, []);

  const prompts = countryId === "uk" ? UK_PROMPTS : US_PROMPTS;
  const [displayText, setDisplayText] = useState("");
  const [promptIndex, setPromptIndex] = useState(0);
  const [phase, setPhase] = useState<"typing" | "deleting" | "pausing">(
    "typing",
  );
  const charIndex = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const currentPrompt = prompts[promptIndex % prompts.length];

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
  }, []);

  // Typing phase
  useEffect(() => {
    if (phase !== "typing") {
      return;
    }
    if (charIndex.current >= currentPrompt.length) {
      timerRef.current = setTimeout(
        () => setPhase("deleting"),
        PAUSE_AFTER_TYPE,
      );
      return clearTimer;
    }
    timerRef.current = setTimeout(() => {
      charIndex.current += 1;
      setDisplayText(currentPrompt.slice(0, charIndex.current));
    }, TYPE_SPEED);
    return clearTimer;
  }, [phase, displayText, currentPrompt, clearTimer]);

  // Deleting phase
  useEffect(() => {
    if (phase !== "deleting") {
      return;
    }
    if (charIndex.current <= 0) {
      setPhase("pausing");
      return;
    }
    timerRef.current = setTimeout(() => {
      charIndex.current -= 1;
      setDisplayText(currentPrompt.slice(0, charIndex.current));
    }, DELETE_SPEED);
    return clearTimer;
  }, [phase, displayText, currentPrompt, clearTimer]);

  // Pausing phase (between prompts)
  useEffect(() => {
    if (phase !== "pausing") {
      return;
    }
    timerRef.current = setTimeout(() => {
      setPromptIndex((prev) => (prev + 1) % prompts.length);
      charIndex.current = 0;
      setDisplayText("");
      setPhase("typing");
    }, PAUSE_AFTER_DELETE);
    return clearTimer;
  }, [phase, clearTimer, prompts.length]);

  return (
    <div
      style={{
        position: "relative",
        zIndex: 1,
        textAlign: "center",
        padding: `0 ${spacing.lg}`,
      }}
    >
      <div
        style={{
          display: "inline-block",
          background: `${colors.white}e6`,
          backdropFilter: "blur(8px)",
          borderRadius: spacing.radius.container,
          padding: `${spacing["2xl"]} ${spacing["3xl"]}`,
          boxShadow: `0 1px 3px ${colors.shadow.light}`,
          border: `1px solid ${colors.border.light}`,
          maxWidth: 700,
        }}
      >
        <span
          style={{
            fontFamily: typography.fontFamily.mono,
            fontSize: "clamp(14px, 2.5vw, 20px)",
            fontWeight: typography.fontWeight.medium,
            color: colors.text.secondary,
          }}
        >
          compute:{" "}
        </span>
        <span
          style={{
            fontFamily: typography.fontFamily.mono,
            fontSize: "clamp(14px, 2.5vw, 20px)",
            fontWeight: typography.fontWeight.medium,
            fontStyle: "italic",
            color: colors.primary[700],
          }}
        >
          {displayText}
        </span>
        <span
          style={{
            display: "inline-block",
            width: 2,
            height: "1.2em",
            backgroundColor: colors.primary[500],
            marginLeft: 2,
            verticalAlign: "text-bottom",
            animation: "cursorBlink 1s step-end infinite",
          }}
        />
      </div>
    </div>
  );
}
