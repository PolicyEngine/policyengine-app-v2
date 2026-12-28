"use client";

import { use } from "react";
import SavedHouseholdsPage from "@/pages/flagship/SavedHouseholds.page";

/** A saved household's own page: `savedHouseholdId` is its user-household association's ID. */
export default function SavedHouseholdRoute({
  params,
}: {
  params: Promise<{ savedHouseholdId: string }>;
}) {
  const { savedHouseholdId } = use(params);

  return <SavedHouseholdsPage savedHouseholdId={savedHouseholdId} />;
}
