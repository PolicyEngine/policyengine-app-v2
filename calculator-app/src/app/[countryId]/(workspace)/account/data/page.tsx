"use client";

import AccountSettingsLayout from "@/components/settings/AccountSettingsLayout";
import AccountDataPage from "@/pages/flagship/AccountData.page";

/**
 * The v3 account settings' My data page (`/{countryId}/account/data`), in
 * the workspace shell, with the settings sidebar. Only a signed-in visitor
 * sees it; everyone else gets a not-found page.
 */
export default function AccountDataRoute() {
  return (
    <AccountSettingsLayout>
      <AccountDataPage />
    </AccountSettingsLayout>
  );
}
