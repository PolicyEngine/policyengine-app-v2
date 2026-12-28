"use client";

import AccountSettingsLayout from "@/components/settings/AccountSettingsLayout";
import AccountPage from "@/pages/flagship/Account.page";

/**
 * The v3 account page (`/{countryId}/account`), in the workspace shell:
 * the General page of the account settings, with the settings sidebar.
 * Only a signed-in visitor sees it; everyone else gets a not-found page.
 */
export default function AccountRoute() {
  return (
    <AccountSettingsLayout>
      <AccountPage />
    </AccountSettingsLayout>
  );
}
