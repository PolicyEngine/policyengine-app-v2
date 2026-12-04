"use client";

import TrackedBillsPage from "@/pages/flagship/TrackedBills.page";
import FlagshipGate from "../FlagshipGate";

export default function TrackedBillsRoute() {
  return (
    <FlagshipGate>
      <TrackedBillsPage />
    </FlagshipGate>
  );
}
