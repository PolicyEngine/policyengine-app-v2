/**
 * App v3's household features that work only on API v2, gathered in one
 * place: the standalone household report, saved household reports opened
 * by their links, and saved households.
 *
 * Saved households live on API v2's `/v2/households` and
 * `/v2/user-households`, and household reports on `/v2/reports`. So until
 * app v3 moves to API v2, no route or control reaches anything exported
 * here. Nothing routed imports this module or the modules behind it
 * (`householdEntryPoints.test.tsx` checks both), with two exceptions, each
 * shown only once app v3 is on API v2: API v2's report link page opens a
 * household report's link on the saved household report page, and the
 * economy report page it opens gives the Household tab
 * `SavedHouseholdPicker`, to add a saved household to the saved report.
 *
 * What the change that moves v3 to the v2 routes does to reach them:
 *
 * 1. Build's population picker (`components/flagship/reform/PopulationPicker.tsx`)
 *    lists "A household" as a disabled option marked "Soon". The change
 *    enables it: choosing it offers `SavedHouseholdPicker` or a new
 *    household, and Build's run opens `HouseholdReportPage` with that
 *    household, the draft reform, and the run bar's year and baseline,
 *    with the saved reforms' IDs (`reformId`, `baselineReformId`) so a
 *    saved household report is listed under its reform.
 * 2. Nothing more for saved household reports: API v2's report link page
 *    (`components/flagship/report/V2ReportLinkPage.tsx`) already opens a
 *    link whose report is a household report on `SavedHouseholdReportPage`,
 *    with the link's `?run=`, and the report list shows a saved household
 *    report under the saved reform item 1 records. (On API v1, a report
 *    whose simulations are households still shows `ReportNotSocietyWide`.)
 * 3. Saved households have no route. The change adds
 *    `calculator-app/src/app/[countryId]/(workspace)/households/page.tsx`
 *    rendering `SavedHouseholdsPage`, a "households" screen in
 *    `workspaceRoutes.ts` and `libs/flagship/shellRoutes.ts`, and a link in
 *    the workspace navigation.
 *
 * Once V3_API_ROUTES is 'v2', `HouseholdReportPage` calculates each
 * household as an API v2 household report (`/v2/reports`) and saves it at
 * that run. Saving changes to a saved household needs
 * `PATCH /v2/user-households` to accept `household_id`.
 */
export { default as HouseholdReportPage } from '@/pages/flagship/HouseholdReport.page';
export { default as SavedHouseholdReportPage } from '@/pages/flagship/SavedHouseholdReport.page';
export { default as SavedHouseholdsPage } from '@/pages/flagship/SavedHouseholds.page';
export { default as SavedHouseholdPicker } from '@/components/flagship/household/SavedHouseholdPicker';
export { default as SaveHouseholdForm } from '@/components/flagship/household/SaveHouseholdForm';
