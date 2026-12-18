"use client";

/** Shown when the report can't be read. */
export default function PublishedReportError(_properties: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return null;
}
