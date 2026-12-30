"use client";

import AccountUpgradeNotice from "@/components/auth/AccountUpgradeNotice";
import UserTypeChangeBanner from "@/components/auth/UserTypeChangeBanner";
import { AuthProvider } from "@/libs/auth/AuthProvider";
import WorkspaceNavigation from "./WorkspaceNavigation";

/**
 * Flagship workspace shell, around app v3's pages and the account pages.
 *
 * The auth provider is inert unless NEXT_PUBLIC_AUTH_ENABLED=true and
 * Auth0 is configured; then saved work goes to the PolicyEngine API,
 * signed in or not.
 */
export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <WorkspaceNavigation>{children}</WorkspaceNavigation>
      <AccountUpgradeNotice />
      <UserTypeChangeBanner />
    </AuthProvider>
  );
}
