/**
 * App v3's household features that work only on API v2, gathered in one
 * place: the standalone household report, saved household reports opened
 * by their links, and saved households.
 *
 * Saved households live on API v2's `/v2/households` and
 * `/v2/user-households`, and household reports on `/v2/reports`. App v3
 * reaches two of the modules exported here. API v2's report link page
 * (`components/flagship/report/V2ReportLinkPage.tsx`) opens a link whose
 * report is a household report on `SavedHouseholdReportPage`, with the
 * link's `?run=`. The economy report page it opens gives the Household tab
 * `SavedHouseholdPicker`, to add a saved household to the saved report.
 * Nothing else routed imports this module or the modules behind it
 * (`householdEntryPoints.test.tsx` checks both). (A report on API v1 whose
 * simulations are households opens on `FlagshipReportPage`, which shows
 * `ReportNotSocietyWide`.)
 *
 * Two later changes reach the rest:
 *
 * 1. Starting a report from a household in Build. Build's population
 *    picker (`components/flagship/reform/PopulationPicker.tsx`) lists
 *    "A household" as a disabled option marked "In development". The
 *    change enables it: choosing it offers `SavedHouseholdPicker` or a new household, and
 *    Build's run calculates that household with the draft reform and the
 *    run bar's year and baseline, saves the household report with the
 *    saved reforms' IDs (`reformId`, `baselineReformId`), so it is listed
 *    under its reform, and opens it. App v3 then has one household report
 *    page, so the change deletes `HouseholdReportPage`.
 * 2. A page of saved households. Saved households have no route. The
 *    change adds `calculator-app/src/app/[countryId]/(workspace)/households/page.tsx`
 *    rendering `SavedHouseholdsPage`, a "households" screen in
 *    `workspaceRoutes.ts` and `libs/flagship/shellRoutes.ts`, and a link in
 *    the workspace navigation. It also deletes the `/households` entry of
 *    the redirects in `calculator-app/next.config.ts`, which otherwise
 *    sends every fresh load of the address to Build.
 *
 * `HouseholdReportPage` calculates each household as an API v2 household
 * report (`/v2/reports`) and saves it at that run.
 */
export { default as HouseholdReportPage } from '@/pages/flagship/HouseholdReport.page';
export { default as SavedHouseholdReportPage } from '@/pages/flagship/SavedHouseholdReport.page';
export { default as SavedHouseholdsPage } from '@/pages/flagship/SavedHouseholds.page';
export { default as SavedHouseholdPicker } from '@/components/flagship/household/SavedHouseholdPicker';
export { default as SaveHouseholdForm } from '@/components/flagship/household/SaveHouseholdForm';
