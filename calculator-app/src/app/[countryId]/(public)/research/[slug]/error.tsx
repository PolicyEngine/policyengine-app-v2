"use client";

import { startTransition, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { PublicMessage } from "./PublicMessage";

/** Shown when the report can't be read. */
export default function PublishedReportError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();

  useEffect(() => {
    console.error("[Published report] The page could not be shown:", error);
  }, [error]);

  // The server reads the report, so the page asks it again before it redraws.
  const tryAgain = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });

  return (
    <PublicMessage
      title="This report can’t be shown right now"
      description="Something went wrong while we were loading it."
    >
      <Button onClick={tryAgain}>Try again</Button>
    </PublicMessage>
  );
}
