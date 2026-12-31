/**
 * Generated from src/api/publicApi/openapi.json by scripts/public-api-client.ts.
 * Do not edit: run `bun run public-api:generate` (or `public-api:refresh`).
 */

export interface paths {
  '/v2/me': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read the current user
     * @description For a bearer access token, returns the PolicyEngine user, creating it on the first call with primary_country set from country_id. For the PolicyEngine-Unauthenticated-User header, returns the browser's unauthenticated user, or 404 before its first saved record; reading never creates one. latest_type_change is the user's most recent type change until it is dismissed, else null.
     */
    get: operations['get_me_v2_me_get'];
    put?: never;
    post?: never;
    /**
     * Delete the current user and all of their saved records
     * @description For a signed-in user, obtains Auth0 Management credentials first when they are configured, then deletes the user's legacy user mappings, the user (identities and associations cascade), and the Auth0 user. For an unauthenticated user, deletes the user and its associations and never calls Auth0; 204 even when it does not exist.
     */
    delete: operations['delete_me_v2_me_delete'];
    options?: never;
    head?: never;
    /**
     * Update the signed-in user's names or primary country
     * @description Unauthenticated users cannot edit account details (403).
     */
    patch: operations['patch_me_v2_me_patch'];
    trace?: never;
  };
  '/v2/me/export': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Export the current user and every saved record
     * @description Covers every country, not only country_id. user is null, and every list empty, for an unauthenticated user with no saved records. user_report_households lists the household links of the user's user-report associations, in the order they were added, each with the fields GET /v2/user-reports/{user_report_id}/households lists.
     */
    get: operations['export_me_v2_me_export_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/me/upgrade': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Move this browser's unauthenticated user into the signed-in account
     * @description Requires both a bearer access token and the PolicyEngine-Unauthenticated-User header. When the signed-in identity has no account yet, the unauthenticated user becomes it in place, keeping its ID and records (converted). When the identity already has an account, every record moves to that account with its ID unchanged and the unauthenticated user is deleted (merged). When the header names no unauthenticated user, including a signed-in account's ID, nothing moves (none). The response is the signed-in account.
     */
    post: operations['upgrade_me_v2_me_upgrade_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/me/invitations/accept': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Accept an admin's email invitation with its token
     * @description Signed-in users only. A user with no account yet gets one, with primary_country from country_id. The signed-in user's email is read from Auth0 first and never stored; then the token, the inviting admin, the email's verification and its match with the invited address are checked, in that order, and each refusal names its code. On success the user gets the invited type, unless they already have it or a higher one, the invitation is marked accepted, and a type change is recorded and emailed to the user.
     */
    post: operations['accept_invitation_v2_me_invitations_accept_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/me/type-changes/{type_change_id}/dismiss': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Dismiss the notice of a type change
     * @description Signed-in users only. GET /v2/me then stops reporting the change as latest_type_change. Dismissing it again changes nothing.
     */
    post: operations['dismiss_type_change_v2_me_type_changes__type_change_id__dismiss_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/users': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List signed-in users, newest first
     * @description Admins only. With email, lists only users with an email address containing it, ignoring case; every character matches itself. The search covers stored emails and, with Auth0 user profiles configured, Auth0 emails: an Auth0 email matches when it contains the text, or, for fewer than three characters, starts with it. Auth0's search is eventually consistent, so a just-changed email may be missing. Text with < or >, which no email address holds, is refused (422), and so is text that more than 200 Auth0 users match: enter more of it. When Auth0 can't answer the search, the response is 503. Each user's email, first_name and last_name are read from Auth0 for this request and never stored; when Auth0 has none, or can't answer, the stored values are returned. Unauthenticated users are never listed.
     */
    get: operations['list_users_v2_admin_users_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/users/{user_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read one signed-in user
     * @description Admins only. An unauthenticated user's ID is not found (404). Each user's email, first_name and last_name are read from Auth0 for this request and never stored; when Auth0 has none, or can't answer, the stored values are returned.
     */
    get: operations['get_user_v2_admin_users__user_id__get'];
    put?: never;
    post?: never;
    /**
     * Delete a signed-in user's account and all of their saved records
     * @description Admins only. Deletes the user exactly as DELETE /v2/me deletes the caller's own account: obtains Auth0 Management credentials first when they are configured, then deletes the user's legacy user mappings, the user (identities and saved records cascade), and the Auth0 users of the user's sign-in identities. An unauthenticated user's ID is not found (404). Admins may delete their own account here too: as with DELETE /v2/me, the only admin's deletion is refused (409); otherwise the account is deleted and the admin's next request has no user, so the admin routes answer 403. Each deletion is recorded with the admin's and the deleted user's IDs.
     */
    delete: operations['delete_user_v2_admin_users__user_id__delete'];
    options?: never;
    head?: never;
    /**
     * Change a signed-in user's type
     * @description Admins only. Records the change in the user's type history. Setting the type the user already has changes and records nothing, whatever expected_user_type is. Otherwise expected_user_type, the user's type as the admin last read it, must still be the stored type: when it differs, the change is refused (409) and nothing is written. Only the type is compared, so a type changed and changed back since the read is not detected. Demoting the last admin is refused (409) too. The change is committed before the response's email and names are read; Each user's email, first_name and last_name are read from Auth0 for this request and never stored; when Auth0 has none, or can't answer, the stored values are returned.
     */
    patch: operations['change_user_type_v2_admin_users__user_id__patch'];
    trace?: never;
  };
  '/v2/admin/users/{user_id}/user-type-changes': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a signed-in user's recorded type changes, newest first
     * @description Admins only. changed_by_email is the admin's email, read from Auth0 for this request and never stored; when Auth0 has none, or can't answer, it is the stored one.
     */
    get: operations['list_user_type_changes_v2_admin_users__user_id__user_type_changes_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/users/{user_id}/saved-items': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a signed-in user's saved policies, dynamics, households, simulations and reports
     * @description Admins only; read-only. Returns what the user's own GET /v2/me/export returns, in every country: the user, with the email admins see for it, and every saved policy, dynamic, household, simulation and report. An unauthenticated user's ID is not found (404). Each read is recorded with the admin's and the user's IDs.
     */
    get: operations['get_user_saved_items_v2_admin_users__user_id__saved_items_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/invitations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List open invitations, newest first
     * @description Admins only. Lists the invitations that are neither accepted nor revoked, expired ones included (expired is true).
     */
    get: operations['list_invitations_v2_admin_invitations_get'];
    put?: never;
    /**
     * Invite an email address to become an author or admin
     * @description Admins only. Creates the invitation and emails its link to the address; an open invitation to the same address, compared ignoring case, is revoked first, so its link stops working. The email is sent through Postmark after the invitation commits, and retried a few times; when every attempt fails, or Postmark isn't configured, the invitation stays open with last_sent_at null and last_send_error naming why. The link is valid for 7 days. The response is 201 even when the send failed.
     */
    post: operations['create_invitation_v2_admin_invitations_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/invitations/{invitation_id}/resend': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Email an open invitation again with a new link
     * @description Admins only. Gives the invitation a new link, so the earlier one stops working, and a new 7-day expiry, makes the caller its inviting admin, and emails it again. An expired invitation can be resent. The email is sent through Postmark after the invitation commits, and retried a few times; when every attempt fails, or Postmark isn't configured, the invitation stays open with last_sent_at null and last_send_error naming why. The link is valid for 7 days.
     */
    post: operations['resend_invitation_v2_admin_invitations__invitation_id__resend_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/admin/invitations/{invitation_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Revoke an open invitation
     * @description Admins only. The invitation's link stops working.
     */
    delete: operations['revoke_invitation_v2_admin_invitations__invitation_id__delete'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-reports': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List the current user's saved reports
     * @description Archived saved reports are listed too; each item's archived says whether the user archived it. With user_household_id, only the user-report associations that include that user-household association of the user's are listed: those naming a household report of its household, and the society-wide ones it is linked to (/v2/user-reports/{user_report_id}/households). Another person's user-household association, or an unknown ID, lists none.
     */
    get: operations['get_user_reports_v2_user_reports_get'];
    put?: never;
    /**
     * Save a report for the current user
     * @description Requires a bearer access token or the PolicyEngine-Unauthenticated-User header; the owner is taken from that credential. Names a detailed-save report (report_id), which must be stored in the country (404 otherwise), or a v1 report output (legacy_report_id), checked in the v1 database; naming both is refused with 400, since v1 report numbers are not connected to detailed-save reports. A request naming a detailed-save report must give that report's budget window as budget_window_years, or null for a report without a window of two or more years; otherwise it is refused with 400. An optional user_policy_id must name the same user's saved policy in the same country. A saved report naming a detailed-save report answers last_run_at as the owner's newest request for one of that report's runs through /v2/reports, or null, whatever the request sends; one naming only a v1 report output keeps the value sent. An optional current_run_id is the run of the detailed-save report the saved report's page shows, as GET /v2/reports/{id}?run_id= takes it: one of its report runs, or a budget window's budget-window run (400 otherwise); without it the saved report has no current run. An optional copied_from_user_report_id names the user-report association, of any owner, that the saved report is a copy of: it must be in the same country (422 otherwise) and name the same detailed-save report or v1 report output (400 otherwise). The answer's owner_chooses_run is true when the owner is an author or admin, or when the association copied from has it true; it never changes after the create.
     */
    post: operations['create_user_report_v2_user_reports_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-reports/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one of the current user's saved reports */
    get: operations['get_user_report_v2_user_reports__association_id__get'];
    put?: never;
    post?: never;
    /**
     * Delete one of the current user's saved reports
     * @description Deletes the saved report; the detailed-save report it names stays. A published saved report's public page is deleted with it.
     */
    delete: operations['delete_user_report_route_v2_user_reports__association_id__delete'];
    options?: never;
    head?: never;
    /**
     * Update or repoint one of the current user's saved reports
     * @description Updates the fields sent. Naming both report_id and legacy_report_id is refused with 400. A saved report that names an API v1 report output, alone or beside the detailed-save report the move of API v1 report outputs made of it, drops its legacy_report_id when the update names a detailed-save report (report_id) that isn't the one it already names; naming a legacy_report_id for a saved report that names a detailed-save report is refused with 400. A saved report that names a detailed-save report after the update, and whose report_id or last_run_at the request sends, answers last_run_at as the owner's newest request for one of that report's runs through /v2/reports, or null. current_run_id sets the run of the detailed-save report the page shows, which must be one of the runs of the report the update leaves named (400 otherwise), and null clears it; an update naming another report clears it unless it gives one of that report's runs. Only the owner can change it. archived true takes the saved report out of the user's lists in app v3 and false brings it back; the row, its report and its links stay, its shared and published reads say it, and archived can't be null. show_households true lists the households linked to the saved report at its link (GET /v2/shared-reports/{association_id}), including ones added later, and false hides them; it can't be null, and an update naming another report keeps it. A published saved report (/v2/user-reports/{id}/publication) can't name another report, or have its name, the page's title, cleared, until the page is withdrawn (409). An update naming another report moves the user-report association's household links (/v2/user-reports/{user_report_id}/households): each comes to name a new household report of the household it calculates, under the new report's baseline and reform policies and dynamics, with the variables its current run calculated, created through the simulation service. The new report must be an economy report or a budget window (409 otherwise). A link for a year the new report doesn't calculate moves to that report's first year, where its household report calculates a copy of the household with the same values; the saved household stays as it was. When the same saved household has another link ending in that year, one of the two stays. A household that can't be copied answers 422. A change to the association or its links while those household reports are created answers 409, and a failure creating them answers as adding a link does; either way nothing changes.
     */
    patch: operations['patch_user_report_route_v2_user_reports__association_id__patch'];
    trace?: never;
  };
  '/v2/shared-reports/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a saved report by its shareable link
     * @description Needs no credential: a saved report's ID is its link, and anyone holding it can read the report. The owner and the owner's saved-reform IDs are left out; the reform the report was compared with is named instead. current_run_id is the run of the detailed-save report the page shows. households lists the households linked to the user-report association, in the order they were added, while its owner shows them (show_households, which PATCH /v2/user-reports/{association_id} sets), and is empty otherwise: each link's id, the user-household association's name, the year, the household report's report_id, the household_id it calculates, and current_run_id, the run of that household report the page shows. The owner's user_id and user_household_id are left out. owner_chooses_run is true when the saved report's runs change only when its owner chooses, and the user-report association it may be a copy of is left out. archived is true when the owner archived the saved report: app v3 still shows its page to anyone holding the link, saying it is archived.
     */
    get: operations['get_shared_report_v2_shared_reports__association_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/team-reports': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Save a team report, a user-report association with no user
     * @description Requires a client-credentials token of a PolicyEngine server, carrying the internal_api:access permission, as every server's token must, and the team_reports:write permission: 401 without a valid credential or without internal_api:access, and 403 for a user's credential or a server without team_reports:write. A team report is a user-report association with no user; it records the client ID of the server that created it, and only that server reads, changes or deletes it here (404 for any other). No user's listing holds it, and anyone holding its ID reads it through GET /v2/shared-reports/{id}. It names a detailed-save report (report_id) or a v1 report output (legacy_report_id), as a user's association does, and links to no user-policy association (user_policy_id and baseline_user_policy_id are refused with 400). Its last_run_at is set by API v1, whatever the request sends: the time it was saved, or the time an update last changed its report_id, legacy_report_id or current run. Otherwise the same as POST /v2/user-reports, and answered the same way with user_id null.
     */
    post: operations['create_team_report_v2_team_reports_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/team-reports/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a team report this server created
     * @description Requires a client-credentials token of a PolicyEngine server, carrying the internal_api:access permission, as every server's token must, and the team_reports:write permission: 401 without a valid credential or without internal_api:access, and 403 for a user's credential or a server without team_reports:write. A team report is a user-report association with no user; it records the client ID of the server that created it, and only that server reads, changes or deletes it here (404 for any other). No user's listing holds it, and anyone holding its ID reads it through GET /v2/shared-reports/{id}. It names a detailed-save report (report_id) or a v1 report output (legacy_report_id), as a user's association does, and links to no user-policy association (user_policy_id and baseline_user_policy_id are refused with 400). Its last_run_at is set by API v1, whatever the request sends: the time it was saved, or the time an update last changed its report_id, legacy_report_id or current run. Answers the whole association, as GET /v2/user-reports/{id} does, with user_id null.
     */
    get: operations['get_team_report_v2_team_reports__association_id__get'];
    put?: never;
    post?: never;
    /**
     * Delete a team report
     * @description Requires a client-credentials token of a PolicyEngine server, carrying the internal_api:access permission, as every server's token must, and the team_reports:write permission: 401 without a valid credential or without internal_api:access, and 403 for a user's credential or a server without team_reports:write. A team report is a user-report association with no user; it records the client ID of the server that created it, and only that server reads, changes or deletes it here (404 for any other). No user's listing holds it, and anyone holding its ID reads it through GET /v2/shared-reports/{id}. It names a detailed-save report (report_id) or a v1 report output (legacy_report_id), as a user's association does, and links to no user-policy association (user_policy_id and baseline_user_policy_id are refused with 400). Its last_run_at is set by API v1, whatever the request sends: the time it was saved, or the time an update last changed its report_id, legacy_report_id or current run. Deletes the team report; the report it names, detailed-save or v1, stays.
     */
    delete: operations['delete_team_report_v2_team_reports__association_id__delete'];
    options?: never;
    head?: never;
    /**
     * Update or repoint a team report
     * @description Requires a client-credentials token of a PolicyEngine server, carrying the internal_api:access permission, as every server's token must, and the team_reports:write permission: 401 without a valid credential or without internal_api:access, and 403 for a user's credential or a server without team_reports:write. A team report is a user-report association with no user; it records the client ID of the server that created it, and only that server reads, changes or deletes it here (404 for any other). No user's listing holds it, and anyone holding its ID reads it through GET /v2/shared-reports/{id}. It names a detailed-save report (report_id) or a v1 report output (legacy_report_id), as a user's association does, and links to no user-policy association (user_policy_id and baseline_user_policy_id are refused with 400). Its last_run_at is set by API v1, whatever the request sends: the time it was saved, or the time an update last changed its report_id, legacy_report_id or current run. Otherwise the same as PATCH /v2/user-reports/{id}, for team reports only, except that a team report can't be archived: an update sending archived is refused with 400.
     */
    patch: operations['patch_team_report_v2_team_reports__association_id__patch'];
    trace?: never;
  };
  '/v2/user-reports/{user_report_id}/households': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List the households linked to one of the user's reports
     * @description Lists the user-household associations linked to the principal's user-report association, oldest first: each with the year it is calculated in, the household report calculated for it (report_id), the run of that report it shows (current_run_id) and the household the report calculates (household_id), which is the user-household association's household or its copy into the year. 404 when the principal has no such user-report association.
     */
    get: operations['list_user_report_households_v2_user_reports__user_report_id__households_get'];
    put?: never;
    /**
     * Link a household to one of the user's reports
     * @description Links one of the principal's user-household associations (user_household_id) to their user-report association, which must name an economy report or a budget window. year is the year to calculate the household in: an economy report's year, which may be left out, or one year of a budget window, which must be given. A household report is created through the simulation service, as POST /v2/reports creates one, for the household under the report's baseline and reform policies and dynamics, calculating variables (null: every variable), and the link names it and its run; the request for the run is recorded for the principal. A household whose default year or inputs are of another year is refused with 409 unless copy_into_year is true: then a copy is linked, with each input by year moved into the link's year and the default year set to it, nothing aged or uprated; the user-household association keeps its household. A household that can't be copied (inputs for more than one year, or a value set by a period other than a year or ETERNITY) is refused with 422 whether or not copy_into_year is sent. A link already stored for the association and year answers 200 with it, and nothing is created. The link is stored only if neither association was changed to name another record while the report was created (409 otherwise).
     */
    post: operations['create_user_report_household_v2_user_reports__user_report_id__households_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-reports/{user_report_id}/households/{link_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    post?: never;
    /**
     * Unlink a household from one of the user's reports
     * @description Deletes the link. The user-report and user-household associations, the household, its copy and the household report with its runs stay.
     */
    delete: operations['delete_user_report_household_v2_user_reports__user_report_id__households__link_id__delete'];
    options?: never;
    head?: never;
    /**
     * Set the run a linked household shows
     * @description Sets the run of the link's household report that the link shows (current_run_id), which must be one of that report's runs (409 otherwise).
     */
    patch: operations['patch_user_report_household_v2_user_reports__user_report_id__households__link_id__patch'];
    trace?: never;
  };
  '/v2/user-reports/{association_id}/publication': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read the current user's published report
     * @description Any owner, whatever their type. Returns the published report with every version, newest first: the newest is the one the page shows. 404 when the saved report isn't published.
     */
    get: operations['get_publication_v2_user_reports__association_id__publication_get'];
    put?: never;
    /**
     * Publish one of the current user's saved reports
     * @description Authors and admins only (403 below author). Publishes the saved report as a public, read-only page, linked by the saved report's ID (GET /v2/published-reports/{id}), showing the run run_id of the detailed-save report it names: a report run of an economy or household report, or a budget window's budget-window run, which must have succeeded (409 otherwise; 404 for a run that isn't one of the report's). slug is the last part of the page's address: 1 to 100 characters, lower-case letters and digits in words joined by single hyphens, which no other published report of either country has or had (409). The page's summary (1 to 300 characters), author_ids (1 to 10 IDs from the website's authors.json) and tags (up to 20 of the website's topic and location tags) show on its card; content is an ordered list of at most 100 blocks, Markdown (at most 20,000 characters each, rendered without raw HTML) or an output card by app v3's key; a card left out is removed. A card's width is full, the page's text width, unless half is sent, which needs side_text, the Markdown beside it (at most 20,000 characters; refused for a full-width card), and any card may have a caption, one line of Markdown (at most 500 characters). A card's household shows one of the saved report's households: the household report report_id, which must be on the saved report (404 otherwise), its succeeded run run_id and the name the page calls it (1 to 255 characters). A card's chart draws one variable of that run, by the calculations POST /v2/reports/{report_id}/runs/{run_id}/household-calculations started: across_earnings, with the head's employment income varied, and at_own_earnings, without axes, or null; each names the baseline's and, unless the report has no reform, the reform's. They must be the run's own (404 otherwise), have succeeded, calculate the variable, and have at least one axis in across_earnings and none in at_own_earnings (409 otherwise); which input varies, and whether both sides' axes are the same, isn't checked. On a published household report, a chart is of the page's own run and names no household; on any other, it must name one (409). A card is on a page at most once, but may repeat for another household or another variable. With show_past_versions, readers may open the page's earlier versions. image_credit credits the page's card image: one line of plain text, 1 to 300 characters, or null for none; the page shows it only while it has a card image, and it stays when the image is removed. With hide_header_image, the card image shows only on the research page's card, not at the top of the page; it is false when not sent. A saved report is published once (409); one that names only a v1 report output, or has no name, the page's title, can't be (409). A published saved report can't be repointed to another report until it is withdrawn, and deleting it, or its owner's account, deletes the page.
     */
    post: operations['publish_report_v2_user_reports__association_id__publication_post'];
    /**
     * Withdraw the current user's published report
     * @description Any owner, whatever their type, so an author who was demoted can still withdraw it. Deletes the published report with its versions and card image; its public read answers 404 from then on, and its slugs are free again. The saved report stays.
     */
    delete: operations['withdraw_publication_v2_user_reports__association_id__publication_delete'];
    options?: never;
    head?: never;
    /**
     * Edit the current user's published report
     * @description Authors and admins only (403 below author). Sets the fields sent, checked as on publishing, and the others stay. None may be null but image_credit, the card image's credit, which null removes. hide_header_image true shows the card image only on the research page's card; false shows it at the top of the page as well. The content's arrangement, texts and household names are the whole page's, for every version; its household runs and charts are the newest version's, and earlier versions keep their own. A household already on the page may stay after it is taken off the saved report. With another slug, the page's earlier one still finds it, no other page may take it, and the page may take it back; 409 when another published report has the slug sent, or had it before.
     */
    patch: operations['update_publication_v2_user_reports__association_id__publication_patch'];
    trace?: never;
  };
  '/v2/user-reports/{association_id}/publication/versions': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Move the current user's published report to another run
     * @description Authors and admins only (403 below author). The page shows the run run_id of its report from now on, as its new version, which must have succeeded (409 otherwise; 404 for a run that isn't one of the report's) and which it hasn't shown before (409). content replaces the page's content as it moves, checked as on publishing, such as with each household's newer run and charts; left out, the page keeps the content it has, and it can't be null. A household already on the page may stay after it is taken off the saved report. 404 for a published household report whose page would keep a chart of the run before. Earlier versions stay, each with the household runs and charts it showed, and readers may open them while show_past_versions is on. Running the report, or a household's, again never moves the page.
     */
    post: operations['add_publication_version_v2_user_reports__association_id__publication_versions_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/published-reports': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List a country's published reports as research-page cards
     * @description Needs no credential and never provisions a user. Returns one page of the country's published reports, newest report data first: each card's id (the saved report's ID), slug (the page's current one, the last part of its address), title (the saved report's name), summary, author IDs from the website's authors.json, tags, report_data_last_modified (when the page last moved to a newer run; an edit of its text or card image doesn't change it) and image (the card image's media type and SHA-256, or null). Nothing of the owner's is listed. With slug, the page holds only the country's published report that has that slug or had it before, or nothing; a card whose slug differs from the one asked for has moved to it. When has_more is true, ask for the next page with offset + limit.
     */
    get: operations['list_published_reports_v2_published_reports_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/published-reports/{user_report_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a published report
     * @description Needs no credential and never provisions a user. Returns the published report by its saved report's ID: its slug, title (the saved report's name), summary, author IDs, tags and content; its card image's credit, image_credit, to show only while the page has the image, and hide_header_image, true when the image shows only on the research page's card, not at the top of the page; the saved report's source note, validation, budget window, the name of the reform it was compared with, and archived, true when its owner archived it; the version read and the versions a reader may open (every version while show_past_versions, else only the newest), each with its run's versions and when the page moved to it; and the report with that version's run, as GET /v2/reports/{id}?run_id= answers it, labelled with the title. Without run_id, the newest version is read; run_id names the run of one a reader may open (404 otherwise). An earlier version's content is the page's now, with the household runs and charts that version showed, and without the household cards and charts it didn't show. The owner, the owner's notes and the owner's saved-reform IDs are left out.
     */
    get: operations['get_published_report_v2_published_reports__user_report_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-reports/{association_id}/publication/image': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    /**
     * Upload the card image of the current user's published report
     * @description Authors and admins only (403 below author). The raw request body is the image: a PNG, JPEG or WebP of at most 1 MiB (413 above), recognised by its first bytes, sent with the Content-Type of its type (415 otherwise; SVG never). Replaces any card image the page had. The research page's listing card shows it, and GET /v2/published-reports/{id}/image serves it. Sets the page's updated_at.
     */
    put: operations['put_publication_image_v2_user_reports__association_id__publication_image_put'];
    post?: never;
    /**
     * Remove the card image of the current user's published report
     * @description Authors and admins only (403 below author). Deletes the page's card image (404 when it has none) and sets the page's updated_at. Withdrawing the page also deletes it.
     */
    delete: operations['remove_publication_image_v2_user_reports__association_id__publication_image_delete'];
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/published-reports/{user_report_id}/image': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a published report's card image
     * @description Needs no credential and never provisions a user. Returns the card image of the published report with this saved report ID in the country, as its author uploaded it: a PNG, JPEG or WebP. Its ETag is its SHA-256, which the published report's reads and listing cards name; it may be reused for five minutes, and a request whose If-None-Match names the ETag gets 304. 404 when there is no such published report or it has no card image.
     */
    get: operations['get_published_report_image_v2_published_reports__user_report_id__image_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-simulations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List the current user's saved simulations */
    get: operations['get_user_simulations_v2_user_simulations_get'];
    put?: never;
    /**
     * Save a simulation for the current user
     * @description Requires a bearer access token or the PolicyEngine-Unauthenticated-User header; the owner is taken from that credential. Names a detailed-save simulation (simulation_id), which must be of the country's model (404 otherwise), or a v1 simulation (legacy_simulation_id), checked in the v1 database; naming both is refused with 400.
     */
    post: operations['create_user_simulation_v2_user_simulations_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-simulations/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one of the current user's saved simulations */
    get: operations['get_user_simulation_v2_user_simulations__association_id__get'];
    put?: never;
    post?: never;
    /** Delete one of the current user's saved simulations */
    delete: operations['delete_user_simulation_route_v2_user_simulations__association_id__delete'];
    options?: never;
    head?: never;
    /** Update or repoint one of the current user's saved simulations */
    patch: operations['patch_user_simulation_route_v2_user_simulations__association_id__patch'];
    trace?: never;
  };
  '/v2/user-households': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List the current user's saved households
     * @description Archived saved households are listed too; each item's archived says whether the user archived it.
     */
    get: operations['get_user_households_v2_user_households_get'];
    put?: never;
    /**
     * Save a household for the current user
     * @description Requires a bearer access token or the PolicyEngine-Unauthenticated-User header; the owner is taken from that credential. household_id must name a v2 household in the same country.
     */
    post: operations['create_user_household_v2_user_households_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-households/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one of the current user's saved households */
    get: operations['get_user_household_v2_user_households__association_id__get'];
    put?: never;
    post?: never;
    /** Delete one of the current user's saved households */
    delete: operations['delete_user_household_route_v2_user_households__association_id__delete'];
    options?: never;
    head?: never;
    /**
     * Update or repoint one of the current user's saved households
     * @description The row keeps its id, owner and creation time. Changing household_id points the row at that v2 household, which must exist in the same country, and clears legacy_household_id. archived true takes the saved household out of the user's lists in app v3 and false brings it back; the row, its household and its links stay, and archived can't be null. An update naming another household moves the user-household association's links (/v2/user-reports/{user_report_id}/households): each comes to name a new household report of that household, or of its copy into the link's year, under the policies and dynamics of the link's report, with the variables its current run calculated, created through the simulation service. A change to the association, its links or their user-report associations while those household reports are created answers 409, and a failure creating them answers as adding a link does; either way nothing changes.
     */
    patch: operations['patch_user_household_route_v2_user_households__association_id__patch'];
    trace?: never;
  };
  '/v2/user-policies': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List the current user's saved policies
     * @description Archived saved policies are listed too; each item's archived says whether the user archived it.
     */
    get: operations['get_user_policies_v2_user_policies_get'];
    put?: never;
    /**
     * Save a policy for the current user
     * @description Requires a bearer access token or the PolicyEngine-Unauthenticated-User header; the owner is taken from that credential. Accepts legacy_policy_id (a v1 policy, checked in the v1 database) or policy_id (a v2 policy). When only legacy_policy_id is supplied, policy_id is filled from the Stage 10 mirror mapping when one exists.
     */
    post: operations['create_user_policy_v2_user_policies_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-policies/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one of the current user's saved policies */
    get: operations['get_user_policy_v2_user_policies__association_id__get'];
    put?: never;
    post?: never;
    /** Delete one of the current user's saved policies */
    delete: operations['delete_user_policy_route_v2_user_policies__association_id__delete'];
    options?: never;
    head?: never;
    /**
     * Update or repoint one of the current user's saved policies
     * @description The row keeps its id, owner and creation time. Changing legacy_policy_id repoints the row and re-resolves policy_id from the Stage 10 mirror mapping, or clears it. Changing policy_id alone points the row at that v2 policy, which must exist in the same country, and clears legacy_policy_id. Supplied together, both are stored, and policy_id must be the mirror copy of legacy_policy_id when one exists. archived true takes the saved policy out of the user's lists in app v3 and false brings it back; the row, its policy and its links stay, and archived can't be null. Rows maintained by the v1 saved-policy mirror return 409.
     */
    patch: operations['patch_user_policy_route_v2_user_policies__association_id__patch'];
    trace?: never;
  };
  '/v2/user-dynamics': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List the current user's saved dynamics
     * @description Oldest first. dynamic_id keeps only the saved dynamics that name that dynamic. Archived saved dynamics are listed too; each item's archived says whether the user archived it.
     */
    get: operations['get_user_dynamics_v2_user_dynamics_get'];
    put?: never;
    /**
     * Save a dynamic for the current user
     * @description Requires a bearer access token or the PolicyEngine-Unauthenticated-User header; the owner is taken from that credential. dynamic_id names a dynamic (POST /v2/dynamics) stored in the same country: an unknown one is not found (404), and another country's is refused (400). A user may save the same dynamic more than once.
     */
    post: operations['create_user_dynamic_v2_user_dynamics_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/user-dynamics/{association_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one of the current user's saved dynamics */
    get: operations['get_user_dynamic_v2_user_dynamics__association_id__get'];
    put?: never;
    post?: never;
    /**
     * Delete one of the current user's saved dynamics
     * @description The dynamic it names is kept.
     */
    delete: operations['delete_user_dynamic_route_v2_user_dynamics__association_id__delete'];
    options?: never;
    head?: never;
    /**
     * Rename, repoint or archive one of the current user's saved dynamics
     * @description The row keeps its id, owner and creation time. dynamic_id points it at another dynamic stored in the same country, and can't be null. archived true takes the saved dynamic out of the user's lists in app v3 and false brings it back; the row and its dynamic stay, and archived can't be null.
     */
    patch: operations['patch_user_dynamic_route_v2_user_dynamics__association_id__patch'];
    trace?: never;
  };
  '/v2/households': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Create or find an immutable household */
    post: operations['create_household_v2_households_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/households/{household_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one immutable household */
    get: operations['get_household_v2_households__household_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/household-calculations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /** Calculate a stored household, or one given in the request */
    post: operations['submit_household_calculation_v2_household_calculations_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/household-calculations/{calculation_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read a household calculation and its result */
    get: operations['get_household_calculation_v2_household_calculations__calculation_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/reports/{report_id}/runs/{run_id}/household-calculations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Request extra calculations of a household report's run
     * @description Calculates more of each side of a household report's run than the run did: the variables listed, for the side's stored household as entered, or varied along axes, under the side's policy, dynamic and year, on the run's versions. Checks that the report is a household report of the country, that the run is one of its own and hasn't failed (a failed run answers 409: run the report again first), and that each variable is a variable of the running catalog version, then has the simulation service find, for each side, the calculation of the same variables and axes that hasn't failed, or create and start one. A pending, running or succeeded run may be calculated; one on other versions than API v1 is deployed with answers 409. Answers 201 with each side's calculation, found or created (reform null for a report of the baseline alone); read each with GET /v2/household-run-calculations/{id} until it has succeeded or failed. No user credential is needed, and nothing is recorded for a user.
     */
    post: operations['create_household_run_calculations_v2_reports__report_id__runs__run_id__household_calculations_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/household-run-calculations/{calculation_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read an extra calculation of a household report's run
     * @description Reads one extra calculation of a side of a household report's run, for following it until it finishes: its status, the variables and axes it calculates, the calculated household once it has succeeded and the error message once it has failed. A calculation of another country's run is not found. Never calls the simulation service.
     */
    get: operations['get_household_run_calculation_v2_household_run_calculations__calculation_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/policies': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List immutable policies */
    get: operations['get_policies_v2_policies_get'];
    put?: never;
    /**
     * Create or find an immutable policy
     * @description Binds the policy to the catalog of policyengine_version, or of the running PolicyEngine.py version when it names none, and stores it once per content hash. The ID of a parameter's old name is stored as the ID of its current name in the same version; a policy that sets one parameter under both names with values that conflict answers 400. A policy may not set the model's assumptions, the parameters under gov.simulation (plus simulation in the US and gov.dynamic in the UK): those answer 422 with code dynamic_parameters, and go in a dynamic through POST /v2/dynamics. Answers 201 when it creates the policy and 200 when identical content is already stored.
     */
    post: operations['create_policy_v2_policies_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/policies/{policy_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Read one immutable policy */
    get: operations['get_policy_v2_policies__policy_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamics': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create or find an immutable dynamic
     * @description Binds the model assumptions to the catalog of policyengine_version, or of the running PolicyEngine.py version when it names none, and stores them once per content hash, as policies are stored. The ID of a parameter's old name is stored as the ID of its current name in the same version; a dynamic that sets one parameter under both names with values that conflict answers 400. Every parameter must be under gov.simulation, or also simulation in the US and gov.dynamic in the UK; any other answers 422 with code policy_parameters. Answers 201 when it creates the dynamic and 200 when identical content is already stored. There is no list route.
     */
    post: operations['create_dynamic_v2_dynamics_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamics/{dynamic_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read one immutable dynamic
     * @description Returns the country's dynamic with its values, and the parameters it sets that the running catalog no longer has. Another country's dynamic answers 404.
     */
    get: operations['get_dynamic_v2_dynamics__dynamic_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/reports': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List chosen reports, or find reports by their dataset-independent key
     * @description Lists the country's reports among the report_id values (at most 25), in the order named and once each, each with the run a read of it without run_id answers, and each budget window's years, but without results. With a user credential, each report's label and description are that user's saved report's, and a report the user asked to run shows the run of their newest request; without one, the label is null. Unknown reports and other countries' are left out. With dataset_independent_key in place of report_id, lists the same way the country's reports whose dataset_independent_key it is, newest created first, at most the 25 created last: reports that differ only in their dataset, such as a national report and its local-area report (data_source local_area_dataset), and the same reports on another data release. Give one of the two, never both.
     */
    get: operations['list_reports_v2_reports_get'];
    put?: never;
    /**
     * Create an economy report, a household report or a budget window
     * @description Checks that the country has economy reports and stores each named policy and dynamic, and that the running catalog version has every parameter they set, then has the simulation service create the report, its two simulations and their runs on the PolicyEngine.py version API v1 is deployed with, and start the run. With data_source local_area_dataset, an economy report calculates on the dataset the catalog version gives local areas, and its result also has each constituency's and local authority's impact and the codes of those withheld; the simulation service takes it for uk and its four nations only, on a release that gives local areas a dataset of their own, and the Public API answers its refusal with 422. With include_cliffs, the simulation service also starts a cliff calculation for each of an economy report's two simulation runs that has none, or whose newest one failed, and joins one under way. A simulation service that doesn't calculate cliffs per simulation run refuses include_cliffs: true with 422 and creates nothing. A household report (kind household) is checked the same way, except that the country must have household calculations instead (a household-only country does), and the household it names must be stored in the country, with a default year; its simulations each calculate that household in its default year. A household report may list the variables its runs calculate (variables), each checked last against the running catalog version; without a list, its runs calculate every variable. A budget window (kind budget_window) is checked as an economy report is; the simulation service creates a budget-window run with a report run for each year, and starts its years. label and description are optional and stored nowhere: a report's name and description are each user's saved report's (/v2/user-reports). Answers the report as stored, with the run the simulation service named: its new pending run, or, once the simulation service finds reports and runs by key, the existing run the request joined, which needn't be the newest. Read it again with run_id to follow the run. With a user credential (a bearer access token, or the unauthenticated-user header of a signed-out browser), the request is recorded for that user, naming the run it ended on (trigger initial), or each year's report run of a budget window's run; without one, nothing is recorded. A created report that cannot be read back answers 502 with its report_id and run_id, and one whose run the simulation service failed before answering 503 answers 503 with its report_id.
     */
    post: operations['create_report_v2_reports_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/reports/{report_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a report
     * @description Returns the report as the requesting user sees it: its run named by run_id (404 when it is not one of the report's runs); without run_id, the run of the user's newest request for one, else its newest succeeded run that wasn't forced, else its newest run that wasn't forced, on whatever versions (a forced run is never the default, and a newer run someone else started is listed by GET /v2/reports/{report_id}/runs, not shown in its place); the versions the Public API runs now; and, once that run has succeeded, its result. Its label and description are the requesting user's saved report's name and description, null without a user credential or a saved report. An economy report's run is one report run and its result today's economy result; its cliffs say how far the cliff calculations of the run's two simulation runs have got, whatever the run's status, and the result's cliff_impact holds them once both have succeeded. A household report's result is each simulation's calculated household, as /v2/household-calculations answers one, and a failed run gives each side's error, and calculated_variables names the variables each side's run calculates, whatever its status (a side is null when it calculates every variable); request others with POST /v2/reports/{report_id}/runs/{run_id}/household-calculations. A budget window's run is a budget-window run with a report run per year, and its result today's budget-window format: each year's budget figures and their totals. With year, a budget window answers that year as an economy report (kind economy): the window's definition with that year, the year's report run of the window run read (by run_id, else as without year), its cliffs, and once that run has succeeded, the year's full economy result. A year outside the window answers 404, and year on a report that isn't a budget window 422. A report with no run, such as one migrated from v1, answers its definition with no result; reading starts no run.
     */
    get: operations['get_report_v2_reports__report_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/reports/{report_id}/survey-households': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a US nationwide or state report's survey households
     * @description Returns every survey household that one run of a US nationwide or state economy report calculated, as one list per value, each in the same household order: its weight (the number of real households it stands for), its people, its congressional district, its tenth of baseline net income, and its net income before and after the reform. A state report's households are those of its state. Values are not rounded, so their weighted totals are the report's. No household ID is given. The run is the one GET /v2/reports/{report_id} answers for the same run_id and user credential; for a budget window, name one of its years with year, and the households are those of that year's report run. Every other report, a UK report among them, is refused with 422: a UK report's survey households are never given. A run that has not succeeded answers 409, and one whose simulation output no longer exists 410. Reading starts no run.
     */
    get: operations['get_survey_households_v2_reports__report_id__survey_households_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/reports/{report_id}/runs': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List a report's runs
     * @description Lists every run of the report, newest first, whatever its status and versions, each with the country package and PolicyEngine.py versions it ran on, beside the versions the Public API runs now. A run on other versions than those is out of date. An economy or household report's runs are its report runs (kind economy or household); a budget window's are its budget-window runs, each with its years (kind budget_window). Reading starts no run.
     */
    get: operations['list_report_runs_v2_reports__report_id__runs_get'];
    put?: never;
    /**
     * Run a report again
     * @description Checks the report as a new report of its kind is checked (the country has economy reports, or household calculations for a household report, and each policy its simulations name is stored and sets only parameters the running catalog version has), then has the simulation service create the report's new run on the PolicyEngine.py version API v1 is deployed with, and start it, or join the run already pending, running or succeeded on those versions, once the simulation service finds runs by key. Every earlier run is kept. Only an admin user may send force (401 without a user credential, 403 below admin, before anything is asked). Without force, each side reuses a run of its own simulation that succeeded on those versions; with force, both simulations are calculated again. A household report's sides are always calculated again, so force changes nothing for it. A household report's re-run may list the variables its new runs calculate (variables), checked as a new household report's are; any other report listing variables answers 422 before anything is asked. A run the re-run joins keeps the variables it was created with, which the report read's calculated_variables names; request others with POST /v2/reports/{report_id}/runs/{run_id}/household-calculations. With include_cliffs, the simulation service also starts a cliff calculation for each of an economy report run's simulation runs that has none, or whose newest one failed, and the answer's cliffs says how far they have got. A simulation service that doesn't calculate cliffs per simulation run refuses include_cliffs: true with 422 and starts no run. A household report or budget window asking for cliffs answers 422 before anything is asked. A budget window's new run is a budget-window run with a report run for each year, and with force each year calculates its simulations again. Answers the report as stored, with the run the simulation service named (a budget window's budget-window run), which needn't be its newest. A simulation service that refuses because a run is pending or running answers 409 naming that run. Read the report again with run_id to follow the run. With a user credential (a bearer access token, or the unauthenticated-user header of a signed-out browser), the request is recorded for that user, naming the run it ended on (trigger manual), or each year's report run of a budget window's run; without one, nothing is recorded.
     */
    post: operations['rerun_report_v2_reports__report_id__runs_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/simulations': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    get?: never;
    put?: never;
    /**
     * Create an economy simulation
     * @description Checks that the country has economy calculations and stores the named policy and dynamic, and that the running catalog version has every parameter they set, then has the simulation service create the simulation and its first run on the PolicyEngine.py version API v1 is deployed with, and start the run. Answers the simulation as stored, with its pending run. A created simulation that cannot be read back answers 502 with its simulation_id, and one whose run the simulation service failed before answering 503 answers 503 with its simulation_id.
     */
    post: operations['create_simulation_v2_simulations_post'];
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/simulations/{simulation_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Read a simulation
     * @description Returns the simulation, its newest run whatever its year, status and versions, and the versions the Public API runs now. A simulation belongs to the country whose model its catalog version is of; reading starts no run.
     */
    get: operations['get_simulation_v2_simulations__simulation_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/countries': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List the served countries, what each supports and its versions */
    get: operations['list_countries_v2_countries_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/tax-benefit-models': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List models for one PolicyEngine.py catalog */
    get: operations['list_models_v2_tax_benefit_models_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/tax-benefit-models/by-country/{country_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get a country model and selected PolicyEngine.py version */
    get: operations['get_model_by_country_v2_tax_benefit_models_by_country__country_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/tax-benefit-models/{model_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one model from a selected PolicyEngine.py catalog */
    get: operations['get_model_v2_tax_benefit_models__model_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/tax-benefit-model-versions': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List selected PolicyEngine.py model versions */
    get: operations['list_model_versions_v2_tax_benefit_model_versions_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/tax-benefit-model-versions/{version_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one selected PolicyEngine.py model version */
    get: operations['get_model_version_v2_tax_benefit_model_versions__version_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/variables': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List variables from a selected PolicyEngine.py catalog */
    get: operations['list_variables_v2_variables_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/variables/{variable_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one variable from a selected PolicyEngine.py catalog */
    get: operations['get_variable_v2_variables__variable_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameters': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List parameters from a selected PolicyEngine.py catalog */
    get: operations['list_parameters_v2_parameters_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameters/children': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List one level of a catalog version's parameter tree
     * @description Lists the direct children of `parent_path` (the top level when empty). With `reform_changeable=true`, only the children a reform can change, sorted by label, with child counts that count only those. Each folder's `logical_parameter_count` gives how many logical parameters of this tree are at or below it, by the model explorer's rule, in both views, whichever group the explorer shows them in (so UK HMRC folders count Scotland's income tax rates); it is null for a parameter, and for a folder of a version whose tree was written without counts. Invalid query parameters return 422, including a malformed policyengine_version, an unsupported country, and an unknown or repeated parameter. A catalog version without a tree (publication writes trees only for the versions it publishes and for the installed version with catalog format 2) returns 503 with a message naming it.
     */
    get: operations['list_parameter_children_v2_parameters_children_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameters/search-file': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get a catalog version's parameter search file
     * @description Serves the selected catalog version's parameter search file in the format API v2 publishes. `format`, when given, must be that format, 2, so an address that names it always holds that format; any other value returns 422.
     */
    get: operations['get_parameter_search_file_v2_parameters_search_file_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameters/{parameter_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one parameter from a selected PolicyEngine.py catalog */
    get: operations['get_parameter_v2_parameters__parameter_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameter-values': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List canonical values from a selected PolicyEngine.py catalog */
    get: operations['list_parameter_values_v2_parameter_values_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/parameter-values/{value_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one canonical value from a selected PolicyEngine.py catalog */
    get: operations['get_parameter_value_v2_parameter_values__value_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamic-parameters': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List dynamic parameters from a selected PolicyEngine.py catalog
     * @description Lists the model assumptions a dynamic sets, in name order, apart from policy parameters. A dynamic may set one whose economy or household flag is true.
     */
    get: operations['list_dynamic_parameters_v2_dynamic_parameters_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamic-parameters/children': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List one level of a catalog version's dynamic parameter tree
     * @description Lists the direct children of `parent_path` (the top level when empty: `gov`, plus `simulation` for the US). With `settable=true`, only the children a dynamic may set (a dynamic parameter whose economy or household flag is true, and every node above one), sorted by label, with child counts that count only those. The tree is built on each request with the policy tree's labels and order. Each folder has its stored `description`, null when it has none, and its `logical_parameter_count` (both null for a parameter).
     */
    get: operations['list_dynamic_parameter_children_v2_dynamic_parameters_children_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamic-parameters/{parameter_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one dynamic parameter from a selected PolicyEngine.py catalog */
    get: operations['get_dynamic_parameter_v2_dynamic_parameters__parameter_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamic-parameter-values': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * List current-law values of a catalog's dynamic parameters
     * @description Lists current-law values only: the values a dynamic sets are never listed. parameter_id is a dynamic parameter's ID.
     */
    get: operations['list_dynamic_parameter_values_v2_dynamic_parameter_values_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/dynamic-parameter-values/{value_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one current-law value of a catalog's dynamic parameter */
    get: operations['get_dynamic_parameter_value_v2_dynamic_parameter_values__value_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/datasets': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List logical inputs from a selected PolicyEngine.py catalog */
    get: operations['list_datasets_v2_datasets_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/datasets/{dataset_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one logical input from a selected PolicyEngine.py catalog */
    get: operations['get_dataset_v2_datasets__dataset_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/regions': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** List regions from a selected PolicyEngine.py catalog */
    get: operations['list_regions_v2_regions_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/regions/by-code/{region_code}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one region by code from a selected catalog */
    get: operations['get_region_by_code_v2_regions_by_code__region_code__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/regions/{region_id}': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get one region from a selected PolicyEngine.py catalog */
    get: operations['get_region_v2_regions__region_id__get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/economy-options': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /** Get compact economy-selection options from a selected catalog */
    get: operations['get_economy_options_v2_economy_options_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/model-catalog': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get the small parts of one PolicyEngine.py catalog version
     * @description Returns the selected catalog version's model, model version, entities, basic inputs, regions, logical input datasets and economy choices, which are empty lists for a catalog without regions. The result names the selected PolicyEngine.py version, so a client can request the version's other parts by that exact version; a response for a named version may be reused for a day.
     */
    get: operations['get_model_catalog_v2_model_catalog_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/model-catalog/variables': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get every variable of one PolicyEngine.py catalog version
     * @description Returns all of the selected catalog version's variables in name order, in one response. Where a variable's adds or subtracts list comes from a parameter, part_parameter_values carries that parameter's current-law values by date, so a client can pick the list for any year.
     */
    get: operations['get_catalog_variables_v2_model_catalog_variables_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/model-catalog/parameters': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get several parameters of one catalog version by name
     * @description Returns the named parameters (repeat name for each, at most 100) in name order, each with its economy and household flags and its current-law values by date, plus the stored labels of their ancestor nodes for breadcrumbs and the requested names the version has no parameter for. A client showing or editing a reform loads all of its parameters in this one request.
     */
    get: operations['get_catalog_parameters_v2_model_catalog_parameters_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
  '/v2/model-catalog/dynamic-parameters': {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    /**
     * Get every dynamic parameter of one PolicyEngine.py catalog version
     * @description Returns all of the selected version's dynamic parameters (the model assumptions a dynamic sets) in name order, in one response: each with its catalog ID, which POST /v2/dynamics takes, its economy and household flags (a dynamic may set it when either is true) and its current-law values by date, plus the stored labels and descriptions of their ancestor nodes. It takes no names.
     */
    get: operations['get_catalog_dynamic_parameters_v2_model_catalog_dynamic_parameters_get'];
    put?: never;
    post?: never;
    delete?: never;
    options?: never;
    head?: never;
    patch?: never;
    trace?: never;
  };
}
export type webhooks = Record<string, never>;
export interface components {
  schemas: {
    /**
     * AccountPatchRequest
     * @description Explicitly supplied account presentation fields.
     */
    AccountPatchRequest: {
      /** First Name */
      first_name?: string | null;
      /** Last Name */
      last_name?: string | null;
      /** Primary Country */
      primary_country?: ('us' | 'uk') | null;
    };
    /**
     * AdminInvitationItem
     * @description An invitation as admins see it.
     *
     *     ``invited_by_user_id`` is the admin who created or last resent it, null
     *     once that account is deleted. ``expired`` says ``expires_at`` has passed:
     *     it can't be accepted, but it can be resent. ``last_sent_at`` is when
     *     Postmark accepted the email with the current link, null when the last
     *     send failed or wasn't tried; ``last_send_error`` then names why, as a
     *     short identifier such as ``not_configured``, ``timeout``, ``http_500``
     *     or ``postmark_406`` (an address Postmark suppresses).
     */
    AdminInvitationItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Email */
      email: string;
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'author' | 'admin';
      /** Invited By User Id */
      invited_by_user_id: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Expires At
       * Format: date-time
       */
      expires_at: string;
      /** Expired */
      expired: boolean;
      /** Last Sent At */
      last_sent_at: string | null;
      /** Last Send Error */
      last_send_error: string | null;
    };
    /**
     * AdminInvitationPageResponse
     * @description Success response holding one page of open invitations.
     */
    AdminInvitationPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['AdminInvitationPageResult'];
    };
    /**
     * AdminInvitationPageResult
     * @description One page of open invitations, newest first.
     */
    AdminInvitationPageResult: {
      /** Items */
      items: components['schemas']['AdminInvitationItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * AdminInvitationResponse
     * @description Success response holding one invitation.
     */
    AdminInvitationResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['AdminInvitationResult'];
    };
    /**
     * AdminInvitationResult
     * @description Result holding one invitation in ``item``.
     */
    AdminInvitationResult: {
      item: components['schemas']['AdminInvitationItem'];
    };
    /**
     * AdminUserItem
     * @description A signed-in user as admins see it.
     *
     *     With Auth0 user profile settings, ``email``, ``first_name`` and
     *     ``last_name`` are read from Auth0 for each request and never stored: the
     *     user's sign-in identities from the users' Auth0 tenant are looked up, the
     *     most recently seen first, and a verified email comes before an unverified
     *     one. Where Auth0 has no value, or can't answer, the stored value is
     *     returned: the email of the most recently seen of the user's identities
     *     that has one, else the user's own, and the user's stored names. When
     *     neither has a first or last name, Auth0's full name, if it isn't an
     *     email address, is the first name. ``last_seen_at`` is when the user's
     *     most recently seen identity was last seen.
     */
    AdminUserItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'standard' | 'author' | 'admin';
      /** Email */
      email: string | null;
      /** First Name */
      first_name: string | null;
      /** Last Name */
      last_name: string | null;
      /** Primary Country */
      primary_country: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Last Seen At */
      last_seen_at: string | null;
    };
    /**
     * AdminUserPageResponse
     * @description The response for a page of signed-in users.
     */
    AdminUserPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['AdminUserPageResult'];
    };
    /**
     * AdminUserPageResult
     * @description One page of signed-in users, newest first.
     */
    AdminUserPageResult: {
      /** Items */
      items: components['schemas']['AdminUserItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * AdminUserResponse
     * @description The response for one signed-in user.
     */
    AdminUserResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['AdminUserResult'];
    };
    /**
     * AdminUserResult
     * @description One signed-in user.
     */
    AdminUserResult: {
      item: components['schemas']['AdminUserItem'];
    };
    /**
     * AdminUserSavedItemsResponse
     * @description The response for a signed-in user's saved items, in every country.
     *
     *     ``result`` is what the user's own ``GET /v2/me/export`` returns: the user,
     *     with the email admins see for it, and every policy, dynamic, household,
     *     simulation and report it saved.
     */
    AdminUserSavedItemsResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MeExportResult'];
    };
    /**
     * AgePoverty
     * @description Poverty rates for children, adults, seniors and everyone.
     */
    AgePoverty: {
      child: components['schemas']['BaselineReformValue'];
      adult: components['schemas']['BaselineReformValue'];
      senior: components['schemas']['BaselineReformValue'];
      all: components['schemas']['BaselineReformValue'];
    };
    /**
     * BaselineReformValue
     * @description A measure's value under the baseline and under the reform.
     */
    BaselineReformValue: {
      /** Baseline */
      baseline: number;
      /** Reform */
      reform: number;
    };
    /**
     * BudgetWindowAnnualImpact
     * @description One year's budget figures; ``year`` is the year as text, such as "2026".
     *
     *     Impacts are reform minus baseline totals in the country's currency.
     *     ``state_tax_revenue_impact`` is US state income tax (0 for the UK), and
     *     ``federal_tax_revenue_impact`` the rest of ``tax_revenue_impact``.
     *     ``budgetary_impact`` is ``tax_revenue_impact`` minus
     *     ``benefit_spending_impact``. ``spm_provenance`` is the SPM receipts of
     *     that year's report run, or null without any.
     */
    BudgetWindowAnnualImpact: {
      spm_provenance: components['schemas']['SPMComparisonProvenance'] | null;
      /** Year */
      year: string;
      /** Taxrevenueimpact */
      taxRevenueImpact: number;
      /** Federaltaxrevenueimpact */
      federalTaxRevenueImpact: number;
      /** Statetaxrevenueimpact */
      stateTaxRevenueImpact: number;
      /** Benefitspendingimpact */
      benefitSpendingImpact: number;
      /** Budgetaryimpact */
      budgetaryImpact: number;
    };
    /**
     * BudgetWindowReportCreateRequest
     * @description A budget window to create; ``country_id`` must match the query's.
     *
     *     It compares ``baseline`` and ``reform`` in each of ``budget_window_size``
     *     years (1 to 75) from ``year``, ending in 2200 or earlier. Each
     *     simulation's empty object is current law, and no field names a
     *     PolicyEngine.py version.
     */
    BudgetWindowReportCreateRequest: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'budget_window';
      /**
       * Label
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      label?: string | null;
      /**
       * Description
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      description?: string | null;
      /**
       * Year
       * @description The window's first year
       */
      year: number;
      /** Region Code */
      region_code: string;
      baseline: components['schemas']['PolicyChoice'];
      reform: components['schemas']['PolicyChoice'];
      /** Spm */
      spm?: components['schemas']['SPMSelection'];
      /**
       * Budget Window Size
       * @description How many consecutive years the window has, from its year
       */
      budget_window_size: number;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
    };
    /**
     * BudgetWindowReportItem
     * @description A budget window with its run's result.
     *
     *     ``result`` is the budget-window result, in the format the app reads
     *     today: each year's budget figures, in year order, and their totals. It is
     *     there once the run read has succeeded, and null otherwise.
     */
    BudgetWindowReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'budget_window';
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      /** Budget Window Size */
      budget_window_size: number;
      /** Region Code */
      region_code: string | null;
      /** Dataset Name */
      dataset_name: string | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['BudgetWindowRunItem'] | null;
      current_versions: components['schemas']['PackageVersionsItem'];
      result: components['schemas']['BudgetWindowResult'] | null;
    };
    /**
     * BudgetWindowReportSummaryItem
     * @description A budget window: a baseline and a reform policy compared in each year.
     *
     *     The window is ``budget_window_size`` years from ``year``, in the region
     *     and dataset named. ``baseline_simulation`` and ``reform_simulation`` are
     *     the first year's; each year's run names that year's own simulation runs.
     *     ``run`` is the budget-window run the read answers, chosen as for an
     *     economy report (a recalculated window run is a forced one), with its
     *     years; ``status`` is that run's, or ``not_run`` without one.
     *     ``current_versions`` are the versions the Public API runs now, so a run
     *     on other versions is out of date. ``options`` are the options the report
     *     was created with. ``label`` and ``description`` are the requesting user's
     *     saved report's, null otherwise. ``dataset_independent_key`` is as
     *     ``ReportDefinitionItem`` describes it.
     */
    BudgetWindowReportSummaryItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'budget_window';
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      /** Budget Window Size */
      budget_window_size: number;
      /** Region Code */
      region_code: string | null;
      /** Dataset Name */
      dataset_name: string | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['BudgetWindowRunItem'] | null;
      current_versions: components['schemas']['PackageVersionsItem'];
    };
    /**
     * BudgetWindowResult
     * @description Today's budget-window format: each year's figures, in year order, and totals.
     *
     *     ``start_year`` and ``end_year`` are the window's first and last years, as
     *     text, and ``window_size`` its number of years.
     */
    BudgetWindowResult: {
      /**
       * Kind
       * @default budgetWindow
       * @constant
       */
      kind: 'budgetWindow';
      /** Startyear */
      startYear: string;
      /** Endyear */
      endYear: string;
      /** Windowsize */
      windowSize: number;
      /** Annualimpacts */
      annualImpacts: components['schemas']['BudgetWindowAnnualImpact'][];
      totals: components['schemas']['BudgetWindowTotals'];
    };
    /**
     * BudgetWindowRunItem
     * @description One calculation of a budget window: a report run per year, in year order.
     *
     *     ``status`` is ``pending`` until a year starts running, ``running`` while
     *     its years run, ``failed`` once a year has failed, with ``error_message``
     *     saying which, and ``succeeded`` once every year has. ``recalculate`` says
     *     whether its years calculate their simulations again rather than reusing
     *     successful runs.
     *     ``country_package_version`` and ``policyengine_version`` are the versions
     *     its years run on, null for a run with no year.
     */
    BudgetWindowRunItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Recalculate */
      recalculate: boolean;
      /** Country Package Version */
      country_package_version: string | null;
      /** Policyengine Version */
      policyengine_version: string | null;
      /** Error Message */
      error_message: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Started At */
      started_at: string | null;
      /** Completed At */
      completed_at: string | null;
      /** Years */
      years: components['schemas']['BudgetWindowYearItem'][];
    };
    /**
     * BudgetWindowRunListResult
     * @description A budget window's runs in ``items``, newest first, each with its years.
     *
     *     Each budget-window run names the country package and PolicyEngine.py
     *     versions its years ran on; ``current_versions`` are those the Public API
     *     runs now, so a run on other versions is out of date.
     */
    BudgetWindowRunListResult: {
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'budget_window';
      /** Items */
      items: components['schemas']['BudgetWindowRunItem'][];
      current_versions: components['schemas']['PackageVersionsItem'];
    };
    /**
     * BudgetWindowTotals
     * @description The sums of every year's budget figures, summed as exact decimals.
     */
    BudgetWindowTotals: {
      /**
       * Year
       * @default Total
       * @constant
       */
      year: 'Total';
      /** Taxrevenueimpact */
      taxRevenueImpact: number;
      /** Federaltaxrevenueimpact */
      federalTaxRevenueImpact: number;
      /** Statetaxrevenueimpact */
      stateTaxRevenueImpact: number;
      /** Benefitspendingimpact */
      benefitSpendingImpact: number;
      /** Budgetaryimpact */
      budgetaryImpact: number;
    };
    /**
     * BudgetWindowYearItem
     * @description One year of a budget-window run: the report run calculating that year.
     *
     *     Its fields are a report run's, as ``ReportRunItem`` describes them; its
     *     simulation runs are that year's own. A year still waiting to start is
     *     ``pending``, and one the window failed before it started is ``failed``,
     *     its ``error_message`` saying so.
     */
    BudgetWindowYearItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Country Package Version */
      country_package_version: string;
      /** Policyengine Version */
      policyengine_version: string;
      /**
       * Baseline Simulation Run Id
       * Format: uuid
       */
      baseline_simulation_run_id: string;
      /** Reform Simulation Run Id */
      reform_simulation_run_id: string | null;
      /** Error Message */
      error_message: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Started At */
      started_at: string | null;
      /** Completed At */
      completed_at: string | null;
      /** Year */
      year: number;
    };
    /**
     * BudgetaryImpact
     * @description The reform's headline budget effect in the simulated year.
     *
     *     Impacts are reform minus baseline totals in the country's currency;
     *     ``budgetary_impact`` is ``tax_revenue_impact`` minus
     *     ``benefit_spending_impact``, and ``state_tax_revenue_impact`` is US state
     *     income tax (0 for the UK). ``households`` is the weighted number of
     *     households and ``baseline_net_income`` their total baseline net income.
     */
    BudgetaryImpact: {
      /** Tax Revenue Impact */
      tax_revenue_impact: number;
      /** State Tax Revenue Impact */
      state_tax_revenue_impact: number;
      /** Benefit Spending Impact */
      benefit_spending_impact: number;
      /** Budgetary Impact */
      budgetary_impact: number;
      /** Households */
      households: number;
      /** Baseline Net Income */
      baseline_net_income: number;
    };
    /**
     * CalculatedVariablesItem
     * @description The variables each side's simulation run calculates, sorted.
     *
     *     A side is null when its run calculates every variable: one created before
     *     a household report could list variables, or by a request that listed
     *     none. ``reform`` is also null for a report of the baseline alone. A view
     *     that reads a variable a side doesn't list asks for it as an extra
     *     calculation of the run
     *     (``POST /v2/reports/{report_id}/runs/{run_id}/household-calculations``).
     */
    CalculatedVariablesItem: {
      /** Baseline */
      baseline: string[] | null;
      /** Reform */
      reform: string[] | null;
    };
    /**
     * CardChart
     * @description A chart of one variable of a household's run, by the calculations it draws.
     *
     *     ``across_earnings`` varies the head's employment income, and
     *     ``at_own_earnings`` is at the household's own earnings, or None. Each is
     *     an extra calculation API v2 stores (``household_run_calculations``). A
     *     write checks only that the first have axes and the second none, not which
     *     input varies or that both sides' axes are the same.
     */
    CardChart: {
      /** Variable */
      variable: string;
      across_earnings: components['schemas']['SideCalculations'];
      at_own_earnings?: components['schemas']['SideCalculations'] | null;
    };
    /**
     * CardChartItem
     * @description The chart a card draws of a household's run.
     *
     *     ``variable`` is the variable drawn, ``across_earnings`` the calculations
     *     with the head's employment income varied, and ``at_own_earnings`` those
     *     at the household's own earnings, or null. API v2 checks that the first
     *     have axes and the second none, not which input varies or that both sides'
     *     axes are the same.
     */
    CardChartItem: {
      /** Variable */
      variable: string;
      across_earnings: components['schemas']['SideCalculationsItem'];
      at_own_earnings: components['schemas']['SideCalculationsItem'] | null;
    };
    /**
     * CardHousehold
     * @description The household a card shows, by its household report and that report's run.
     *
     *     ``report_id`` is the household report, ``run_id`` the run of it whose
     *     results the card shows, and ``name`` what the page calls the household.
     */
    CardHousehold: {
      /**
       * Report Id
       * Format: uuid
       * @description Exact resource UUID
       */
      report_id: string;
      /**
       * Run Id
       * Format: uuid
       * @description Exact resource UUID
       */
      run_id: string;
      /** Name */
      name: string;
    };
    /**
     * CardHouseholdItem
     * @description The household a card shows.
     *
     *     ``report_id`` is its household report's ID, ``run_id`` the run of that
     *     report whose results the card shows (``GET
     *     /v2/reports/{report_id}?run_id=``), and ``name`` what the page calls it.
     */
    CardHouseholdItem: {
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Run Id
       * Format: uuid
       */
      run_id: string;
      /** Name */
      name: string;
    };
    /**
     * CliffCalculationItem
     * @description How far one side's cliff calculation of its simulation run has got.
     *
     *     ``status`` is ``not_calculated`` while the simulation run has no cliff
     *     calculation, ``pending`` or ``running`` while one is under way,
     *     ``succeeded`` once it has its result, and ``failed`` once its newest
     *     calculation failed and none is under way; ``error_message`` then says
     *     why, and is null otherwise.
     */
    CliffCalculationItem: {
      /**
       * Status
       * @enum {string}
       */
      status: 'not_calculated' | 'pending' | 'running' | 'succeeded' | 'failed';
      /** Error Message */
      error_message: string | null;
    };
    /**
     * CliffImpact
     * @description Exposure to tax-benefit cliffs under the baseline and under the reform.
     */
    CliffImpact: {
      baseline: components['schemas']['CliffImpactInSimulation'];
      reform: components['schemas']['CliffImpactInSimulation'];
    };
    /**
     * CliffImpactInSimulation
     * @description Net income lost to a small earnings rise, and the share of adults on a cliff.
     */
    CliffImpactInSimulation: {
      /** Cliff Gap */
      cliff_gap: number;
      /** Cliff Share */
      cliff_share: number;
    };
    /**
     * CongressionalDistrictImpact
     * @description The reform's impact in one US congressional district.
     *
     *     ``district`` is the state and two-digit number, such as ``"CA-12"``; an
     *     at-large district is ``01``. The percentages are the shares of people
     *     whose household net income rises, falls or stays the same.
     */
    CongressionalDistrictImpact: {
      /** District */
      district: string;
      /** Average Household Income Change */
      average_household_income_change: number;
      /** Relative Household Income Change */
      relative_household_income_change: number;
      /** Winner Percentage */
      winner_percentage: number;
      /** Loser Percentage */
      loser_percentage: number;
      /** No Change Percentage */
      no_change_percentage: number;
      /** Population */
      population: number;
    };
    /**
     * CongressionalDistrictImpacts
     * @description The reform's impact in each congressional district of a US state report.
     */
    CongressionalDistrictImpacts: {
      /** Districts */
      districts: components['schemas']['CongressionalDistrictImpact'][];
    };
    /**
     * ConstituencyImpact
     * @description The reform's impact in one UK parliamentary constituency.
     */
    ConstituencyImpact: {
      /** Average Household Income Change */
      average_household_income_change: number;
      /** Relative Household Income Change */
      relative_household_income_change: number;
      /** Population */
      population: number;
      /** Disclosure Tier */
      disclosure_tier: ('reported' | 'approximate') | null;
      /** Average Household Income Change Lower */
      average_household_income_change_lower: number | null;
      /** Average Household Income Change Upper */
      average_household_income_change_upper: number | null;
      /** Relative Household Income Change Lower */
      relative_household_income_change_lower: number | null;
      /** Relative Household Income Change Upper */
      relative_household_income_change_upper: number | null;
      /** Constituency Code */
      constituency_code: string;
      /** Constituency Name */
      constituency_name: string;
    };
    /**
     * CountryItem
     * @description One served country, the calculations it supports and the versions it runs.
     *
     *     ``id`` is the value other v2 resources take as ``country_id``.
     *     ``household_enabled`` means household calculations and saved households
     *     are available; ``society_wide_enabled`` means society-wide reports are,
     *     and is only set for a country that is also household enabled.
     *     ``current_versions`` are the country package and PolicyEngine.py versions
     *     API v1 runs now, which a new calculation uses.
     */
    CountryItem: {
      /** Id */
      id: string;
      /** Household Enabled */
      household_enabled: boolean;
      /** Society Wide Enabled */
      society_wide_enabled: boolean;
      current_versions: components['schemas']['PackageVersionsItem'];
    };
    /**
     * CountryListResponse
     * @description Success envelope: ``status`` "ok", a null ``message`` and the countries.
     */
    CountryListResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['CountryListResult'];
    };
    /**
     * CountryListResult
     * @description Every served country, ordered by ``id``.
     */
    CountryListResult: {
      /** Items */
      items: components['schemas']['CountryItem'][];
    };
    /**
     * CreatedReportUnreadableResponse
     * @description The 502 answer when the created report cannot be read back.
     *
     *     The simulation service created ``report_id`` with the run ``run_id`` (a
     *     report run, or a budget window's budget-window run), so the caller reads
     *     it with ``GET /v2/reports/{report_id}?run_id={run_id}`` rather than
     *     submitting it again.
     */
    CreatedReportUnreadableResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Run Id
       * Format: uuid
       */
      run_id: string;
    };
    /**
     * CreatedSimulationUnreadableResponse
     * @description The 502 answer when the created simulation cannot be read back.
     *
     *     The simulation service created ``simulation_id``, so the caller reads it
     *     with ``GET /v2/simulations/{simulation_id}`` rather than submitting it
     *     again.
     */
    CreatedSimulationUnreadableResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Simulation Id
       * Format: uuid
       */
      simulation_id: string;
    };
    /**
     * DecileChange
     * @description The change in average household net income in each decile, ``"1"`` to ``"10"``.
     *
     *     ``average`` is the absolute change and ``relative`` the change as a
     *     fraction of the decile's baseline average.
     */
    DecileChange: {
      /** Average */
      average: {
        [key: string]: number;
      };
      /** Relative */
      relative: {
        [key: string]: number;
      };
    };
    /**
     * DeploymentResponse
     * @description The policyengine.py version this revision serves, and since when.
     *
     *     ``policyengine_version_live_since`` is when this .py version first went
     *     live: redeploys that keep the version keep the date. It is null on a
     *     revision deployed before the deploy recorded it, outside Cloud Run, or
     *     when the version the deploy dated is not the installed one.
     */
    DeploymentResponse: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Policyengine Version Live Since */
      policyengine_version_live_since: string | null;
      /** Revision */
      revision: string | null;
    };
    /**
     * DynamicCreateRequest
     * @description Native body containing immutable dynamic content only.
     *
     *     A dynamic holds the model's assumptions: parameters under
     *     ``gov.simulation``, plus ``simulation`` in the US and ``gov.dynamic`` in
     *     the UK. Any other parameter belongs in a policy (``POST /v2/policies``).
     */
    DynamicCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Tax Benefit Model Id
       * Format: uuid
       */
      tax_benefit_model_id: string;
      /**
       * Parameter Values
       * @description The model assumptions the dynamic sets, by catalog parameter ID: parameters under gov.simulation, plus simulation in the US and gov.dynamic in the UK. At least one: for none, send dynamic_id null.
       */
      parameter_values: components['schemas']['PolicyParameterValueInput'][];
    };
    /**
     * DynamicDetailResponse
     * @description Success response holding one dynamic.
     */
    DynamicDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['DynamicDetailResult'];
    };
    /**
     * DynamicDetailResult
     * @description Result holding one dynamic in ``item``.
     */
    DynamicDetailResult: {
      item: components['schemas']['DynamicItem'];
    };
    /**
     * DynamicItem
     * @description A stored dynamic: the model assumptions a simulation applies with its policy.
     *
     *     Dynamics are stored as policies are: immutable, bound to one catalog
     *     version and deduplicated, so creating one with identical content returns
     *     the existing dynamic and its ``id``. A dynamic has no name; a user's saved
     *     dynamic names it.
     */
    DynamicItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /**
       * Tax Benefit Model Id
       * Format: uuid
       */
      tax_benefit_model_id: string;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
      /** Parameter Values */
      parameter_values: components['schemas']['PolicyParameterValueItem'][];
      /**
       * Missing Parameters
       * @description The parameter paths this dynamic sets that the current tax-benefit model (the catalog of the running PolicyEngine.py version) no longer has, sorted; empty when it has them all. Null when that catalog is not published, so nothing could be checked. A dynamic with missing parameters cannot be run on the current model.
       */
      missing_parameters: string[] | null;
    };
    /**
     * EconomyReportCreateRequest
     * @description An economy report to create; ``country_id`` must match the query's.
     *
     *     Each simulation's empty object is current law. No field names a
     *     PolicyEngine.py version: the report runs on the one API v1 is deployed
     *     with.
     */
    EconomyReportCreateRequest: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'economy';
      /**
       * Label
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      label?: string | null;
      /**
       * Description
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      description?: string | null;
      /**
       * Year
       * @description The year
       */
      year: number;
      /** Region Code */
      region_code: string;
      baseline: components['schemas']['PolicyChoice'];
      reform: components['schemas']['PolicyChoice'];
      /** Spm */
      spm?: components['schemas']['SPMSelection'];
      /**
       * Include Cliffs
       * @default false
       */
      include_cliffs: boolean;
      /**
       * Data Source
       * @constant
       */
      data_source?: 'local_area_dataset';
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
    };
    /**
     * EconomyResult
     * @description A report run's single-year economy result, in the format the app reads.
     *
     *     ``model_version`` is the country package version the run used, and
     *     ``data_version`` the data release. ``spm_provenance`` is the baseline's
     *     and reform's SPM calculation receipts the simulation service stored, as
     *     the Public API's ``SPMComparisonProvenance`` (serialized, as the Public
     *     API serializes it elsewhere, with package names as its runtime version
     *     keys), or null. ``wealth_decile`` and ``intra_wealth_decile`` are UK-only;
     *     ``poverty_by_race`` and ``congressional_district_impact`` US-only; the
     *     constituency and local-authority impacts are UK-only and null when the
     *     run did not compute them; a local-area report's run computes both, so a
     *     level whose every area was withheld is empty. ``constituency_withheld_codes``
     *     and ``local_authority_withheld_codes`` are a local-area report's sorted
     *     codes of the areas each level withheld, empty when it withheld none; for
     *     every other report they are null and left out of the JSON, as the
     *     simulation service leaves them out. ``labor_supply_response`` is null
     *     when the run did not compute it, and ``cliff_impact`` until both
     *     simulation runs' cliff calculations have succeeded: a run's cliffs are
     *     calculated apart from it, and the report's ``cliffs`` says how far they
     *     have got.
     */
    EconomyResult: {
      spm_provenance: components['schemas']['SPMComparisonProvenance'] | null;
      /** Model Version */
      model_version: string;
      /** Data Version */
      data_version: string;
      budget: components['schemas']['BudgetaryImpact'];
      /** Detailed Budget */
      detailed_budget: {
        [key: string]: components['schemas']['ProgramBudget'];
      };
      decile: components['schemas']['DecileChange'];
      inequality: components['schemas']['InequalityChange'];
      poverty: components['schemas']['PovertyByAge'];
      poverty_by_gender: components['schemas']['PovertyByGender'];
      poverty_by_race: components['schemas']['PovertyByRace'] | null;
      intra_decile: components['schemas']['IntraDecileShares'];
      wealth_decile: components['schemas']['DecileChange'] | null;
      intra_wealth_decile: components['schemas']['IntraDecileShares'] | null;
      labor_supply_response: components['schemas']['LaborSupplyResponse'] | null;
      /** Constituency Impact */
      constituency_impact: components['schemas']['ConstituencyImpact'][] | null;
      /** Local Authority Impact */
      local_authority_impact: components['schemas']['LocalAuthorityImpact'][] | null;
      congressional_district_impact: components['schemas']['CongressionalDistrictImpacts'] | null;
      /** Constituency Withheld Codes */
      constituency_withheld_codes?: string[] | null;
      /** Local Authority Withheld Codes */
      local_authority_withheld_codes?: string[] | null;
      cliff_impact: components['schemas']['CliffImpact'] | null;
    };
    FiniteJsonValue:
      | components['schemas']['FiniteJsonValue'][]
      | {
          [key: string]: components['schemas']['FiniteJsonValue'];
        }
      | string
      | boolean
      | number
      | null;
    /**
     * GenderPoverty
     * @description Poverty rates for males and females.
     */
    GenderPoverty: {
      male: components['schemas']['BaselineReformValue'];
      female: components['schemas']['BaselineReformValue'];
    };
    /**
     * HealthNotReadyResponse
     * @description Health-check result while warmup runs or the configuration is invalid.
     */
    HealthNotReadyResponse: {
      /**
       * Status
       * @constant
       */
      status: 'not_ready';
    };
    /**
     * HealthResponse
     * @description Health-check result showing that the API has warmed up and can serve requests.
     */
    HealthResponse: {
      /**
       * Status
       * @constant
       */
      status: 'healthy';
    };
    /**
     * HouseholdCalculationAxis
     * @description One input varied across points.
     *
     *     The variable ``name`` takes ``count`` evenly spaced values from ``min`` to
     *     ``max`` in ``period`` (the calculation's year when omitted), for the
     *     entity member at position ``index`` (the first when omitted).
     */
    HouseholdCalculationAxis: {
      /** Name */
      name: string;
      /** Count */
      count: number;
      /** Min */
      min: number;
      /** Max */
      max: number;
      /** Period */
      period?: string | number | null;
      /** Index */
      index?: number | null;
    };
    /**
     * HouseholdCalculationErrorItem
     * @description Why a calculation failed.
     *
     *     ``code`` is the household function's error code: ``invalid_inputs``,
     *     with ``input_errors`` naming each input the country model does not
     *     recognize; ``invalid_household``; ``invalid_spm_selection``, with
     *     ``spm_error``; ``bundle_mismatch``; or ``calculation_failed``. It is null
     *     when the calculation failed for another reason, such as a household
     *     function that raised or was cancelled; ``message`` is then the job's
     *     one-line error, such as ``household_function_error: …`` or
     *     ``household_function_cancelled: …``, and submitting again may succeed.
     */
    HouseholdCalculationErrorItem: {
      /** Code */
      code: string | null;
      /** Message */
      message: string;
      /** Input Errors */
      input_errors: {
        [key: string]: components['schemas']['JsonValue'];
      }[];
      /** Spm Error */
      spm_error: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
    };
    /**
     * HouseholdCalculationItem
     * @description A household calculation and its outcome.
     *
     *     ``status`` moves from ``pending`` through ``running`` to ``succeeded``,
     *     with ``result``, or ``failed``, with ``error``. ``household_id`` is null
     *     for a calculation of a household sent in the request rather than stored.
     *     ``policy_id`` is null for current law, for parameter values sent with such
     *     a household, and once the policy is deleted. ``dynamic_id`` is the dynamic
     *     whose model assumptions apply, null for none or once the dynamic is
     *     deleted. ``catalog_version_id``, ``country_package_version`` and
     *     ``policyengine_version`` are those the calculation runs with.
     */
    HouseholdCalculationItem: {
      /**
       * Calculation Id
       * Format: uuid
       */
      calculation_id: string;
      /** Country Id */
      country_id: string;
      /** Household Id */
      household_id: string | null;
      /** Policy Id */
      policy_id: string | null;
      /** Dynamic Id */
      dynamic_id: string | null;
      /** Year */
      year: number;
      /**
       * Catalog Version Id
       * Format: uuid
       */
      catalog_version_id: string;
      /** Country Package Version */
      country_package_version: string;
      /** Policyengine Version */
      policyengine_version: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Started At */
      started_at: string | null;
      /** Completed At */
      completed_at: string | null;
      result: components['schemas']['HouseholdCalculationOutputItem'] | null;
      error: components['schemas']['HouseholdCalculationErrorItem'] | null;
    };
    /**
     * HouseholdCalculationOutputItem
     * @description A succeeded calculation's household.
     *
     *     ``household`` is the household, stored or sent in the request, in the
     *     situation shape (people and groups keyed by their record IDs or the names
     *     the caller gave them) with each calculated value filled in by
     *     period. ``warnings`` lists inputs the country model ignored. In the US,
     *     ``spm_config`` is the SPM selection the calculation applied and
     *     ``spm_provenance`` its receipt; both are null elsewhere.
     */
    HouseholdCalculationOutputItem: {
      /** Household */
      household: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /** Warnings */
      warnings: string[];
      /** Spm Config */
      spm_config: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
      /** Spm Provenance */
      spm_provenance: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
    };
    /**
     * HouseholdCalculationRequest
     * @description A stored household to calculate under a stored policy, or current law.
     *
     *     ``household_id``, ``policy_id`` and ``dynamic_id`` name records of
     *     ``country_id`` stored through ``/v2/households``, ``/v2/policies`` and
     *     ``/v2/dynamics``; without ``policy_id`` the household is calculated under
     *     current law, and without ``dynamic_id`` with no model assumptions beyond
     *     the model's defaults, for the household's ``default_year``. Each group
     *     in ``axes`` varies its inputs together across ``count`` points; several
     *     groups form a grid of at most 10,000 points. ``add_missing_variables``
     *     returns every variable the household lacks.
     *     ``variables`` instead names the variables to calculate: each is added,
     *     empty, wherever the household gives it no value for that year, and
     *     calculated, and the household's own values are kept. It holds at most
     *     10,000 distinct names of 1 to 255 characters with no NUL character, each
     *     a variable of the running catalog version (unchecked when that version
     *     has no published catalog for the country), and is not given with
     *     ``add_missing_variables`` true; an empty list adds none. ``spm`` selects
     *     the SPM forecast scenario and geography for a US household. Each
     *     submission starts a new calculation.
     */
    HouseholdCalculationRequest: {
      /** Axes */
      axes?: components['schemas']['HouseholdCalculationAxis'][][] | null;
      /**
       * Add Missing Variables
       * @default false
       */
      add_missing_variables: boolean;
      /** Variables */
      variables?: string[] | null;
      /** Spm */
      spm?: components['schemas']['SPMSelection'];
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Household Id
       * Format: uuid
       */
      household_id: string;
      /** Policy Id */
      policy_id?: string | null;
      /** Dynamic Id */
      dynamic_id?: string | null;
    };
    /**
     * HouseholdCalculationResponse
     * @description Success response holding one calculation.
     */
    HouseholdCalculationResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['HouseholdCalculationResult'];
    };
    /**
     * HouseholdCalculationResult
     * @description Result holding one calculation in ``item``.
     */
    HouseholdCalculationResult: {
      item: components['schemas']['HouseholdCalculationItem'];
    };
    /**
     * HouseholdCalculationSubmittedItem
     * @description A calculation the simulation service accepted.
     *
     *     Poll ``GET /v2/household-calculations/{calculation_id}`` until ``status``
     *     is ``succeeded`` or ``failed``. ``household_id`` and ``policy_id`` are
     *     null for a household and parameter values given in the request, which
     *     are not stored. ``dynamic_id`` is the dynamic whose model assumptions
     *     apply, null for none. ``year`` is the year calculated: a stored
     *     household's default year, or the year given with the household.
     */
    HouseholdCalculationSubmittedItem: {
      /**
       * Calculation Id
       * Format: uuid
       */
      calculation_id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Country Id */
      country_id: string;
      /** Household Id */
      household_id: string | null;
      /** Policy Id */
      policy_id: string | null;
      /** Dynamic Id */
      dynamic_id: string | null;
      /** Year */
      year: number;
    };
    /**
     * HouseholdCalculationSubmittedResponse
     * @description Success response holding the accepted calculation.
     */
    HouseholdCalculationSubmittedResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['HouseholdCalculationSubmittedResult'];
    };
    /**
     * HouseholdCalculationSubmittedResult
     * @description Result holding the accepted calculation in ``item``.
     */
    HouseholdCalculationSubmittedResult: {
      item: components['schemas']['HouseholdCalculationSubmittedItem'];
    };
    /**
     * HouseholdCreateRequest
     * @description Native immutable household content with no presentation or model fields.
     */
    HouseholdCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Default Year
       * @description Default year for values without explicit period keys
       */
      default_year: number;
      /** Household Data */
      household_data:
        | components['schemas']['USHouseholdDocument-Input']
        | components['schemas']['UKHouseholdDocument'];
    };
    /**
     * HouseholdDetailResponse
     * @description Success response holding one household.
     */
    HouseholdDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['HouseholdDetailResult'];
    };
    /**
     * HouseholdDetailResult
     * @description Result holding one household in ``item``.
     */
    HouseholdDetailResult: {
      item: components['schemas']['HouseholdItem'];
    };
    /**
     * HouseholdEntityRecord
     * @description One group entity in a household, such as a tax unit or a benefit unit.
     *
     *     ``id`` is unique within its collection and is what people's ``memberships``
     *     refer to. ``values`` maps variable names to values, and ``source_name``
     *     optionally keeps the entity's original name, such as its key in a v1 household.
     */
    HouseholdEntityRecord: {
      /** Id */
      id: string;
      /** Source Name */
      source_name?: string | null;
      /** Values */
      values: {
        [key: string]: components['schemas']['JsonValue'];
      };
    };
    /**
     * HouseholdItem
     * @description A stored household.
     *
     *     Households are immutable and deduplicated: creating one with identical
     *     content returns the existing household and its ``id``.
     */
    HouseholdItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Default Year */
      default_year: number | null;
      /** Household Data */
      household_data:
        | components['schemas']['USHouseholdDocument-Output']
        | components['schemas']['UKHouseholdDocument'];
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * HouseholdPersonRecord
     * @description One person in a household.
     *
     *     ``memberships`` maps each of the country's entity collections to the ``id``
     *     of the group the person belongs to, and must name every collection.
     */
    HouseholdPersonRecord: {
      /** Id */
      id: string;
      /** Source Name */
      source_name?: string | null;
      /** Values */
      values: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /** Memberships */
      memberships: {
        [key: string]: string;
      };
    };
    /**
     * HouseholdPolicyChoice
     * @description A household simulation's stored policy and dynamic; neither means current law.
     *
     *     No policy is current law, and no dynamic no model assumptions beyond the
     *     model's defaults. The simulation service applies the dynamic's values
     *     with the policy's, and refuses a parameter both set.
     */
    HouseholdPolicyChoice: {
      /** Policy Id */
      policy_id?: string | null;
      /** Dynamic Id */
      dynamic_id?: string | null;
    };
    /**
     * HouseholdReportCreateRequest
     * @description A household report to create; ``country_id`` must match the query's.
     *
     *     It calculates the stored household ``household_id`` in its default year
     *     under ``baseline`` and ``reform``; each empty object is current law, and a
     *     null or omitted ``reform`` makes a report of the baseline alone. No field
     *     names a year or a PolicyEngine.py version.
     */
    HouseholdReportCreateRequest: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'household';
      /**
       * Label
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      label?: string | null;
      /**
       * Description
       * @description Optional, and stored nowhere: a report's label and description are the name and description of each user's saved report (/v2/user-reports).
       */
      description?: string | null;
      /**
       * Household Id
       * Format: uuid
       * @description Exact resource UUID
       */
      household_id: string;
      baseline: components['schemas']['HouseholdPolicyChoice'];
      reform?: components['schemas']['HouseholdPolicyChoice'] | null;
      /** Variables */
      variables?: string[] | null;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
    };
    /**
     * HouseholdReportFailureItem
     * @description Why each side of a failed run failed, as the household function said.
     *
     *     A side is null when it succeeded, or failed without the household
     *     function's error, as a run Modal refused does; the run's
     *     ``error_message`` still says why it failed. ``reform`` is also null for
     *     a report of the baseline alone.
     */
    HouseholdReportFailureItem: {
      baseline: components['schemas']['HouseholdReportSideFailureItem'] | null;
      reform: components['schemas']['HouseholdReportSideFailureItem'] | null;
    };
    /**
     * HouseholdReportItem
     * @description A household report with its run's outcome.
     *
     *     ``result`` holds the calculated households once the run read has
     *     succeeded, and ``failure`` each side's error once it has failed; each is
     *     null otherwise. ``calculated_variables`` names the variables each side's
     *     run calculates, whatever its status, and is null for a report with no
     *     run.
     */
    HouseholdReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      current_versions: components['schemas']['PackageVersionsItem'];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'household';
      /**
       * Household Id
       * Format: uuid
       */
      household_id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['ReportRunItem'] | null;
      result: components['schemas']['HouseholdReportResultItem'] | null;
      failure: components['schemas']['HouseholdReportFailureItem'] | null;
      calculated_variables: components['schemas']['CalculatedVariablesItem'] | null;
    };
    /**
     * HouseholdReportResultItem
     * @description Each simulation's calculated household.
     *
     *     Each is the stored household with every value its calculation filled in,
     *     as ``/v2/household-calculations`` answers one. ``reform`` is null for a
     *     report of the baseline alone.
     */
    HouseholdReportResultItem: {
      baseline: components['schemas']['HouseholdCalculationOutputItem'];
      reform: components['schemas']['HouseholdCalculationOutputItem'] | null;
    };
    /**
     * HouseholdReportSideFailureItem
     * @description The household function's error for one side's calculation.
     *
     *     ``code`` is its error code, such as ``invalid_inputs``, with
     *     ``input_errors`` naming each input the country model does not recognize
     *     and ``spm_error`` an SPM error.
     */
    HouseholdReportSideFailureItem: {
      /** Code */
      code: string;
      /** Message */
      message: string;
      /** Input Errors */
      input_errors: {
        [key: string]: components['schemas']['JsonValue'];
      }[];
      /** Spm Error */
      spm_error: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
    };
    /**
     * HouseholdReportSummaryItem
     * @description A household report: one stored household under a baseline and a reform.
     *
     *     Both simulations calculate the household ``household_id`` in its default
     *     year, ``year``; ``reform_simulation`` is null for a report of the
     *     baseline alone. ``run`` is the run the read answers, chosen as for an
     *     economy report, naming each simulation's run; ``status`` is that run's,
     *     or ``not_run`` without one.
     */
    HouseholdReportSummaryItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      current_versions: components['schemas']['PackageVersionsItem'];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'household';
      /**
       * Household Id
       * Format: uuid
       */
      household_id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['ReportRunItem'] | null;
    };
    /**
     * HouseholdRunCalculationItem
     * @description One extra calculation of a side of a household report's run.
     *
     *     It calculates ``variables`` (sorted, distinct names) for the side's
     *     stored household, policy, dynamic and year, on its run's versions:
     *     for the household as entered when ``axes`` is null, or varied along
     *     ``axes``, as ``/v2/household-calculations`` takes them. Read it again
     *     until ``status`` is ``succeeded`` or ``failed``. ``result`` is the
     *     calculated household once it has succeeded, with one value per period
     *     for each listed variable, or one list per period when varied along
     *     axes, and null otherwise; ``error_message`` says why it failed, as
     *     ``code: message``, and is null otherwise. ``completed_at`` is null until
     *     it has finished.
     */
    HouseholdRunCalculationItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Variables */
      variables: string[];
      /** Axes */
      axes:
        | {
            [key: string]: components['schemas']['JsonValue'];
          }[][]
        | null;
      result: components['schemas']['HouseholdCalculationOutputItem'] | null;
      /** Error Message */
      error_message: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Completed At */
      completed_at: string | null;
    };
    /**
     * HouseholdRunCalculationResponse
     * @description Success response holding one extra calculation.
     */
    HouseholdRunCalculationResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['HouseholdRunCalculationResult'];
    };
    /**
     * HouseholdRunCalculationResult
     * @description Result holding one extra calculation in ``item``.
     */
    HouseholdRunCalculationResult: {
      item: components['schemas']['HouseholdRunCalculationItem'];
    };
    /**
     * HouseholdRunCalculationsCreatedResponse
     * @description Success response holding each side's extra calculation.
     */
    HouseholdRunCalculationsCreatedResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['HouseholdRunCalculationsCreatedResult'];
    };
    /**
     * HouseholdRunCalculationsCreatedResult
     * @description Each side's extra calculation of a household report's run.
     *
     *     ``reform`` is null for a report of the baseline alone. A report comparing
     *     a policy with itself names one calculation on both sides.
     */
    HouseholdRunCalculationsCreatedResult: {
      baseline: components['schemas']['HouseholdRunCalculationItem'];
      reform: components['schemas']['HouseholdRunCalculationItem'] | null;
    };
    /**
     * HouseholdRunCalculationsRequest
     * @description The variables to calculate on each side of a household report's run.
     *
     *     ``variables`` lists 1 to 10,000 distinct names of 1 to 255 characters,
     *     each a variable of the running catalog version. ``axes`` varies the
     *     stored household's inputs across points, as ``/v2/household-calculations``
     *     takes axes for a stored household: the axes of one group vary together,
     *     so they share one point count, and the groups form a grid of at most
     *     10,000 points. Without ``axes``, or with null, the household is
     *     calculated as stored. No other field is accepted.
     */
    HouseholdRunCalculationsRequest: {
      /** Variables */
      variables: string[];
      /** Axes */
      axes?: components['schemas']['HouseholdCalculationAxis'][][] | null;
    };
    /**
     * HouseholdRunCalculationsUnreadableResponse
     * @description The 502 answer when the calculations exist but can't be read back.
     *
     *     The caller reads each with ``GET
     *     /v2/household-run-calculations/{id}`` rather than requesting them again.
     *     ``reform_calculation_id`` is null for a report of the baseline alone.
     */
    HouseholdRunCalculationsUnreadableResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Baseline Calculation Id
       * Format: uuid
       */
      baseline_calculation_id: string;
      /** Reform Calculation Id */
      reform_calculation_id: string | null;
    };
    /**
     * InequalityChange
     * @description The Gini coefficient and the top 10% and top 1% income shares.
     */
    InequalityChange: {
      gini: components['schemas']['BaselineReformValue'];
      top_10_pct_share: components['schemas']['BaselineReformValue'];
      top_1_pct_share: components['schemas']['BaselineReformValue'];
    };
    /**
     * InlineHouseholdCalculationRequest
     * @description A household given in the request, to calculate for one year.
     *
     *     ``household`` is the situation ``/calculate`` takes, without axes: its
     *     people and groups by plural (``people``, ``households``, ``tax_units``
     *     and so on), each record keyed by a name, with the groups' ``members``
     *     and one plain value per variable, such as ``"age": 40``, which is
     *     ``year``'s value; ``null`` asks for a value to be calculated. A variable
     *     may instead give values by month of ``year``, keyed ``YYYY-MM`` (such as
     *     ``{"2026-01": 4000}``), which are calculated as given; a value given by
     *     any other period is refused. ``policy`` gives each parameter's values by
     *     period, as ``/calculate``'s policy does; without it the household is
     *     calculated under current law. Each group in ``axes`` varies its inputs
     *     in ``year`` across ``count`` points; several groups form a grid of at
     *     most 10,000 points. ``add_missing_variables``, ``variables`` and ``spm``
     *     are as for a stored household. Neither the household nor the policy is stored, and
     *     the calculation is answered with no household or policy ID. Each
     *     submission starts a new calculation.
     */
    InlineHouseholdCalculationRequest: {
      /** Axes */
      axes?: components['schemas']['HouseholdCalculationAxis'][][] | null;
      /**
       * Add Missing Variables
       * @default false
       */
      add_missing_variables: boolean;
      /** Variables */
      variables?: string[] | null;
      /** Spm */
      spm?: components['schemas']['SPMSelection'];
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Year
       * @description The calculation's year: the year of every plain value in household, of axes without a period, and of the variables add_missing_variables adds
       */
      year: number;
      /** Household */
      household: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /** Policy */
      policy?: {
        [key: string]: {
          [key: string]: components['schemas']['JsonValue'];
        };
      } | null;
    };
    /**
     * IntraDecileShares
     * @description Shares of people in each decile who gain or lose, by size of the change.
     *
     *     ``deciles`` lists each category's share for deciles 1 to 10 in order, and
     *     ``all`` is each category's mean over those deciles.
     */
    IntraDecileShares: {
      /** Deciles */
      deciles: {
        [key: string]: number[];
      };
      /** All */
      all: {
        [key: string]: number;
      };
    };
    /**
     * InvitationAcceptRequest
     * @description The token from an invitation's link, from its ``#token=`` fragment.
     */
    InvitationAcceptRequest: {
      /** Token */
      token: string;
    };
    /**
     * InvitationAcceptanceItem
     * @description The user's type after accepting an invitation, and before.
     *
     *     ``type_changed`` is false when the user already had the invited type or a
     *     higher one: an invitation never lowers a type.
     */
    InvitationAcceptanceItem: {
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'standard' | 'author' | 'admin';
      /**
       * Previous User Type
       * @enum {string}
       */
      previous_user_type: 'standard' | 'author' | 'admin';
      /** Type Changed */
      type_changed: boolean;
    };
    /**
     * InvitationAcceptanceResponse
     * @description Success response holding an accepted invitation's outcome.
     */
    InvitationAcceptanceResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['InvitationAcceptanceResult'];
    };
    /**
     * InvitationAcceptanceResult
     * @description Result holding the accepted invitation's outcome in ``item``.
     */
    InvitationAcceptanceResult: {
      item: components['schemas']['InvitationAcceptanceItem'];
    };
    /**
     * InvitationCreateRequest
     * @description The address an admin invites, and the type the invitation grants.
     *
     *     ``email`` is stripped of surrounding whitespace and must be one address:
     *     an @ with text on both sides and no whitespace, < or >.
     */
    InvitationCreateRequest: {
      /** Email */
      email: string;
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'author' | 'admin';
    };
    JsonValue: unknown;
    /**
     * LaborSupplyDecileValues
     * @description Income- and substitution-effect responses by income decile number.
     */
    LaborSupplyDecileValues: {
      /** Income */
      income: {
        [key: string]: number;
      };
      /** Substitution */
      substitution: {
        [key: string]: number;
      };
    };
    /**
     * LaborSupplyDeciles
     * @description Labour supply responses by decile: per household, and relative to earnings.
     */
    LaborSupplyDeciles: {
      average: components['schemas']['LaborSupplyDecileValues'];
      relative: components['schemas']['LaborSupplyDecileValues'];
    };
    /**
     * LaborSupplyHours
     * @description Total weekly hours under the baseline and reform, and the change's effects.
     */
    LaborSupplyHours: {
      /** Baseline */
      baseline: number;
      /** Reform */
      reform: number;
      /** Change */
      change: number;
      /** Income Effect */
      income_effect: number;
      /** Substitution Effect */
      substitution_effect: number;
    };
    /**
     * LaborSupplyRelativeResponse
     * @description Income- and substitution-effect responses relative to baseline earnings.
     */
    LaborSupplyRelativeResponse: {
      /** Income */
      income: number;
      /** Substitution */
      substitution: number;
    };
    /**
     * LaborSupplyResponse
     * @description The behavioural labour supply response to the reform.
     *
     *     ``income_lsr`` and ``substitution_lsr`` are the earnings changes from the
     *     two effects, and ``total_change`` their sum.
     */
    LaborSupplyResponse: {
      /** Substitution Lsr */
      substitution_lsr: number;
      /** Income Lsr */
      income_lsr: number;
      relative_lsr: components['schemas']['LaborSupplyRelativeResponse'];
      /** Total Change */
      total_change: number;
      /** Revenue Change */
      revenue_change: number;
      decile: components['schemas']['LaborSupplyDeciles'];
      hours: components['schemas']['LaborSupplyHours'];
    };
    /**
     * LatestTypeChangeItem
     * @description The user's most recent type change, from ``previous_user_type``.
     */
    LatestTypeChangeItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Previous User Type
       * @enum {string}
       */
      previous_user_type: 'standard' | 'author' | 'admin';
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'standard' | 'author' | 'admin';
      /**
       * Changed At
       * Format: date-time
       */
      changed_at: string;
    };
    /**
     * LocalAuthorityImpact
     * @description The reform's impact in one UK local authority.
     */
    LocalAuthorityImpact: {
      /** Average Household Income Change */
      average_household_income_change: number;
      /** Relative Household Income Change */
      relative_household_income_change: number;
      /** Population */
      population: number;
      /** Disclosure Tier */
      disclosure_tier: ('reported' | 'approximate') | null;
      /** Average Household Income Change Lower */
      average_household_income_change_lower: number | null;
      /** Average Household Income Change Upper */
      average_household_income_change_upper: number | null;
      /** Relative Household Income Change Lower */
      relative_household_income_change_lower: number | null;
      /** Relative Household Income Change Upper */
      relative_household_income_change_upper: number | null;
      /** Local Authority Code */
      local_authority_code: string;
      /** Local Authority Name */
      local_authority_name: string;
    };
    /**
     * MarkdownBlock
     * @description A section of Markdown the author wrote, rendered without raw HTML.
     */
    MarkdownBlock: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: 'markdown';
      /** Markdown */
      markdown: string;
    };
    /**
     * MarkdownBlockItem
     * @description A section of Markdown the author wrote; render it without raw HTML.
     */
    MarkdownBlockItem: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: 'markdown';
      /** Markdown */
      markdown: string;
    };
    /**
     * MeDetailResponse
     * @description Success response holding the current user.
     */
    MeDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MeDetailResult'];
    };
    /**
     * MeDetailResult
     * @description Result holding the current user in ``item``.
     */
    MeDetailResult: {
      item: components['schemas']['MeItem'];
    };
    /**
     * MeExportResponse
     * @description Success response holding the current user's export.
     */
    MeExportResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MeExportResult'];
    };
    /**
     * MeExportResult
     * @description A user and every policy, dynamic, household, simulation and report it saved.
     *
     *     The export covers every country, not only the requested one.
     *     ``GET /v2/me/export`` returns the current user's, and
     *     ``GET /v2/admin/users/{user_id}/saved-items`` a signed-in user's, to admins.
     *     ``user_report_households`` are the household links of the user's
     *     user-report associations, each as
     *     ``GET /v2/user-reports/{user_report_id}/households`` lists it.
     */
    MeExportResult: {
      user: components['schemas']['MeItem'] | null;
      /** Policies */
      policies: components['schemas']['UserPolicyItem'][];
      /** Dynamics */
      dynamics: components['schemas']['UserDynamicItem'][];
      /** Households */
      households: components['schemas']['UserHouseholdItem'][];
      /** Simulations */
      simulations: components['schemas']['UserSimulationItem'][];
      /** Reports */
      reports: components['schemas']['UserReportItem'][];
      /** User Report Households */
      user_report_households: components['schemas']['UserReportHouseholdItem'][];
    };
    /**
     * MeItem
     * @description The current user: a signed-in account or a browser's unauthenticated user.
     *
     *     ``user_type`` says which: ``unauthenticated``, or the signed-in user's
     *     stored type, ``standard``, ``author`` or ``admin``, where each type has
     *     every permission of the types before it. An unauthenticated user has no
     *     primary country, and only a signed-in user can set its names or primary
     *     country.
     */
    MeItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'unauthenticated' | 'standard' | 'author' | 'admin';
      /** Primary Country */
      primary_country: ('us' | 'uk') | null;
      /** First Name */
      first_name: string | null;
      /** Last Name */
      last_name: string | null;
      /** Email */
      email: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
    };
    /**
     * MeReadResponse
     * @description Success response holding the current user and their latest type change.
     */
    MeReadResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MeReadResult'];
    };
    /**
     * MeReadResult
     * @description The current user, and their most recent type change until it is dismissed.
     *
     *     ``latest_type_change`` is null when the user's type never changed, when
     *     its most recent change was dismissed, and for an unauthenticated user.
     */
    MeReadResult: {
      item: components['schemas']['MeItem'];
      latest_type_change: components['schemas']['LatestTypeChangeItem'] | null;
    };
    /**
     * MeUpgradeResponse
     * @description Success response holding the signed-in account after an upgrade.
     */
    MeUpgradeResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MeUpgradeResult'];
    };
    /**
     * MeUpgradeResult
     * @description The signed-in account after a browser's unauthenticated user moved into it.
     *
     *     ``outcome`` is ``converted`` when the unauthenticated user became the account
     *     in place, ``merged`` when its records moved to an existing account, and
     *     ``none`` when there was no unauthenticated user to move.
     */
    MeUpgradeResult: {
      item: components['schemas']['MeItem'];
      /**
       * Outcome
       * @enum {string}
       */
      outcome: 'converted' | 'merged' | 'none';
    };
    /**
     * MetadataCanonicalParameterValue
     * @description One current-law value of a parameter.
     *
     *     The value applies from start_date until end_date, or indefinitely when
     *     end_date is null.
     */
    MetadataCanonicalParameterValue: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Parameter Id
       * Format: uuid
       */
      parameter_id: string;
      value: components['schemas']['JsonValue'];
      /**
       * Start Date
       * Format: date-time
       */
      start_date: string;
      /** End Date */
      end_date: string | null;
    };
    /**
     * MetadataCatalogDynamicParametersResponse
     * @description Success response holding every dynamic parameter of one catalog version.
     */
    MetadataCatalogDynamicParametersResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataCatalogDynamicParametersResult'];
    };
    /**
     * MetadataCatalogDynamicParametersResult
     * @description Every dynamic parameter of one catalog version, in name order.
     *
     *     Each parameter carries its catalog ID, which ``POST /v2/dynamics`` takes,
     *     its economy and household flags and its current-law values in start-date
     *     order. node_labels maps each ancestor of a parameter that the version
     *     stores as a parameter node to the node's stored label (null when it has
     *     none), for breadcrumbs and grouping; a bracket index such as ``rates[0]``
     *     counts as a child of its schedule ``rates``. node_descriptions has
     *     node_labels' keys, each mapped to the node's stored description (null when
     *     the country package gives none).
     */
    MetadataCatalogDynamicParametersResult: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Catalog Format */
      catalog_format: number | null;
      /** Parameters */
      parameters: components['schemas']['MetadataCatalogParameter'][];
      /** Node Labels */
      node_labels: {
        [key: string]: string | null;
      };
      /** Node Descriptions */
      node_descriptions: {
        [key: string]: string | null;
      };
    };
    /**
     * MetadataCatalogParameter
     * @description A parameter with its current-law values in start-date order.
     */
    MetadataCatalogParameter: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Data Type */
      data_type: string | null;
      /** Unit */
      unit: string | null;
      /** Period */
      period: string | null;
      /** Economy */
      economy: boolean | null;
      /** Household */
      household: boolean | null;
      /** Values */
      values: components['schemas']['MetadataDatedValue'][];
    };
    /**
     * MetadataCatalogParametersResponse
     * @description Success response holding parameters fetched by name, with their values.
     */
    MetadataCatalogParametersResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataCatalogParametersResult'];
    };
    /**
     * MetadataCatalogParametersResult
     * @description Requested parameters of one catalog version, in name order.
     *
     *     node_labels maps each ancestor of a requested parameter that the version
     *     stores as a parameter node to the node's stored label (null when it has
     *     none), for breadcrumbs; a bracket index such as ``rates[0]`` counts as a
     *     child of its schedule ``rates``. missing_names lists requested names the
     *     version has no parameter for.
     */
    MetadataCatalogParametersResult: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Catalog Format */
      catalog_format: number | null;
      /** Parameters */
      parameters: components['schemas']['MetadataCatalogParameter'][];
      /** Node Labels */
      node_labels: {
        [key: string]: string | null;
      };
      /** Missing Names */
      missing_names: string[];
    };
    /**
     * MetadataCatalogVariablesResponse
     * @description Success response holding every variable of one catalog version.
     */
    MetadataCatalogVariablesResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataCatalogVariablesResult'];
    };
    /**
     * MetadataCatalogVariablesResult
     * @description Every variable of one catalog version, in name order.
     *
     *     part_parameter_values has an entry for each parameter path a variable's
     *     adds_parameter_path or subtracts_parameter_path names: that parameter's
     *     current-law values in start-date order, or an empty list when the
     *     catalog has no such parameter.
     */
    MetadataCatalogVariablesResult: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Catalog Format */
      catalog_format: number | null;
      /** Variables */
      variables: components['schemas']['MetadataVariable'][];
      /** Part Parameter Values */
      part_parameter_values: {
        [key: string]: components['schemas']['MetadataDatedValue'][];
      };
    };
    /**
     * MetadataDataset
     * @description A named input dataset available to the selected model version.
     *
     *     These datasets are logical inputs, so storage_path is always null and
     *     is_output_dataset is always false.
     */
    MetadataDataset: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string;
      /** Description */
      description: string | null;
      /** Year */
      year: number;
      /** Storage Path */
      storage_path?: null;
      /**
       * Is Output Dataset
       * @default false
       * @constant
       */
      is_output_dataset: false;
    };
    /**
     * MetadataDatasetDetailResponse
     * @description Success response holding one dataset.
     */
    MetadataDatasetDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataDataset_'];
    };
    /**
     * MetadataDatasetOption
     * @description The national dataset, offered as the default for an economy calculation.
     */
    MetadataDatasetOption: {
      /** Name */
      name: string;
      /** Label */
      label: string;
      /**
       * Default
       * @default true
       * @constant
       */
      default: true;
    };
    /**
     * MetadataDatasetPageResponse
     * @description Success response holding one page of datasets.
     */
    MetadataDatasetPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataDataset_'];
    };
    /**
     * MetadataDatedValue
     * @description A current-law parameter value from start_date until end_date.
     *
     *     A null end_date means the value applies until a later value starts, or
     *     indefinitely.
     */
    MetadataDatedValue: {
      /**
       * Start Date
       * Format: date-time
       */
      start_date: string;
      /** End Date */
      end_date: string | null;
      value: components['schemas']['JsonValue'];
    };
    /** MetadataDetailResult[MetadataCanonicalParameterValue] */
    MetadataDetailResult_MetadataCanonicalParameterValue_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataCanonicalParameterValue'];
    };
    /** MetadataDetailResult[MetadataDataset] */
    MetadataDetailResult_MetadataDataset_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataDataset'];
    };
    /** MetadataDetailResult[MetadataModelVersionDetail] */
    MetadataDetailResult_MetadataModelVersionDetail_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataModelVersionDetail'];
    };
    /** MetadataDetailResult[MetadataModel] */
    MetadataDetailResult_MetadataModel_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataModel'];
    };
    /** MetadataDetailResult[MetadataParameterSummary] */
    MetadataDetailResult_MetadataParameterSummary_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataParameterSummary'];
    };
    /** MetadataDetailResult[MetadataRegion] */
    MetadataDetailResult_MetadataRegion_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataRegion'];
    };
    /** MetadataDetailResult[MetadataVariable] */
    MetadataDetailResult_MetadataVariable_: {
      /** Policyengine Version */
      policyengine_version: string;
      item: components['schemas']['MetadataVariable'];
    };
    /**
     * MetadataDynamicParameterChildPageResponse
     * @description Success response holding one page of a dynamic parameter path's children.
     */
    MetadataDynamicParameterChildPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataParameterChild_'];
    };
    /**
     * MetadataDynamicParameterDetailResponse
     * @description Success response holding one dynamic parameter.
     */
    MetadataDynamicParameterDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataParameterSummary_'];
    };
    /**
     * MetadataDynamicParameterPageResponse
     * @description Success response holding one page of dynamic parameters.
     */
    MetadataDynamicParameterPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataParameterSummary_'];
    };
    /**
     * MetadataDynamicParameterValueDetailResponse
     * @description Success response holding one current-law value of a dynamic parameter.
     */
    MetadataDynamicParameterValueDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataCanonicalParameterValue_'];
    };
    /**
     * MetadataDynamicParameterValuePageResponse
     * @description Success response holding one page of dynamic parameters' current-law values.
     */
    MetadataDynamicParameterValuePageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataCanonicalParameterValue_'];
    };
    /**
     * MetadataEconomyOptions
     * @description The region, year and dataset choices for an economy calculation.
     *
     *     Every list is empty for a catalog without regions, such as a
     *     household-only country's, which offers no economy calculation.
     */
    MetadataEconomyOptions: {
      /** Region */
      region: components['schemas']['MetadataRegionOption'][];
      /** Time Period */
      time_period: components['schemas']['MetadataTimePeriodOption'][];
      /** Datasets */
      datasets: components['schemas']['MetadataDatasetOption'][];
    };
    /**
     * MetadataEconomyOptionsResponse
     * @description Success response holding the options for configuring an economy comparison.
     */
    MetadataEconomyOptionsResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataEconomyOptionsResult'];
    };
    /**
     * MetadataEconomyOptionsResult
     * @description The choices for configuring an economy calculation.
     *
     *     It lists the selectable regions, years and datasets, and the id of the
     *     current-law policy to use as a baseline.
     */
    MetadataEconomyOptionsResult: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Current Law Id */
      current_law_id: number;
      /** Region */
      region: components['schemas']['MetadataRegionOption'][];
      /** Time Period */
      time_period: components['schemas']['MetadataTimePeriodOption'][];
      /** Datasets */
      datasets: components['schemas']['MetadataDatasetOption'][];
    };
    /**
     * MetadataEntity
     * @description A kind of member a household holds, such as a person or a tax unit.
     *
     *     plural is the key the household's members of this kind are listed under,
     *     and is_person marks the entity every household input about a person uses.
     */
    MetadataEntity: {
      /** Key */
      key: string;
      /** Plural */
      plural: string;
      /** Is Person */
      is_person: boolean;
    };
    /**
     * MetadataEnumValue
     * @description One value of an enum variable: its stored name and its display label.
     *
     *     The label keeps the type the country package declares it with.
     */
    MetadataEnumValue: {
      /** Value */
      value: string;
      /** Label */
      label: string | number | boolean | null;
    };
    /**
     * MetadataModel
     * @description A country's tax-benefit model in the selected PolicyEngine.py catalog.
     */
    MetadataModel: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string;
      /** Description */
      description: string | null;
    };
    /**
     * MetadataModelCatalogResponse
     * @description Success response holding the small parts of one catalog version.
     */
    MetadataModelCatalogResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataModelCatalogResult'];
    };
    /**
     * MetadataModelCatalogResult
     * @description The small parts of one catalog version, read when a client starts.
     *
     *     policyengine_version names the selected catalog version, so a client can
     *     request its other parts for that exact version. catalog_format is null,
     *     and entities and basic_inputs are empty, for a version published before
     *     catalog format 2. ``spm`` says whether the version offers SPM settings.
     *     Variables, parameters and their values are served by their own routes.
     */
    MetadataModelCatalogResult: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Catalog Format */
      catalog_format: number | null;
      model: components['schemas']['MetadataModel'];
      model_version: components['schemas']['MetadataModelVersionDetail'];
      /** Entities */
      entities: components['schemas']['MetadataEntity'][];
      /** Basic Inputs */
      basic_inputs: string[];
      /** Regions */
      regions: components['schemas']['MetadataRegion'][];
      /** Datasets */
      datasets: components['schemas']['MetadataDataset'][];
      economy_options: components['schemas']['MetadataEconomyOptions'];
      spm: components['schemas']['MetadataSPMAvailability'];
    };
    /**
     * MetadataModelDetailResponse
     * @description Success response holding one tax-benefit model.
     */
    MetadataModelDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataModel_'];
    };
    /**
     * MetadataModelPageResponse
     * @description Success response holding a page of the selected catalog's tax-benefit models.
     *
     *     A catalog has one model per country, so only the first page has an item.
     */
    MetadataModelPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataModel_'];
    };
    /**
     * MetadataModelSelectionResponse
     * @description Success response holding a country's model and its selected model version.
     */
    MetadataModelSelectionResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataModelSelectionResult'];
    };
    /**
     * MetadataModelSelectionResult
     * @description A country's model together with the model version selected for the request.
     */
    MetadataModelSelectionResult: {
      /** Policyengine Version */
      policyengine_version: string;
      model: components['schemas']['MetadataModel'];
      model_version: components['schemas']['MetadataModelVersionDetail'];
    };
    /**
     * MetadataModelVersionDetail
     * @description A model version, with its current-law policy id and the years offered.
     */
    MetadataModelVersionDetail: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Model Id
       * Format: uuid
       */
      model_id: string;
      /** Version */
      version: string;
      /** Description */
      description: string | null;
      /** Current Law Id */
      current_law_id: number;
      /** Metadata Time Periods */
      metadata_time_periods: number[];
    };
    /**
     * MetadataModelVersionDetailResponse
     * @description Success response holding one model version.
     */
    MetadataModelVersionDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataModelVersionDetail_'];
    };
    /**
     * MetadataModelVersionPageResponse
     * @description Success response holding a page of the selected catalog's model versions.
     *
     *     A catalog has one model version, so only the first page has an item.
     */
    MetadataModelVersionPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataModelVersionDetail_'];
    };
    /** MetadataPageResult[MetadataCanonicalParameterValue] */
    MetadataPageResult_MetadataCanonicalParameterValue_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataCanonicalParameterValue'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataDataset] */
    MetadataPageResult_MetadataDataset_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataDataset'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataModelVersionDetail] */
    MetadataPageResult_MetadataModelVersionDetail_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataModelVersionDetail'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataModel] */
    MetadataPageResult_MetadataModel_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataModel'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataParameterChild] */
    MetadataPageResult_MetadataParameterChild_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataParameterChild'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataParameterSummary] */
    MetadataPageResult_MetadataParameterSummary_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataParameterSummary'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataRegion] */
    MetadataPageResult_MetadataRegion_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataRegion'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /** MetadataPageResult[MetadataVariable] */
    MetadataPageResult_MetadataVariable_: {
      /** Policyengine Version */
      policyengine_version: string;
      /** Items */
      items: components['schemas']['MetadataVariable'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * MetadataParameterChild
     * @description A direct child in the parameter tree.
     *
     *     A node has a child_count and a logical_parameter_count: how many logical
     *     parameters of its tree are at or below it, by the model explorer's rule (a
     *     schedule's brackets and a breakdown's cases are one; see
     *     ``policyengine_api.data.v2.catalog.parameter_tree``), whichever group the
     *     explorer shows them in. The latter is the same in both views, and null for
     *     a node of a version whose stored tree was written without counts. A
     *     parameter leaf carries the parameter's summary, which holds its
     *     description, and null counts. description is a node's, null when the
     *     country package states none; it is null for every parameter leaf.
     */
    MetadataParameterChild: {
      /** Path */
      path: string;
      /** Label */
      label: string;
      /** Description */
      description: string | null;
      /**
       * Type
       * @enum {string}
       */
      type: 'node' | 'parameter';
      /** Child Count */
      child_count?: number | null;
      /** Logical Parameter Count */
      logical_parameter_count?: number | null;
      parameter?: components['schemas']['MetadataParameterSummary'] | null;
    };
    /**
     * MetadataParameterChildPageResponse
     * @description Success response holding one page of a parameter path's direct children.
     */
    MetadataParameterChildPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataParameterChild_'];
    };
    /**
     * MetadataParameterDetailResponse
     * @description Success response holding one parameter.
     */
    MetadataParameterDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataParameterSummary_'];
    };
    /**
     * MetadataParameterPageResponse
     * @description Success response holding one page of parameters.
     */
    MetadataParameterPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataParameterSummary_'];
    };
    /**
     * MetadataParameterSearchFileContent
     * @description One catalog version's parameter search file, ordered by path.
     *
     *     It holds what v3's parameter search reads, without the catalog's values.
     *     A reader applies v1's label fallback where a label is null.
     */
    MetadataParameterSearchFileContent: {
      /** Format */
      format: number;
      /** Country Id */
      country_id: string;
      /** Policyengine Version */
      policyengine_version: string;
      /** Parameters */
      parameters: components['schemas']['MetadataParameterSearchFileParameter'][];
      /** Other Parameters */
      other_parameters: components['schemas']['MetadataParameterSearchFileLabel'][];
      /** Nodes */
      nodes: components['schemas']['MetadataParameterSearchFileNode'][];
    };
    /**
     * MetadataParameterSearchFileEditabilityChange
     * @description From ``start_date`` (an ISO date), whether a draft can edit the value.
     */
    MetadataParameterSearchFileEditabilityChange: {
      /**
       * Start Date
       * Format: date
       */
      start_date: string;
      /** Editable */
      editable: boolean;
    };
    /**
     * MetadataParameterSearchFileLabel
     * @description Another parameter under ``gov``: its path and stored label, or null.
     */
    MetadataParameterSearchFileLabel: {
      /** Path */
      path: string;
      /** Label */
      label: string | null;
    };
    /**
     * MetadataParameterSearchFileNode
     * @description ``gov`` or a node under it that has a stored label.
     */
    MetadataParameterSearchFileNode: {
      /** Path */
      path: string;
      /** Label */
      label: string;
    };
    /**
     * MetadataParameterSearchFileParameter
     * @description A parameter a reform can change, with what v3's search indexes.
     *
     *     ``label`` is the stored label, or null when none is stored. ``editable``
     *     says whether a draft can edit the earliest current-law value (a number, a
     *     yes/no value or an infinite threshold); ``editable_changes``, present only
     *     when that changes over time and never null, lists the dates from which it
     *     changes.
     */
    MetadataParameterSearchFileParameter: {
      /** Path */
      path: string;
      /** Label */
      label: string | null;
      /** Unit */
      unit: string | null;
      /** Description */
      description: string | null;
      /** Editable */
      editable: boolean;
      /** Editable Changes */
      editable_changes?: components['schemas']['MetadataParameterSearchFileEditabilityChange'][];
    };
    /**
     * MetadataParameterSummary
     * @description A policy or dynamic parameter, described without its values.
     *
     *     A policy parameter's current-law values are listed by GET
     *     /v2/parameter-values, and a dynamic parameter's by GET
     *     /v2/dynamic-parameter-values. economy and household say whether a reform
     *     of an economy or of a household may change it; they are null in versions
     *     published before catalog format 2. A dynamic may set a dynamic parameter
     *     when either is true. period is the period a policy parameter's value
     *     covers, in the country package's words (for example ``month`` or
     *     ``year``). It is null when the package states none, in versions published
     *     from a PolicyEngine.py release without it, and for every dynamic
     *     parameter.
     */
    MetadataParameterSummary: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Data Type */
      data_type: string | null;
      /** Unit */
      unit: string | null;
      /** Period */
      period: string | null;
      /** Economy */
      economy: boolean | null;
      /** Household */
      household: boolean | null;
    };
    /**
     * MetadataParameterValueDetailResponse
     * @description Success response holding one parameter value.
     */
    MetadataParameterValueDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataCanonicalParameterValue_'];
    };
    /**
     * MetadataParameterValuePageResponse
     * @description Success response holding one page of parameter values.
     */
    MetadataParameterValuePageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataCanonicalParameterValue_'];
    };
    /**
     * MetadataRegion
     * @description A region the model can simulate, such as a country, state or constituency.
     *
     *     When requires_filter is true, filter_strategy says how the region selects
     *     households of its default dataset. With "row_filter", it keeps the
     *     households whose filter_field column equals filter_value (or is in it,
     *     when filter_value is a JSON list).
     */
    MetadataRegion: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Code */
      code: string;
      /** Label */
      label: string;
      region_type: components['schemas']['MetadataRegionType'];
      /** Requires Filter */
      requires_filter: boolean;
      /** Filter Field */
      filter_field: string | null;
      /** Filter Value */
      filter_value: string | null;
      /** Filter Strategy */
      filter_strategy: string | null;
      /** Parent Code */
      parent_code: string | null;
      /** State Code */
      state_code: string | null;
      /** State Name */
      state_name: string | null;
      /**
       * Default Dataset Id
       * Format: uuid
       */
      default_dataset_id: string;
    };
    /**
     * MetadataRegionDetailResponse
     * @description Success response holding one region.
     */
    MetadataRegionDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataRegion_'];
    };
    /**
     * MetadataRegionOption
     * @description A region that can be chosen for an economy calculation; name is its code.
     */
    MetadataRegionOption: {
      /** Name */
      name: string;
      /** Label */
      label: string;
      type: components['schemas']['MetadataRegionType'];
    };
    /**
     * MetadataRegionPageResponse
     * @description Success response holding one page of regions.
     */
    MetadataRegionPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataRegion_'];
    };
    /**
     * MetadataRegionType
     * @description The geographic level of a region.
     * @enum {string}
     */
    MetadataRegionType:
      | 'national'
      | 'country'
      | 'state'
      | 'congressional_district'
      | 'constituency'
      | 'local_authority'
      | 'city'
      | 'place';
    /**
     * MetadataSPMAvailability
     * @description Whether a catalog version offers SPM settings for a household.
     *
     *     When ``available``, ``settings_schema`` is the JSON schema of a
     *     household's ``spm`` selection and ``defaults`` the certified selection
     *     that applies to every field a household leaves out. A version without
     *     them (any country but the US, or a bundle without certified SPM
     *     support) is not available, and both are null. ``available`` is null
     *     while catalog publication has not recorded the version's availability,
     *     because the simulation service didn't serve its PolicyEngine.py version
     *     or its versions couldn't be read: whether it offers SPM settings is not
     *     known yet.
     */
    MetadataSPMAvailability: {
      /** Available */
      available: boolean | null;
      /** Settings Schema */
      settings_schema?: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
      /** Defaults */
      defaults?: {
        [key: string]: components['schemas']['JsonValue'];
      } | null;
    };
    /**
     * MetadataTimePeriodOption
     * @description A year that can be chosen for an economy calculation.
     */
    MetadataTimePeriodOption: {
      /** Name */
      name: number;
      /** Label */
      label: string;
    };
    /**
     * MetadataVariable
     * @description A variable the tax-benefit model computes or accepts as input.
     *
     *     adds and subtracts, when present, list the variables summed into or
     *     subtracted from this one. When the model takes that list from a
     *     parameter, adds_parameter_path or subtracts_parameter_path names the
     *     parameter, whose dated values give the list for each year (adds and
     *     subtracts hold its value on 2025-01-01). unit is the country package's
     *     unit (for example ``currency-USD``) and definition_period the period a
     *     value covers (``year``, ``month`` or ``eternity``). The catalog format 2
     *     fields (is_input_variable, hidden_input, module_name, the two parameter
     *     paths, enum_values, unit and definition_period) are null in versions
     *     published before that format.
     */
    MetadataVariable: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string;
      /** Label */
      label: string | null;
      /** Entity */
      entity: string;
      /** Description */
      description: string | null;
      /** Data Type */
      data_type: string | null;
      /** Possible Values */
      possible_values: string[] | null;
      default_value: components['schemas']['JsonValue'];
      /** Adds */
      adds: string[] | null;
      /** Subtracts */
      subtracts: string[] | null;
      /** Is Input Variable */
      is_input_variable: boolean | null;
      /** Hidden Input */
      hidden_input: boolean | null;
      /** Module Name */
      module_name: string | null;
      /** Adds Parameter Path */
      adds_parameter_path: string | null;
      /** Subtracts Parameter Path */
      subtracts_parameter_path: string | null;
      /** Enum Values */
      enum_values: components['schemas']['MetadataEnumValue'][] | null;
      /** Unit */
      unit: string | null;
      /** Definition Period */
      definition_period: string | null;
    };
    /**
     * MetadataVariableDetailResponse
     * @description Success response holding one variable.
     */
    MetadataVariableDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataDetailResult_MetadataVariable_'];
    };
    /**
     * MetadataVariablePageResponse
     * @description Success response holding one page of variables.
     */
    MetadataVariablePageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['MetadataPageResult_MetadataVariable_'];
    };
    /**
     * OutputBlock
     * @description One of the report's output cards, named by app v3's key, and its layout.
     *
     *     ``width`` is ``full``, the width of the page's text, or ``half``, with
     *     the Markdown ``side_text`` beside the card: a half-width card always has
     *     some, so no page shows half a row empty, and a full-width one never does.
     *     ``caption`` is a line of Markdown below the card, or None.
     *
     *     ``household`` is the household the card shows, or None for a card of the
     *     published report itself. ``chart`` is the chart it draws of the
     *     household's run, or, on a published household report's page, of the
     *     page's own run; None for a card that draws none.
     */
    OutputBlock: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: 'output';
      /** Output */
      output: string;
      /**
       * Width
       * @default full
       * @enum {string}
       */
      width: 'full' | 'half';
      /** Caption */
      caption?: string | null;
      /** Side Text */
      side_text?: string | null;
      household?: components['schemas']['CardHousehold'] | null;
      chart?: components['schemas']['CardChart'] | null;
    };
    /**
     * OutputBlockItem
     * @description One of the report's output cards, by app v3's key, and its layout.
     *
     *     ``width`` is the width of the page's text, or half of it with the
     *     Markdown ``side_text`` beside the card; ``side_text`` is null for a
     *     full-width card. ``caption`` is a line of Markdown below the card, or
     *     null. ``household`` is the household the card shows, or null for a card
     *     of the published report itself. ``chart`` is the chart it draws, of the
     *     household's run or, on a published household report, of the page's own
     *     run; it is null for a card that draws none.
     */
    OutputBlockItem: {
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      type: 'output';
      /** Output */
      output: string;
      /**
       * Width
       * @enum {string}
       */
      width: 'full' | 'half';
      /** Caption */
      caption: string | null;
      /** Side Text */
      side_text: string | null;
      household: components['schemas']['CardHouseholdItem'] | null;
      chart: components['schemas']['CardChartItem'] | null;
    };
    /**
     * PackageVersionsItem
     * @description A country package version and the PolicyEngine.py version beside it.
     */
    PackageVersionsItem: {
      /** Country Package Version */
      country_package_version: string;
      /** Policyengine Version */
      policyengine_version: string;
    };
    /**
     * PolicyChoice
     * @description A simulation's stored policy and dynamic; neither means current law.
     */
    PolicyChoice: {
      /** Policy Id */
      policy_id?: string | null;
      /** Dynamic Id */
      dynamic_id?: string | null;
    };
    /**
     * PolicyCreateRequest
     * @description Native body containing immutable policy content only.
     */
    PolicyCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Tax Benefit Model Id
       * Format: uuid
       */
      tax_benefit_model_id: string;
      /** Parameter Values */
      parameter_values: components['schemas']['PolicyParameterValueInput'][];
    };
    /**
     * PolicyDetailResponse
     * @description Success response holding one policy.
     */
    PolicyDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PolicyDetailResult'];
    };
    /**
     * PolicyDetailResult
     * @description Result holding one policy in ``item``.
     */
    PolicyDetailResult: {
      item: components['schemas']['PolicyItem'];
    };
    /**
     * PolicyItem
     * @description A stored policy: parameter values for one tax-benefit model.
     *
     *     Policies are immutable and deduplicated: creating one with identical
     *     content returns the existing policy and its ``id``.
     */
    PolicyItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /**
       * Tax Benefit Model Id
       * Format: uuid
       */
      tax_benefit_model_id: string;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
      /** Parameter Values */
      parameter_values: components['schemas']['PolicyParameterValueItem'][];
      /**
       * Missing Parameters
       * @description The parameter paths this policy sets that the current tax-benefit model (the catalog of the running PolicyEngine.py version) no longer has, sorted; empty when it has them all. Null when that catalog is not published, so nothing could be checked. A policy with missing parameters cannot be run on the current model.
       */
      missing_parameters: string[] | null;
    };
    /**
     * PolicyPageResponse
     * @description Success response holding one page of policies.
     */
    PolicyPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PolicyPageResult'];
    };
    /**
     * PolicyPageResult
     * @description One page of policies, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    PolicyPageResult: {
      /** Items */
      items: components['schemas']['PolicyItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * PolicyParameterValueInput
     * @description One normalized effective value for a catalog parameter UUID.
     */
    PolicyParameterValueInput: {
      /**
       * Parameter Id
       * Format: uuid
       */
      parameter_id: string;
      value: components['schemas']['JsonValue'];
      /**
       * Start Date
       * Format: date-time
       */
      start_date: string;
      /** End Date */
      end_date?: string | null;
    };
    /**
     * PolicyParameterValueItem
     * @description One value a policy sets for a parameter from ``start_date``.
     *
     *     ``parameter_name`` is the parameter's path in the model, and a null
     *     ``end_date`` means the value has no end.
     */
    PolicyParameterValueItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Parameter Id
       * Format: uuid
       */
      parameter_id: string;
      /** Parameter Name */
      parameter_name: string;
      value: components['schemas']['JsonValue'];
      /**
       * Start Date
       * Format: date-time
       */
      start_date: string;
      /** End Date */
      end_date: string | null;
    };
    /**
     * PolicyProvenance
     * @description Where a v3 reform came from.
     */
    PolicyProvenance: {
      /**
       * Source
       * @enum {string}
       */
      source: 'manual' | 'chat' | 'bill' | 'tool';
      /** Ref */
      ref?: string | null;
      /** Confidence */
      confidence?: ('exact' | 'approximated' | 'partial') | null;
    };
    /**
     * PolicyProvenanceItem
     * @description Stored v3 reform provenance as responses publish it.
     *
     *     It mirrors the contract without the input bounds and ignores unknown keys,
     *     so any stored row serializes.
     */
    PolicyProvenanceItem: {
      /** Source */
      source: string;
      /** Ref */
      ref?: string | null;
      /** Confidence */
      confidence?: string | null;
    };
    /**
     * PovertyByAge
     * @description Poverty and deep poverty rates by age group.
     *
     *     In the US these are the SPM poverty and deep SPM poverty rates; in the UK,
     *     relative and absolute poverty before housing costs.
     */
    PovertyByAge: {
      poverty: components['schemas']['AgePoverty'];
      deep_poverty: components['schemas']['AgePoverty'];
    };
    /**
     * PovertyByGender
     * @description Poverty and deep poverty rates by gender.
     */
    PovertyByGender: {
      poverty: components['schemas']['GenderPoverty'];
      deep_poverty: components['schemas']['GenderPoverty'];
    };
    /**
     * PovertyByRace
     * @description US poverty rates by race; there is no deep poverty breakdown.
     */
    PovertyByRace: {
      poverty: components['schemas']['RacePoverty'];
    };
    /**
     * ProgramBudget
     * @description One program's baseline and reform totals, and reform minus baseline.
     *
     *     ``is_tax`` says whether the program is a tax or a benefit, and is null for
     *     results stored before the flag was recorded.
     */
    ProgramBudget: {
      /** Baseline */
      baseline: number;
      /** Reform */
      reform: number;
      /** Difference */
      difference: number;
      /** Is Tax */
      is_tax: boolean | null;
    };
    /**
     * PublicationCreateRequest
     * @description A publication's fields and the run it shows; the owner is the credential's.
     */
    PublicationCreateRequest: {
      /** Slug */
      slug: string;
      /** Summary */
      summary: string;
      /** Author Ids */
      author_ids: string[];
      /** Tags */
      tags?: string[];
      /** Content */
      content?: (components['schemas']['MarkdownBlock'] | components['schemas']['OutputBlock'])[];
      /**
       * Show Past Versions
       * @default false
       */
      show_past_versions: boolean;
      /** Image Credit */
      image_credit?: string | null;
      /**
       * Hide Header Image
       * @default false
       */
      hide_header_image: boolean;
      /**
       * Run Id
       * Format: uuid
       * @description Exact resource UUID
       */
      run_id: string;
    };
    /**
     * PublicationDetailResponse
     * @description Success response holding the owner's published report.
     */
    PublicationDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PublicationDetailResult'];
    };
    /**
     * PublicationDetailResult
     * @description Result holding the owner's published report in ``item``.
     */
    PublicationDetailResult: {
      item: components['schemas']['PublicationItem'];
    };
    /**
     * PublicationImageDetailResponse
     * @description Success response holding the stored card image.
     */
    PublicationImageDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PublicationImageDetailResult'];
    };
    /**
     * PublicationImageDetailResult
     * @description Result holding the stored card image in ``item``.
     */
    PublicationImageDetailResult: {
      item: components['schemas']['PublicationImageItem'];
    };
    /**
     * PublicationImageItem
     * @description A card image as its author stored it: its type, SHA-256, size and time.
     *
     *     ``updated_at`` is when it was stored, which is also when its page last
     *     changed.
     */
    PublicationImageItem: {
      /**
       * Media Type
       * @enum {string}
       */
      media_type: 'image/png' | 'image/jpeg' | 'image/webp';
      /** Sha256 */
      sha256: string;
      /** Size Bytes */
      size_bytes: number;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * PublicationItem
     * @description A published report as its owner reads it, with every version, newest first.
     *
     *     ``user_report_id`` is the saved report's ID, and ``slug`` the page's current
     *     slug, the last part of its address. The newest version is the one the page
     *     shows. ``published_at`` is when it was first published, and ``updated_at``
     *     when any of it last changed, its card image included. ``image`` names the
     *     card image, or is null when the page has none. ``image_credit`` credits the
     *     card image, one line of plain text the page shows only while it has the
     *     image, or is null; with ``hide_header_image``, the image shows only on the
     *     research page's card, not at the top of the page.
     */
    PublicationItem: {
      /**
       * User Report Id
       * Format: uuid
       */
      user_report_id: string;
      /** Slug */
      slug: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Summary */
      summary: string;
      /** Author Ids */
      author_ids: string[];
      /** Tags */
      tags: string[];
      /** Content */
      content: (
        | components['schemas']['MarkdownBlockItem']
        | components['schemas']['OutputBlockItem']
      )[];
      /** Show Past Versions */
      show_past_versions: boolean;
      /** Versions */
      versions: components['schemas']['PublicationVersionItem'][];
      /**
       * Published At
       * Format: date-time
       */
      published_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
      image: components['schemas']['PublishedImageItem'] | null;
      /** Image Credit */
      image_credit: string | null;
      /** Hide Header Image */
      hide_header_image: boolean;
    };
    /**
     * PublicationPatchRequest
     * @description The published report's fields to change; the others stay.
     */
    PublicationPatchRequest: {
      /** Slug */
      slug?: string;
      /** Summary */
      summary?: string;
      /** Author Ids */
      author_ids?: string[];
      /** Tags */
      tags?: string[];
      /** Content */
      content?: (components['schemas']['MarkdownBlock'] | components['schemas']['OutputBlock'])[];
      /** Show Past Versions */
      show_past_versions?: boolean;
      /** Image Credit */
      image_credit?: string | null;
      /** Hide Header Image */
      hide_header_image?: boolean;
    };
    /**
     * PublicationVersionItem
     * @description One run the published report has shown.
     *
     *     ``run_id`` is a report run's ID, or a budget window's budget-window run's,
     *     and names the version: a page shows each run at most once.
     *     ``country_package_version`` and ``policyengine_version`` are the versions it
     *     ran on (a budget-window run's are its first year's, and none without a
     *     year), and ``published_at`` is when the page moved to it.
     */
    PublicationVersionItem: {
      /**
       * Run Id
       * Format: uuid
       */
      run_id: string;
      /** Country Package Version */
      country_package_version: string | null;
      /** Policyengine Version */
      policyengine_version: string | null;
      /**
       * Published At
       * Format: date-time
       */
      published_at: string;
    };
    /**
     * PublicationVersionRequest
     * @description The run the published report moves to, as its new version, and its content.
     */
    PublicationVersionRequest: {
      /**
       * Run Id
       * Format: uuid
       * @description Exact resource UUID
       */
      run_id: string;
      /** Content */
      content?: (components['schemas']['MarkdownBlock'] | components['schemas']['OutputBlock'])[];
    };
    /**
     * PublishedImageItem
     * @description A published report's card image: its media type and SHA-256.
     *
     *     ``sha256`` is the SHA-256 of the image's bytes in lower-case hexadecimal,
     *     the ETag of ``GET /v2/published-reports/{id}/image``.
     */
    PublishedImageItem: {
      /**
       * Media Type
       * @enum {string}
       */
      media_type: 'image/png' | 'image/jpeg' | 'image/webp';
      /** Sha256 */
      sha256: string;
    };
    /**
     * PublishedReportCardItem
     * @description A published report as the research page's listing shows it, as a card.
     *
     *     ``id`` is the saved report's ID, ``slug`` the page's current slug, the last
     *     part of its address, and ``title`` the saved report's name.
     *     ``report_data_last_modified`` is when the page last moved to a newer run; an
     *     edit of its text or card image doesn't change it. ``image`` names the card
     *     image (``GET /v2/published-reports/{id}/image``), or is null when the page
     *     has none.
     */
    PublishedReportCardItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Slug */
      slug: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Title */
      title: string | null;
      /** Summary */
      summary: string;
      /** Author Ids */
      author_ids: string[];
      /** Tags */
      tags: string[];
      /**
       * Report Data Last Modified
       * Format: date-time
       */
      report_data_last_modified: string;
      image: components['schemas']['PublishedImageItem'] | null;
    };
    /**
     * PublishedReportDetailResponse
     * @description Success response holding a published report.
     */
    PublishedReportDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PublishedReportDetailResult'];
    };
    /**
     * PublishedReportDetailResult
     * @description Result holding a published report in ``item``.
     */
    PublishedReportDetailResult: {
      item: components['schemas']['PublishedReportItem'];
    };
    /**
     * PublishedReportItem
     * @description A published report as anyone reads it, without its owner.
     *
     *     ``id`` is the saved report's ID, ``slug`` the page's current slug, the last
     *     part of its address, and ``title`` the saved report's name. ``version`` is
     *     the version read, and ``report`` the report with that version's run, as
     *     ``GET /v2/reports/{id}?run_id=`` answers it, labelled with the title.
     *     ``versions`` lists the versions a reader may open, newest first: every
     *     version while ``show_past_versions``, else only the newest. ``image`` names
     *     the page's card image, or is null when it has none. ``image_credit`` credits
     *     the card image, one line of plain text to show only while the page has the
     *     image, or is null; with ``hide_header_image``, show the image only on the
     *     research page's card, not at the top of the page.
     */
    PublishedReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Slug */
      slug: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Title */
      title: string | null;
      /** Summary */
      summary: string;
      /** Author Ids */
      author_ids: string[];
      /** Tags */
      tags: string[];
      /** Content */
      content: (
        | components['schemas']['MarkdownBlockItem']
        | components['schemas']['OutputBlockItem']
      )[];
      /** Show Past Versions */
      show_past_versions: boolean;
      saved_report: components['schemas']['PublishedSavedReportItem'];
      version: components['schemas']['PublicationVersionItem'];
      /** Versions */
      versions: components['schemas']['PublicationVersionItem'][];
      /**
       * Published At
       * Format: date-time
       */
      published_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
      /** Report */
      report:
        | components['schemas']['ReportItem']
        | components['schemas']['HouseholdReportItem']
        | components['schemas']['BudgetWindowReportItem'];
      image: components['schemas']['PublishedImageItem'] | null;
      /** Image Credit */
      image_credit: string | null;
      /** Hide Header Image */
      hide_header_image: boolean;
    };
    /**
     * PublishedReportPageResponse
     * @description Success response holding a page of published reports as cards.
     */
    PublishedReportPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['PublishedReportPageResult'];
    };
    /**
     * PublishedReportPageResult
     * @description One page of a country's published reports, newest report data first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    PublishedReportPageResult: {
      /** Items */
      items: components['schemas']['PublishedReportCardItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * PublishedSavedReportItem
     * @description The saved report's presentation: as a shared report shows it, without IDs.
     *
     *     ``archived`` is the shared read's: true when the owner took the saved
     *     report out of their lists in app v3.
     */
    PublishedSavedReportItem: {
      /** Source Note */
      source_note: string | null;
      validation: components['schemas']['ReportValidationItem'] | null;
      /** Budget Window Years */
      budget_window_years: number | null;
      baseline_reform: components['schemas']['SharedBaselineReformItem'] | null;
      /** Archived */
      archived: boolean;
    };
    /**
     * RacePoverty
     * @description US poverty rates by race and ethnicity.
     */
    RacePoverty: {
      white: components['schemas']['BaselineReformValue'];
      black: components['schemas']['BaselineReformValue'];
      hispanic: components['schemas']['BaselineReformValue'];
      other: components['schemas']['BaselineReformValue'];
    };
    /**
     * ReportCalibration
     * @description Calibration results for one geography, with at most 500 variable matches.
     */
    ReportCalibration: {
      /** Release Id */
      release_id?: string | null;
      /** Geography */
      geography: string;
      /** Reached Count */
      reached_count: number;
      /** Matches */
      matches: components['schemas']['ReportCalibrationMatch'][];
    };
    /**
     * ReportCalibrationItem
     * @description Calibration results saved with a report, for one geography and data release.
     */
    ReportCalibrationItem: {
      /** Release Id */
      release_id?: string | null;
      /** Geography */
      geography: string;
      /** Reached Count */
      reached_count: number;
      /** Matches */
      matches: components['schemas']['ReportCalibrationMatchItem'][];
    };
    /**
     * ReportCalibrationMatch
     * @description Calibration of one variable: how closely its targets are met.
     *
     *     ``ring`` is ``primary``, ``mechanism`` or ``downstream``.
     *     ``mean_abs_relative_error`` is averaged over the variable's ``target_count``
     *     targets, and ``worst`` is the target with the largest error.
     */
    ReportCalibrationMatch: {
      /** Variable */
      variable: string;
      /** Depth */
      depth: number;
      /**
       * Ring
       * @enum {string}
       */
      ring: 'primary' | 'mechanism' | 'downstream';
      /** Target Count */
      target_count: number;
      /** Mean Abs Relative Error */
      mean_abs_relative_error: number;
      worst: components['schemas']['ReportCalibrationWorst'];
    };
    /**
     * ReportCalibrationMatchItem
     * @description One variable's calibration match: its targets, mean error and worst target.
     */
    ReportCalibrationMatchItem: {
      /** Variable */
      variable: string;
      /** Depth */
      depth: number;
      /** Ring */
      ring: string;
      /** Target Count */
      target_count: number;
      /** Mean Abs Relative Error */
      mean_abs_relative_error: number;
      worst: components['schemas']['ReportCalibrationWorstItem'];
    };
    /**
     * ReportCalibrationWorst
     * @description The calibration target a match fits worst, with its source and geography.
     */
    ReportCalibrationWorst: {
      /** Name */
      name: string;
      /** Source */
      source: string;
      /** Geography */
      geography: string;
      /** Relative Error */
      relative_error?: number | null;
    };
    /**
     * ReportCalibrationWorstItem
     * @description The calibration target that one match fits worst, with its relative error.
     */
    ReportCalibrationWorstItem: {
      /** Name */
      name: string;
      /** Source */
      source: string;
      /** Geography */
      geography: string;
      /** Relative Error */
      relative_error?: number | null;
    };
    /**
     * ReportCliffsItem
     * @description How far the cliff calculations of the run read's two simulation runs have got.
     *
     *     A simulation run's cliffs are calculated apart from it, once, when a
     *     create or re-run asks with ``include_cliffs``, and every report naming
     *     the run shares them. ``status`` is ``succeeded`` once both sides are;
     *     otherwise ``failed`` when either side is, else ``not_calculated`` when
     *     either side is, else ``running`` when either side is, else ``pending``.
     *     Running the report again with ``include_cliffs`` on the current versions
     *     starts a new calculation for each side that is ``not_calculated`` or
     *     ``failed``, and joins one under way; a run on older versions is not run
     *     again, so its re-run answers another run, with that run's ``cliffs``. A
     *     report naming one simulation run on both sides gives its calculation for
     *     each. A simulation service that doesn't calculate cliffs per simulation
     *     run starts none, so a side with no calculation stays ``not_calculated``,
     *     and it refuses ``include_cliffs: true`` with 422.
     */
    ReportCliffsItem: {
      /**
       * Status
       * @enum {string}
       */
      status: 'not_calculated' | 'pending' | 'running' | 'succeeded' | 'failed';
      baseline: components['schemas']['CliffCalculationItem'];
      reform: components['schemas']['CliffCalculationItem'];
    };
    /**
     * ReportDetailResponse
     * @description Success response holding one report.
     */
    ReportDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['ReportDetailResult'];
    };
    /**
     * ReportDetailResult
     * @description Result holding one report in ``item``; its ``kind`` says which model it is.
     */
    ReportDetailResult: {
      /** Item */
      item:
        | components['schemas']['ReportItem']
        | components['schemas']['HouseholdReportItem']
        | components['schemas']['BudgetWindowReportItem'];
    };
    /**
     * ReportGrowthSettingsItem
     * @description How one indexed change in the report's reform grows, under app v3's names.
     *
     *     ``path`` is the parameter path. ``growth`` is ``current_law`` or an
     *     index's parameter path, which moves the value set from one year on in
     *     later years. ``growth_start`` is the first year it moves, ``growth_base``
     *     the year the index is measured from, and ``growth_round_to`` and
     *     ``growth_round`` how grown values round; each is present only when set.
     */
    ReportGrowthSettingsItem: {
      /** Path */
      path: string;
      /** Growth */
      growth: string;
      /** Growth Start */
      growth_start?: number | null;
      /** Growth Base */
      growth_base?: number | null;
      /** Growth Round To */
      growth_round_to?: number | null;
      /** Growth Round */
      growth_round?: string | null;
    };
    /**
     * ReportItem
     * @description An economy report with its run's result.
     *
     *     ``result`` is the single-year economy result, in the format the app reads
     *     today, once the run read has succeeded, and null otherwise. Its
     *     ``cliff_impact`` is the two simulation runs' cliff results once ``cliffs``
     *     is ``succeeded``, and null otherwise. ``cliffs`` says how far their cliff
     *     calculations have got, whatever the run's status, and is null for a
     *     report with no run.
     *
     *     A read with ``year`` answers one year of a budget window as this item:
     *     ``id`` and the definition are the window's, with that ``year``, and
     *     ``run`` is that year's report run of the budget-window run read (the one
     *     ``run_id`` names, else the one a read without ``year`` reads), so
     *     ``run.id`` is never a budget-window run's ID. ``cliffs`` are that year's
     *     simulation runs': a budget window never starts cliff calculations, so
     *     each side is ``not_calculated`` unless a single-year report sharing those
     *     simulation runs started them. ``status`` is ``not_run`` only when the
     *     window has no run.
     */
    ReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      current_versions: components['schemas']['PackageVersionsItem'];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'economy';
      /** Region Code */
      region_code: string | null;
      /** Dataset Name */
      dataset_name: string | null;
      /** Data Source */
      data_source: 'local_area_dataset' | null;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['ReportRunItem'] | null;
      result: components['schemas']['EconomyResult'] | null;
      cliffs: components['schemas']['ReportCliffsItem'] | null;
    };
    /**
     * ReportListResponse
     * @description Success response holding the listed reports.
     */
    ReportListResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['ReportListResult'];
    };
    /**
     * ReportListResult
     * @description The listed reports in ``items``, without results.
     *
     *     Reports chosen by ``report_id`` are in the order named; reports found by
     *     ``dataset_independent_key`` are newest created first.
     */
    ReportListResult: {
      /** Items */
      items: (
        | components['schemas']['ReportSummaryItem']
        | components['schemas']['HouseholdReportSummaryItem']
        | components['schemas']['BudgetWindowReportSummaryItem']
      )[];
    };
    /**
     * ReportProvision
     * @description One change in the report's reform, as app v3 sends it.
     *
     *     ``path`` is the parameter path. ``growth`` says how a value set from one
     *     year on moves in later years (``fixed``, ``current_law`` or an index's
     *     parameter path); the other ``growth_*`` fields say when it moves and how
     *     grown values round. They are absent for a hand-set schedule.
     *
     *     A saved report keeps only an indexed change's ``path`` and growth settings.
     *     App v3 builds from before D1 · 5 also send the change's readable label
     *     (``breadcrumb``), ``unit``, baseline and reform values and dated schedule
     *     (``intervals``), which are checked and discarded.
     */
    ReportProvision: {
      /** Path */
      path: string;
      /** Breadcrumb */
      breadcrumb?: string | null;
      /** Unit */
      unit?: string | null;
      baseline_value?: components['schemas']['FiniteJsonValue'];
      value?: components['schemas']['FiniteJsonValue'];
      /** Intervals */
      intervals?: components['schemas']['ReportProvisionInterval'][] | null;
      /** Growth */
      growth?: string | null;
      /** Growth Start */
      growth_start?: number | null;
      /** Growth Base */
      growth_base?: number | null;
      /** Growth Round To */
      growth_round_to?: number | null;
      /** Growth Round */
      growth_round?: ('nearest' | 'down' | 'up') | null;
    };
    /**
     * ReportProvisionInterval
     * @description One dated value in a provision's schedule, from ``start_date`` to ``end_date``.
     *
     *     Dates are ``YYYY-MM-DD`` strings and ``value`` is any finite JSON value.
     *     ``parameter`` is optional.
     */
    ReportProvisionInterval: {
      /** Parameter */
      parameter?: string | null;
      /** Start Date */
      start_date: string;
      /** End Date */
      end_date: string;
      value: components['schemas']['FiniteJsonValue'];
    };
    /**
     * ReportRerunConflictResponse
     * @description The 409 answer when the simulation service will not run the report again now.
     *
     *     The message gives the service's code and reason: ``run_in_progress``,
     *     when the report has a run pending or running, which ``run_id`` names, or
     *     ``rerun_not_supported`` for a report it does not run again, such as one
     *     whose simulation, region or dataset is gone, or a kind it does not run
     *     again yet. ``run_id`` is null when the service named no run.
     */
    ReportRerunConflictResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /** Run Id */
      run_id: string | null;
    };
    /**
     * ReportRerunRequest
     * @description Run a stored report again on the versions API v1 is deployed with.
     *
     *     Without ``force`` (``{}``), each side reuses a run of its own simulation
     *     that succeeded on those versions; with it, both simulations are
     *     calculated again. A household report's sides are always calculated
     *     again. The new run is kept beside every earlier one. ``include_cliffs``
     *     also starts a cliff calculation for each of the run's two simulation
     *     runs that has none, or whose newest one failed, and joins one under way;
     *     the report's ``cliffs`` then says how far they have got. Only an
     *     economy report has cliffs: a household report or budget window asking
     *     for them is refused with 422. A simulation service that doesn't
     *     calculate cliffs per simulation run refuses ``include_cliffs: true`` with
     *     422 and starts no run. ``variables`` lists the variables a household
     *     report's new runs calculate, as a new household report lists them: 1 to
     *     10,000 distinct names of 1 to 255 characters, each a variable of the
     *     running catalog version. Null, or omitted, calculates every variable.
     *     Any other report listing variables is refused with 422.
     */
    ReportRerunRequest: {
      /**
       * Force
       * @default false
       */
      force: boolean;
      /**
       * Include Cliffs
       * @default false
       */
      include_cliffs: boolean;
      /** Variables */
      variables?: string[] | null;
    };
    /**
     * ReportRunItem
     * @description One calculation of a report, on one country package and .py version.
     *
     *     ``status`` is ``pending``, ``running``, ``succeeded`` or ``failed``, and
     *     ``error_message`` says why a failed run failed.
     */
    ReportRunItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Country Package Version */
      country_package_version: string;
      /** Policyengine Version */
      policyengine_version: string;
      /**
       * Baseline Simulation Run Id
       * Format: uuid
       */
      baseline_simulation_run_id: string;
      /** Reform Simulation Run Id */
      reform_simulation_run_id: string | null;
      /** Error Message */
      error_message: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Started At */
      started_at: string | null;
      /** Completed At */
      completed_at: string | null;
    };
    /**
     * ReportRunListResponse
     * @description Success response holding a report's runs; ``result.kind`` says which list.
     */
    ReportRunListResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      /** Result */
      result:
        | components['schemas']['ReportRunListResult']
        | components['schemas']['BudgetWindowRunListResult'];
    };
    /**
     * ReportRunListResult
     * @description An economy or household report's runs in ``items``, newest first.
     *
     *     They are listed whatever their status, and ``kind`` is the report's.
     *
     *     Each run names the country package and PolicyEngine.py versions it ran
     *     on; ``current_versions`` are those the Public API runs now, so a run on
     *     other versions is out of date.
     */
    ReportRunListResult: {
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'economy' | 'household';
      /** Items */
      items: components['schemas']['ReportRunItem'][];
      current_versions: components['schemas']['PackageVersionsItem'];
    };
    /**
     * ReportRunNotRecordedResponse
     * @description The 503 answer when a user's request for a run could not be recorded.
     *
     *     The simulation service created or joined the run ``run_id`` of
     *     ``report_id`` (a report run, or a budget window's budget-window run), so
     *     the caller reads it with ``GET /v2/reports/{report_id}?run_id={run_id}``.
     *     Sending the request again records it, once the simulation service finds
     *     runs by key, since the request then ends on the same run.
     */
    ReportRunNotRecordedResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Run Id
       * Format: uuid
       */
      run_id: string;
    };
    /**
     * ReportScorecard
     * @description The programs on the report's validation scorecard, at most 200 names.
     */
    ReportScorecard: {
      /** Programs */
      programs: string[];
    };
    /**
     * ReportScorecardItem
     * @description The programs on the scorecard saved with a report's validation.
     */
    ReportScorecardItem: {
      /** Programs */
      programs: string[];
    };
    /**
     * ReportSimulationItem
     * @description A simulation a report compares; a null policy or dynamic is current law.
     */
    ReportSimulationItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Policy Id */
      policy_id: string | null;
      /** Dynamic Id */
      dynamic_id: string | null;
    };
    /**
     * ReportSummaryItem
     * @description An economy report comparing a baseline and a reform simulation.
     *
     *     Both simulations use the region and dataset named. ``data_source`` is
     *     ``local_area_dataset`` for a local-area report: a UK-wide or nation
     *     report on the dataset the catalog version gives local areas, whose
     *     result also has each constituency's and local authority's impact and the
     *     codes of those withheld. A request with that data_source creates one,
     *     but the request's field isn't stored: the read derives it from the
     *     report's region and dataset. It is null for every other report.
     *     ``run`` is the run the read answers: the one it names, else the
     *     requesting user's newest recorded run, else the newest succeeded run
     *     that wasn't forced, else the newest run that wasn't forced, whatever its
     *     versions. ``status`` is that run's, or ``not_run`` without one.
     */
    ReportSummaryItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /** Label */
      label: string | null;
      /** Description */
      description: string | null;
      /** Dataset Independent Key */
      dataset_independent_key: string | null;
      /** Year */
      year: number | null;
      baseline_simulation: components['schemas']['ReportSimulationItem'] | null;
      reform_simulation: components['schemas']['ReportSimulationItem'] | null;
      /** Options */
      options: {
        [key: string]: components['schemas']['JsonValue'];
      };
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      current_versions: components['schemas']['PackageVersionsItem'];
      /**
       * @description discriminator enum property added by openapi-typescript
       * @enum {string}
       */
      kind: 'economy';
      /** Region Code */
      region_code: string | null;
      /** Dataset Name */
      dataset_name: string | null;
      /** Data Source */
      data_source: 'local_area_dataset' | null;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['ReportRunItem'] | null;
    };
    /**
     * ReportValidation
     * @description The validation snapshot saved with a report.
     *
     *     ``calibration`` and ``scorecard`` are optional, and the stored snapshot keeps
     *     only the keys supplied.
     */
    ReportValidation: {
      /** Matched At */
      matched_at: string;
      /** Map Model Version */
      map_model_version: string;
      calibration?: components['schemas']['ReportCalibration'] | null;
      scorecard?: components['schemas']['ReportScorecard'] | null;
    };
    /**
     * ReportValidationItem
     * @description The validation snapshot saved with a report.
     *
     *     It records when the report was matched and with which map model version,
     *     and optionally the calibration results and scorecard.
     */
    ReportValidationItem: {
      /** Matched At */
      matched_at: string;
      /** Map Model Version */
      map_model_version: string;
      calibration?: components['schemas']['ReportCalibrationItem'] | null;
      scorecard?: components['schemas']['ReportScorecardItem'] | null;
    };
    /**
     * RerunReportUnreadableResponse
     * @description The 502 answer when the run a re-run started cannot be answered.
     *
     *     Either the report cannot be read back with the run ``run_id``, which the
     *     caller then reads with ``GET /v2/reports/{report_id}?run_id={run_id}``,
     *     or a budget window's answer named no budget-window run, when ``run_id``
     *     is null and the caller finds the run in ``GET
     *     /v2/reports/{report_id}/runs``. Either way the run exists, so the caller
     *     doesn't run the report again.
     */
    RerunReportUnreadableResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /** Run Id */
      run_id: string | null;
    };
    /**
     * SPMComparisonProvenance
     * @description Compact baseline and reform receipts for a society-wide result.
     */
    SPMComparisonProvenance: {
      /**
       * Schema Version
       * @constant
       */
      schema_version: 'canonical-spm-comparison-v2';
      baseline: components['schemas']['SPMExecutionProvenance'];
      reform: components['schemas']['SPMExecutionProvenance'];
    };
    /**
     * SPMExecutionProvenance
     * @description One shared compact receipt and the executions that produced it.
     */
    SPMExecutionProvenance: {
      receipt: components['schemas']['SPMProvenance'];
      /** Execution Count */
      execution_count: number;
    };
    /**
     * SPMProvenance
     * @description Compact public receipt for one canonical SPM execution.
     */
    SPMProvenance: {
      /**
       * Schema Version
       * @constant
       */
      schema_version: 'canonical-spm-provenance-v2';
      /** Forecast Id */
      forecast_id: string;
      /** Forecast Sha256 */
      forecast_sha256: string;
      /** Scenario */
      scenario: string;
      /**
       * Geography Kind
       * @enum {string}
       */
      geography_kind: 'county' | 'national' | 'metro';
      /** Geography Id */
      geography_id: string | null;
      /** County Vintage */
      county_vintage: string;
      /** As Of */
      as_of: string | null;
      /** Years */
      years: string[];
      runtime_versions: components['schemas']['SPMRuntimeVersions'];
    };
    /**
     * SPMRuntimeVersions
     * @description Package versions required to reproduce one certified SPM execution.
     */
    SPMRuntimeVersions: {
      /** Policyengine */
      policyengine: string;
      /** Policyengine-Core */
      'policyengine-core': string;
      /** Policyengine-Us */
      'policyengine-us': string;
      /** Spm-Calculator */
      'spm-calculator': string;
    };
    /**
     * SPMSelection
     * @description Select a forecast scenario and an explicit household SPM geography.
     */
    SPMSelection: {
      /** Forecast Content Sha256 */
      forecast_content_sha256?: string | null;
      /** Scenario */
      scenario?: string | null;
      /**
       * Geography Kind
       * @enum {string}
       */
      geography_kind?: 'county' | 'national' | 'metro';
      /** Geography Id */
      geography_id?: string | null;
      /** County Vintage */
      county_vintage?: string;
      /**
       * As Of
       * Format: date
       * @description ISO calendar date (YYYY-MM-DD); must satisfy the selected artifact's information date
       */
      as_of?: string | null;
    } & (
      | {
          /** @enum {unknown} */
          geography_kind?: 'county' | 'national';
        }
      | {
          /** @enum {unknown} */
          geography_kind: 'metro';
          geography_id: string;
        }
    );
    /**
     * SharedBaselineReformItem
     * @description The saved reform a shared report was compared with, named but not linked.
     */
    SharedBaselineReformItem: {
      /** Name */
      name: string | null;
    };
    /**
     * SharedReportHouseholdItem
     * @description A household linked to a user-report association, without the owner's IDs.
     *
     *     A shared report lists them while its owner shows them. ``id`` is the
     *     link's. ``name`` is the user-household association's name and ``year`` the
     *     year the household is calculated in: the economy report's year, or one
     *     year of the budget window. ``report_id`` is the household report
     *     calculated for the link, which ``GET /v2/reports/{report_id}`` reads,
     *     ``household_id`` the household that report calculates, and
     *     ``current_run_id`` the run of it the page shows.
     */
    SharedReportHouseholdItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Name */
      name: string | null;
      /** Year */
      year: number;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Household Id
       * Format: uuid
       */
      household_id: string;
      /**
       * Current Run Id
       * Format: uuid
       */
      current_run_id: string;
    };
    /**
     * SharedUserReportDetailResponse
     * @description Success response holding one shared report.
     */
    SharedUserReportDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['SharedUserReportDetailResult'];
    };
    /**
     * SharedUserReportDetailResult
     * @description Result holding one shared report in ``item``.
     */
    SharedUserReportDetailResult: {
      item: components['schemas']['SharedUserReportItem'];
    };
    /**
     * SharedUserReportItem
     * @description A saved report as anyone holding its link reads it.
     *
     *     ``report_id`` is the detailed-save report it shows, and
     *     ``legacy_report_id`` the v1 report output; one of them is set.
     *     ``current_run_id`` is the run of the detailed-save report its page shows,
     *     and ``provisions`` the growth settings of its reform's indexed changes, as
     *     on the owner's read. ``households`` are the households linked to the
     *     user-report association, in the order they were added, while its owner
     *     shows them, and empty otherwise.
     *     ``owner_chooses_run`` and ``archived`` are as on the owner's read: app v3
     *     shows an archived report's page to every reader, saying it is archived.
     *     The saved report it may be a copy of is left out.
     */
    SharedUserReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Report Id */
      report_id: string | null;
      /** Legacy Report Id */
      legacy_report_id: number | null;
      /** Name */
      name: string | null;
      /** Source Note */
      source_note: string | null;
      /** Provisions */
      provisions: components['schemas']['ReportGrowthSettingsItem'][] | null;
      validation: components['schemas']['ReportValidationItem'] | null;
      /** Budget Window Years */
      budget_window_years: number | null;
      baseline_reform: components['schemas']['SharedBaselineReformItem'] | null;
      /** Last Run At */
      last_run_at: string | null;
      /** Current Run Id */
      current_run_id: string | null;
      /** Owner Chooses Run */
      owner_chooses_run: boolean;
      /** Archived */
      archived: boolean;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
      /** Households */
      households: components['schemas']['SharedReportHouseholdItem'][];
    };
    /**
     * SideCalculations
     * @description A household run's extra calculation of each side.
     *
     *     ``reform`` is None for a household report without a reform.
     */
    SideCalculations: {
      /**
       * Baseline
       * Format: uuid
       * @description Exact resource UUID
       */
      baseline: string;
      /** Reform */
      reform?: string | null;
    };
    /**
     * SideCalculationsItem
     * @description The calculation of each side of a household's run, by ID.
     *
     *     ``GET /v2/household-run-calculations/{calculation_id}`` reads one.
     *     ``reform`` is null for a household report without a reform.
     */
    SideCalculationsItem: {
      /**
       * Baseline
       * Format: uuid
       */
      baseline: string;
      /** Reform */
      reform: string | null;
    };
    /**
     * SimulationCreateRequest
     * @description An economy simulation to create; ``country_id`` must match the query's.
     *
     *     No field names a PolicyEngine.py version: the simulation runs on the one
     *     API v1 is deployed with.
     */
    SimulationCreateRequest: {
      /** Policy Id */
      policy_id?: string | null;
      /** Dynamic Id */
      dynamic_id?: string | null;
      /**
       * Kind
       * @constant
       */
      kind: 'economy';
      /**
       * Year
       * @description The year
       */
      year: number;
      /** Region Code */
      region_code: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
    };
    /**
     * SimulationDetailResponse
     * @description Success response holding one simulation.
     */
    SimulationDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['SimulationDetailResult'];
    };
    /**
     * SimulationDetailResult
     * @description Result holding one simulation in ``item``.
     */
    SimulationDetailResult: {
      item: components['schemas']['SimulationItem'];
    };
    /**
     * SimulationItem
     * @description A simulation, its newest run and the versions the Public API runs now.
     *
     *     A null ``policy_id`` or ``dynamic_id`` is current law. An economy
     *     simulation names its region and dataset, a household simulation its
     *     household. ``status`` is the newest run's, or ``not_run``; a newest run
     *     on other versions than ``current_versions`` is out of date.
     */
    SimulationItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Country Id */
      country_id: string;
      /**
       * Kind
       * @enum {string}
       */
      kind: 'economy' | 'household';
      /** Policy Id */
      policy_id: string | null;
      /** Dynamic Id */
      dynamic_id: string | null;
      /** Household Id */
      household_id: string | null;
      /** Year */
      year: number | null;
      /** Region Code */
      region_code: string | null;
      /** Dataset Name */
      dataset_name: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Status
       * @enum {string}
       */
      status: 'not_run' | 'pending' | 'running' | 'succeeded' | 'failed';
      run: components['schemas']['SimulationRunItem'] | null;
      current_versions: components['schemas']['PackageVersionsItem'];
    };
    /**
     * SimulationRunItem
     * @description One calculation of a simulation, for one year on one package version pair.
     */
    SimulationRunItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /** Year */
      year: number;
      /**
       * Status
       * @enum {string}
       */
      status: 'pending' | 'running' | 'succeeded' | 'failed';
      /** Country Package Version */
      country_package_version: string;
      /** Policyengine Version */
      policyengine_version: string;
      /** Error Message */
      error_message: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /** Started At */
      started_at: string | null;
      /** Completed At */
      completed_at: string | null;
    };
    /**
     * SurveyHouseholdsResponse
     * @description Success response holding a report run's survey households.
     */
    SurveyHouseholdsResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['SurveyHouseholdsResult'];
    };
    /**
     * SurveyHouseholdsResult
     * @description The survey households a report run calculated, one list for each value.
     *
     *     A survey household is one record of the dataset the report calculates,
     *     with a weight: the number of real households it stands for. Every list has
     *     ``household_count`` items and is in the same household order. ``run_id``
     *     is the report run the households are of: for a budget window, its year's.
     */
    SurveyHouseholdsResult: {
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Run Id
       * Format: uuid
       */
      run_id: string;
      /** Year */
      year: number | null;
      /** Household Count */
      household_count: number;
      /** Household Weight */
      household_weight: number[];
      /**
       * Household Count People
       * @description The number of people in each household.
       */
      household_count_people: number[];
      /**
       * Congressional District Geoid
       * @description Each household's congressional district: the state's FIPS code times 100, plus the district's number. A state's only district has number 0 here, and 01 in a report's district results. A value of 0 means that the dataset gives the household no district.
       */
      congressional_district_geoid: number[];
      /**
       * Household Income Decile
       * @description Each household's person-weighted tenth of baseline net income among the run's households, 1 to 10, and -1 when that income is negative. A state report's households are ranked among its state's.
       */
      household_income_decile: number[];
      /** Baseline Household Net Income */
      baseline_household_net_income: number[];
      /** Reform Household Net Income */
      reform_household_net_income: number[];
    };
    /**
     * UKHouseholdDocument
     * @description UK household content: people, households and benefit units.
     */
    UKHouseholdDocument: {
      /** People */
      people: components['schemas']['HouseholdPersonRecord'][];
      /** Household */
      household: components['schemas']['HouseholdEntityRecord'][];
      /** Benunit */
      benunit: components['schemas']['HouseholdEntityRecord'][];
    };
    /**
     * USHouseholdDocument
     * @description US household content: people and the US group entities they belong to.
     *
     *     ``spm`` optionally selects an SPM forecast scenario and geography; omit it
     *     rather than sending null.
     */
    'USHouseholdDocument-Input': {
      /** People */
      people: components['schemas']['HouseholdPersonRecord'][];
      /** Household */
      household: components['schemas']['HouseholdEntityRecord'][];
      /** Family */
      family: components['schemas']['HouseholdEntityRecord'][];
      /** Tax Unit */
      tax_unit: components['schemas']['HouseholdEntityRecord'][];
      /** Spm Unit */
      spm_unit: components['schemas']['HouseholdEntityRecord'][];
      /** Marital Unit */
      marital_unit: components['schemas']['HouseholdEntityRecord'][];
      /** Spm */
      spm?: components['schemas']['SPMSelection'];
    };
    'USHouseholdDocument-Output': {
      [key: string]: unknown;
    };
    /**
     * UnavailableAfterReportCreatedResponse
     * @description The 503 answer when the simulation service failed a new report's run.
     *
     *     The message gives the service's status and code. ``report_id`` names the
     *     report, which ``GET /v2/reports/{report_id}`` reads with its failed run.
     */
    UnavailableAfterReportCreatedResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
    };
    /**
     * UnavailableAfterSimulationCreatedResponse
     * @description The 503 answer when the simulation service failed a new simulation's run.
     *
     *     The message gives the service's status and code. ``simulation_id`` names
     *     the simulation, which ``GET /v2/simulations/{simulation_id}`` reads with
     *     its failed run.
     */
    UnavailableAfterSimulationCreatedResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Simulation Id
       * Format: uuid
       */
      simulation_id: string;
    };
    /**
     * UserDynamicCreateRequest
     * @description Saved-dynamic fields; the owner is taken from the request credential.
     */
    UserDynamicCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Dynamic Id
       * Format: uuid
       * @description Exact resource UUID
       */
      dynamic_id: string;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
    };
    /**
     * UserDynamicDetailResponse
     * @description Success response holding one saved dynamic.
     */
    UserDynamicDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserDynamicDetailResult'];
    };
    /**
     * UserDynamicDetailResult
     * @description Result holding one saved dynamic in ``item``.
     */
    UserDynamicDetailResult: {
      item: components['schemas']['UserDynamicItem'];
    };
    /**
     * UserDynamicItem
     * @description A dynamic saved by a v2 user, with the user's name and description for it.
     *
     *     Unlike dynamics, saved dynamics can be renamed, repointed or deleted.
     *     ``archived`` is true when the user took the dynamic out of their lists in
     *     app v3; the saved dynamic and the dynamic stay, and every saved dynamic
     *     starts false.
     */
    UserDynamicItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * User Id
       * Format: uuid
       */
      user_id: string;
      /**
       * Dynamic Id
       * Format: uuid
       */
      dynamic_id: string;
      /** Name */
      name: string | null;
      /** Description */
      description: string | null;
      /** Archived */
      archived: boolean;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserDynamicPageResponse
     * @description Success response holding one page of saved dynamics.
     */
    UserDynamicPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserDynamicPageResult'];
    };
    /**
     * UserDynamicPageResult
     * @description One page of saved dynamics, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    UserDynamicPageResult: {
      /** Items */
      items: components['schemas']['UserDynamicItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * UserDynamicPatchRequest
     * @description Explicitly supplied fields to rename, repoint or archive a saved dynamic.
     */
    UserDynamicPatchRequest: {
      /** Dynamic Id */
      dynamic_id?: string | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /**
       * Archived
       * @description True takes the saved dynamic out of its owner's lists in app v3, and false brings it back; null is refused.
       */
      archived?: boolean | null;
    };
    /**
     * UserHouseholdCreateRequest
     * @description Association fields; the owner is taken from the request credential.
     */
    UserHouseholdCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * Household Id
       * Format: uuid
       * @description Exact resource UUID
       */
      household_id: string;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
    };
    /**
     * UserHouseholdDetailResponse
     * @description Success response holding one user-household association.
     */
    UserHouseholdDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserHouseholdDetailResult'];
    };
    /**
     * UserHouseholdDetailResult
     * @description Result holding one user-household association in ``item``.
     */
    UserHouseholdDetailResult: {
      item: components['schemas']['UserHouseholdItem'];
    };
    /**
     * UserHouseholdItem
     * @description A household saved by a v2 user, with the user's name and description for it.
     *
     *     Unlike households, associations can be renamed, pointed at another
     *     household of the same country, or deleted. ``archived`` is true when the
     *     user took the household out of their lists in app v3; the association and
     *     the household stay, and every association starts false.
     */
    UserHouseholdItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * User Id
       * Format: uuid
       */
      user_id: string;
      /** Household Id */
      household_id: string | null;
      /** Legacy Household Id */
      legacy_household_id: number | null;
      /** Name */
      name: string | null;
      /** Description */
      description: string | null;
      /** Archived */
      archived: boolean;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserHouseholdPageResponse
     * @description Success response holding one page of user-household associations.
     */
    UserHouseholdPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserHouseholdPageResult'];
    };
    /**
     * UserHouseholdPageResult
     * @description One page of user-household associations, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    UserHouseholdPageResult: {
      /** Items */
      items: components['schemas']['UserHouseholdItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * UserHouseholdPatchRequest
     * @description Explicitly supplied mutable link or presentation fields.
     */
    UserHouseholdPatchRequest: {
      /** Household Id */
      household_id?: string | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /**
       * Archived
       * @description True takes the saved household out of its owner's lists in app v3, and false brings it back; null is refused.
       */
      archived?: boolean | null;
    };
    /**
     * UserPolicyCreateRequest
     * @description Association fields; the owner is taken from the request credential.
     */
    UserPolicyCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Policy Id */
      policy_id?: string | null;
      /** Legacy Policy Id */
      legacy_policy_id?: number | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /** Baseline */
      baseline?: ('current-law' | 'current-policy') | null;
      provenance?: components['schemas']['PolicyProvenance'] | null;
    };
    /**
     * UserPolicyDetailResponse
     * @description Success response holding one user-policy association.
     */
    UserPolicyDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserPolicyDetailResult'];
    };
    /**
     * UserPolicyDetailResult
     * @description Result holding one user-policy association in ``item``.
     */
    UserPolicyDetailResult: {
      item: components['schemas']['UserPolicyItem'];
    };
    /**
     * UserPolicyItem
     * @description A policy saved by a v2 user, with the user's name and description for it.
     *
     *     Unlike policies, associations can be renamed or deleted. ``archived`` is
     *     true when the user took the policy out of their lists in app v3; the
     *     association and the policy stay, and every association starts false.
     */
    UserPolicyItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * User Id
       * Format: uuid
       */
      user_id: string;
      /** Policy Id */
      policy_id: string | null;
      /** Legacy Policy Id */
      legacy_policy_id: number | null;
      /** Name */
      name: string | null;
      /** Description */
      description: string | null;
      /** Baseline */
      baseline: ('current-law' | 'current-policy') | null;
      provenance: components['schemas']['PolicyProvenanceItem'] | null;
      /** Archived */
      archived: boolean;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserPolicyPageResponse
     * @description Success response holding one page of user-policy associations.
     */
    UserPolicyPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserPolicyPageResult'];
    };
    /**
     * UserPolicyPageResult
     * @description One page of user-policy associations, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    UserPolicyPageResult: {
      /** Items */
      items: components['schemas']['UserPolicyItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * UserPolicyPatchRequest
     * @description Explicitly supplied mutable link or presentation fields.
     */
    UserPolicyPatchRequest: {
      /** Policy Id */
      policy_id?: string | null;
      /** Legacy Policy Id */
      legacy_policy_id?: number | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /** Baseline */
      baseline?: ('current-law' | 'current-policy') | null;
      provenance?: components['schemas']['PolicyProvenance'] | null;
      /**
       * Archived
       * @description True takes the saved policy out of its owner's lists in app v3, and false brings it back; null is refused.
       */
      archived?: boolean | null;
    };
    /**
     * UserReportCreateRequest
     * @description Association fields; the owner is taken from the request credential.
     */
    UserReportCreateRequest: {
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /** Source Note */
      source_note?: string | null;
      /**
       * Provisions
       * @description The changes in the report's reform. The saved report keeps the path and growth settings of each indexed change; other changes, values, labels and dated schedules are checked, then discarded.
       */
      provisions?: components['schemas']['ReportProvision'][] | null;
      validation?: components['schemas']['ReportValidation'] | null;
      /** Budget Window Years */
      budget_window_years?: number | null;
      /** Last Run At */
      last_run_at?: string | null;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Report Id */
      report_id?: string | null;
      /** Legacy Report Id */
      legacy_report_id?: number | null;
      /** User Policy Id */
      user_policy_id?: string | null;
      /** Baseline User Policy Id */
      baseline_user_policy_id?: string | null;
      /** Current Run Id */
      current_run_id?: string | null;
      /**
       * Copied From User Report Id
       * @description The user-report association this one is a copy of, of any owner, which must be in the same country (422 otherwise) and name the same report (400 otherwise). The copy's owner_chooses_run is true when that association's is.
       */
      copied_from_user_report_id?: string | null;
    };
    /**
     * UserReportDetailResponse
     * @description Success response holding one user-report association.
     */
    UserReportDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserReportDetailResult'];
    };
    /**
     * UserReportDetailResult
     * @description Result holding one user-report association in ``item``.
     */
    UserReportDetailResult: {
      item: components['schemas']['UserReportItem'];
    };
    /**
     * UserReportHouseholdCreateRequest
     * @description The user-household association to link; the owner comes from the credential.
     */
    UserReportHouseholdCreateRequest: {
      /**
       * User Household Id
       * Format: uuid
       * @description Exact resource UUID
       */
      user_household_id: string;
      /** Year */
      year?: number | null;
      /** Variables */
      variables?: string[] | null;
      /**
       * Copy Into Year
       * @default false
       */
      copy_into_year: boolean;
    };
    /**
     * UserReportHouseholdDetailResponse
     * @description Success response holding one link.
     */
    UserReportHouseholdDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserReportHouseholdDetailResult'];
    };
    /**
     * UserReportHouseholdDetailResult
     * @description Result holding one link in ``item``.
     */
    UserReportHouseholdDetailResult: {
      item: components['schemas']['UserReportHouseholdItem'];
    };
    /**
     * UserReportHouseholdItem
     * @description One user-household association linked to a user-report association.
     *
     *     ``year`` is the year the household is calculated in: the economy
     *     report's year, or one year of the budget window. ``report_id`` is the
     *     household report calculated for the link, which ``GET
     *     /v2/reports/{report_id}`` reads, and ``current_run_id`` the run of it the
     *     link shows. ``household_id`` is the household that report calculates:
     *     the user-household association's household, or its copy into ``year``.
     */
    UserReportHouseholdItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * User Report Id
       * Format: uuid
       */
      user_report_id: string;
      /**
       * User Household Id
       * Format: uuid
       */
      user_household_id: string;
      /** Year */
      year: number;
      /**
       * Report Id
       * Format: uuid
       */
      report_id: string;
      /**
       * Household Id
       * Format: uuid
       */
      household_id: string;
      /**
       * Current Run Id
       * Format: uuid
       */
      current_run_id: string;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserReportHouseholdListResponse
     * @description Success response holding the links of a user-report association.
     */
    UserReportHouseholdListResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserReportHouseholdListResult'];
    };
    /**
     * UserReportHouseholdListResult
     * @description Every link of the user-report association, in the order they were added.
     */
    UserReportHouseholdListResult: {
      /** Items */
      items: components['schemas']['UserReportHouseholdItem'][];
    };
    /**
     * UserReportHouseholdPatchRequest
     * @description The run of the link's household report that the link shows.
     */
    UserReportHouseholdPatchRequest: {
      /**
       * Current Run Id
       * Format: uuid
       * @description Exact resource UUID
       */
      current_run_id: string;
    };
    /**
     * UserReportItem
     * @description A report saved by a user, with the user's name, notes and saved presentation.
     *
     *     ``report_id`` is the detailed-save report it shows, and
     *     ``legacy_report_id`` the v1 report output; one of them is set, and only
     *     saved reports the production migration wrote hold both. ``user_policy_id`` is
     *     the user's saved reform the report was run from, and
     *     ``baseline_user_policy_id`` the saved reform it was compared with instead of
     *     current law; each is null when not set or once that reform is deleted.
     *     ``budget_window_years`` is null for a report without a budget window.
     *     ``current_run_id`` is the run of the detailed-save report the saved
     *     report's page shows, as ``GET /v2/reports/{id}?run_id=`` takes it: one of
     *     its report runs, or a budget window's budget-window run; null when it has
     *     none yet, which a saved report naming only a v1 report output never has.
     *     ``provisions`` holds the growth settings of each indexed change in the
     *     report's reform, which app v3 reads to reopen the change as indexed; a
     *     policy keeps only the yearly values that growth gives. It is temporary:
     *     the settings will move into policies. ``user_id`` is null only for a team
     *     report, which only the team-report routes answer.
     *     ``owner_chooses_run`` is true when the saved report's runs change only
     *     when its owner chooses: app v3 doesn't re-run it by itself, and its owner
     *     chooses the run its link shows. It is set when the saved report is
     *     created, or for one saved before API v1 recorded it, when that began,
     *     and never changes: true for an author's or admin's, a team report, or a
     *     copy of a saved report where it is true.
     *     ``copied_from_user_report_id`` is the user-report association it was
     *     copied from; null for one that isn't a copy, whose source was deleted, or
     *     that was saved before API v1 recorded sources.
     *     ``archived`` is true when the owner took the saved report out of their
     *     lists in app v3; the association, the report and their links stay, and
     *     app v3 shows on the report's page, to every reader, that it is archived.
     *     Every saved report starts false, and a team report's is always false.
     *     ``show_households`` is true while the owner shows the households linked to
     *     the saved report at its link: ``GET /v2/shared-reports/{id}`` then lists
     *     them. Every saved report starts false, a copy too. It has no effect on a
     *     household report, a team report, or one naming only a v1 report output,
     *     which have no linked households.
     */
    UserReportItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** User Id */
      user_id: string | null;
      /** Report Id */
      report_id: string | null;
      /** Legacy Report Id */
      legacy_report_id: number | null;
      /** Name */
      name: string | null;
      /** Description */
      description: string | null;
      /** User Policy Id */
      user_policy_id: string | null;
      /** Baseline User Policy Id */
      baseline_user_policy_id: string | null;
      /** Source Note */
      source_note: string | null;
      /** Provisions */
      provisions: components['schemas']['ReportGrowthSettingsItem'][] | null;
      validation: components['schemas']['ReportValidationItem'] | null;
      /** Budget Window Years */
      budget_window_years: number | null;
      /** Last Run At */
      last_run_at: string | null;
      /** Current Run Id */
      current_run_id: string | null;
      /** Owner Chooses Run */
      owner_chooses_run: boolean;
      /** Copied From User Report Id */
      copied_from_user_report_id: string | null;
      /** Archived */
      archived: boolean;
      /** Show Households */
      show_households: boolean;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserReportPageResponse
     * @description Success response holding one page of user-report associations.
     */
    UserReportPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserReportPageResult'];
    };
    /**
     * UserReportPageResult
     * @description One page of user-report associations, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    UserReportPageResult: {
      /** Items */
      items: components['schemas']['UserReportItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * UserReportPatchRequest
     * @description Explicitly supplied mutable link or presentation fields.
     */
    UserReportPatchRequest: {
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
      /** Source Note */
      source_note?: string | null;
      /**
       * Provisions
       * @description The changes in the report's reform. The saved report keeps the path and growth settings of each indexed change; other changes, values, labels and dated schedules are checked, then discarded.
       */
      provisions?: components['schemas']['ReportProvision'][] | null;
      validation?: components['schemas']['ReportValidation'] | null;
      /** Budget Window Years */
      budget_window_years?: number | null;
      /** Last Run At */
      last_run_at?: string | null;
      /** Report Id */
      report_id?: string | null;
      /** Legacy Report Id */
      legacy_report_id?: number | null;
      /** User Policy Id */
      user_policy_id?: string | null;
      /** Baseline User Policy Id */
      baseline_user_policy_id?: string | null;
      /** Current Run Id */
      current_run_id?: string | null;
      /**
       * Archived
       * @description True takes the saved report out of its owner's lists in app v3, and false brings it back; null is refused. A team report can't be archived (400).
       */
      archived?: boolean | null;
      /**
       * Show Households
       * @description True lists the households linked to the saved report at its link, to anyone who has it (GET /v2/shared-reports/{association_id}), and false hides them; null is refused.
       */
      show_households?: boolean | null;
    };
    /**
     * UserSimulationCreateRequest
     * @description Association fields; the owner is taken from the request credential.
     */
    UserSimulationCreateRequest: {
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /** Simulation Id */
      simulation_id?: string | null;
      /** Legacy Simulation Id */
      legacy_simulation_id?: number | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
    };
    /**
     * UserSimulationDetailResponse
     * @description Success response holding one user-simulation association.
     */
    UserSimulationDetailResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserSimulationDetailResult'];
    };
    /**
     * UserSimulationDetailResult
     * @description Result holding one user-simulation association in ``item``.
     */
    UserSimulationDetailResult: {
      item: components['schemas']['UserSimulationItem'];
    };
    /**
     * UserSimulationItem
     * @description A simulation saved by a user, with the user's name and description for it.
     *
     *     ``simulation_id`` is the detailed-save simulation it saves, and
     *     ``legacy_simulation_id`` the v1 simulation; one of them is set, and only
     *     saved simulations the production migration wrote hold both. Associations
     *     can be renamed or deleted, and pointed at another simulation of the same
     *     country through the reference they hold: another detailed-save simulation
     *     through ``simulation_id``, another v1 simulation through
     *     ``legacy_simulation_id``. An update that would leave both set is refused,
     *     and the simulation's own kind (economy or household) is not checked.
     */
    UserSimulationItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * Country Id
       * @description Supported PolicyEngine country ID
       * @enum {string}
       */
      country_id: 'us' | 'uk';
      /**
       * User Id
       * Format: uuid
       */
      user_id: string;
      /** Simulation Id */
      simulation_id: string | null;
      /** Legacy Simulation Id */
      legacy_simulation_id: number | null;
      /** Name */
      name: string | null;
      /** Description */
      description: string | null;
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
      /**
       * Updated At
       * Format: date-time
       */
      updated_at: string;
    };
    /**
     * UserSimulationPageResponse
     * @description Success response holding one page of user-simulation associations.
     */
    UserSimulationPageResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserSimulationPageResult'];
    };
    /**
     * UserSimulationPageResult
     * @description One page of user-simulation associations, oldest first.
     *
     *     ``offset`` and ``limit`` echo the request; when ``has_more`` is true, ask
     *     for the next page with ``offset + limit``.
     */
    UserSimulationPageResult: {
      /** Items */
      items: components['schemas']['UserSimulationItem'][];
      /** Offset */
      offset: number;
      /** Limit */
      limit: number;
      /** Has More */
      has_more: boolean;
    };
    /**
     * UserSimulationPatchRequest
     * @description Explicitly supplied mutable link or presentation fields.
     */
    UserSimulationPatchRequest: {
      /** Simulation Id */
      simulation_id?: string | null;
      /** Legacy Simulation Id */
      legacy_simulation_id?: number | null;
      /** Name */
      name?: string | null;
      /** Description */
      description?: string | null;
    };
    /**
     * UserTypeChangeItem
     * @description One recorded change of a signed-in user's type.
     *
     *     ``source`` is ``admin_route`` for a change an admin made through these
     *     routes, named by ``changed_by_user_id`` and ``changed_by_email``,
     *     ``invitation`` for one the user made by accepting an admin's email
     *     invitation, which names that admin, and ``script`` for one the type
     *     script made, which names no admin. ``changed_by_user_id`` is also null
     *     once that admin's account is deleted.
     *     ``changed_by_email`` is read from Auth0 like an admin user item's email,
     *     else stored.
     */
    UserTypeChangeItem: {
      /**
       * Id
       * Format: uuid
       */
      id: string;
      /**
       * User Id
       * Format: uuid
       */
      user_id: string;
      /**
       * Previous User Type
       * @enum {string}
       */
      previous_user_type: 'standard' | 'author' | 'admin';
      /**
       * New User Type
       * @enum {string}
       */
      new_user_type: 'standard' | 'author' | 'admin';
      /** Changed By User Id */
      changed_by_user_id: string | null;
      /** Changed By Email */
      changed_by_email: string | null;
      /**
       * Source
       * @enum {string}
       */
      source: 'admin_route' | 'invitation' | 'script';
      /**
       * Created At
       * Format: date-time
       */
      created_at: string;
    };
    /**
     * UserTypeChangeListResponse
     * @description The response for a signed-in user's recorded type changes.
     */
    UserTypeChangeListResponse: {
      /**
       * Status
       * @default ok
       * @constant
       */
      status: 'ok';
      /** Message */
      message?: null;
      result: components['schemas']['UserTypeChangeListResult'];
    };
    /**
     * UserTypeChangeListResult
     * @description A signed-in user's recorded type changes, newest first.
     */
    UserTypeChangeListResult: {
      /** Items */
      items: components['schemas']['UserTypeChangeItem'][];
    };
    /**
     * UserTypePatchRequest
     * @description The signed-in type an admin gives a user, and the type the admin last read.
     *
     *     expected_user_type is the user's type as the admin last read it. When the
     *     request would change the type and the stored type differs from
     *     expected_user_type, the change is refused (409) and nothing is written.
     *     When the user already has user_type, nothing changes (200), whatever
     *     expected_user_type is. Only the type is compared: a type changed and
     *     changed back since the read is not detected.
     */
    UserTypePatchRequest: {
      /**
       * User Type
       * @enum {string}
       */
      user_type: 'standard' | 'author' | 'admin';
      /**
       * Expected User Type
       * @enum {string}
       */
      expected_user_type: 'standard' | 'author' | 'admin';
    };
    /**
     * V2CodedErrorResponse
     * @description An error that also names its reason with a stable ``code``.
     *
     *     Clients choose what to do from ``code``, not from ``message``, which is
     *     for people and may change.
     */
    V2CodedErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /** Code */
      code: string;
    };
    /**
     * V2DynamicParametersErrorResponse
     * @description A refused policy that sets parameters only a dynamic may hold.
     *
     *     ``dynamic_parameters`` names each of the model's assumptions the policy
     *     sets, sorted: parameters under ``gov.simulation``, plus ``simulation`` in
     *     the US and ``gov.dynamic`` in the UK. Send them as a dynamic through
     *     ``POST /v2/dynamics``.
     */
    V2DynamicParametersErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Code
       * @default dynamic_parameters
       * @constant
       */
      code: 'dynamic_parameters';
      /** Dynamic Parameters */
      dynamic_parameters: string[];
    };
    /**
     * V2ErrorResponse
     * @description Strict error response shared by every API v2 resource.
     */
    V2ErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
    };
    /**
     * V2MissingParametersErrorResponse
     * @description A refused calculation whose policy or dynamic sets parameters the catalog lacks.
     *
     *     ``missing_parameters`` names each parameter the policy or dynamic sets
     *     that the running catalog version does not have, sorted; the calculation
     *     would otherwise run without those values.
     */
    V2MissingParametersErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Code
       * @default missing_parameters
       * @constant
       */
      code: 'missing_parameters';
      /** Missing Parameters */
      missing_parameters: string[];
    };
    /**
     * V2PolicyParametersErrorResponse
     * @description A refused dynamic that sets parameters belonging in a policy.
     *
     *     ``policy_parameters`` names each parameter the dynamic sets that is not
     *     one of the model's assumptions, sorted.
     */
    V2PolicyParametersErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Code
       * @default policy_parameters
       * @constant
       */
      code: 'policy_parameters';
      /** Policy Parameters */
      policy_parameters: string[];
    };
    /**
     * V2UnknownVariablesErrorResponse
     * @description A refused calculation listing variables the catalog lacks.
     *
     *     ``unknown_variables`` names each variable the calculation lists that the
     *     running catalog version does not have, sorted.
     */
    V2UnknownVariablesErrorResponse: {
      /**
       * Status
       * @default error
       * @constant
       */
      status: 'error';
      /** Message */
      message: string;
      /**
       * Code
       * @default unknown_variables
       * @constant
       */
      code: 'unknown_variables';
      /** Unknown Variables */
      unknown_variables: string[];
    };
  };
  responses: never;
  parameters: never;
  requestBodies: never;
  headers: never;
  pathItems: never;
}
export type $defs = Record<string, never>;
export interface operations {
  get_me_v2_me_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MeReadResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_me_v2_me_delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The caller is the last admin; make another user an admin first. Nothing was deleted. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Account data was deleted, but an Auth0 user of the account's sign-in identities could not be deleted; every one was tried. A retry with the same token is safe, but it deletes only the Auth0 user of the token's own identity: an Auth0 user of another identity that failed stays, and must be deleted in Auth0. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Auth0 Management credentials could not be obtained, or persistence is unavailable; nothing was deleted. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_me_v2_me_patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['AccountPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MeDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  export_me_v2_me_export_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MeExportResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  upgrade_me_v2_me_upgrade_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header: {
        /** @description The browser's unauthenticated user ID (a canonical UUID). */
        'PolicyEngine-Unauthenticated-User': string;
      };
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MeUpgradeResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  accept_invitation_v2_me_invitations_accept_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['InvitationAcceptRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['InvitationAcceptanceResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token is required; the unauthenticated-user header alone can't accept an invitation. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description code email_mismatch: the signed-in user's verified email isn't the invited address, compared whole and ignoring case. The invitation stays open. A machine (client-credentials) principal is also refused with 403, without a code. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2CodedErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description code inviter_not_admin: the admin who sent the invitation is no longer an admin. code email_not_verified: Auth0 has no verified email for the signed-in user yet; try again once it is verified. A conflict with stored state is also 409, without a code. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2CodedErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The token can't be accepted. code invitation_not_found: no invitation has it, including a link replaced by a resend; invitation_revoked: it was revoked or replaced by a newer invitation; invitation_expired; invitation_accepted. */
      410: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2CodedErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description code auth0_unavailable: the signed-in user's email couldn't be read from Auth0; try again shortly. Persistence being unavailable is also 503, without a code. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2CodedErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  dismiss_type_change_v2_me_type_changes__type_change_id__dismiss_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        type_change_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The signed-in user has no type change with this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_users_v2_admin_users_get: {
    parameters: {
      query?: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        email?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminUserPageResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user's type is no longer the expected one, or the change would leave no admin. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable, or, for an email search, users' emails can't be read from Auth0. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_v2_admin_users__user_id__get: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        user_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminUserResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user's type is no longer the expected one, or the change would leave no admin. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable, or, for an email search, users' emails can't be read from Auth0. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_v2_admin_users__user_id__delete: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        user_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user is the only admin, which happens only when admins delete their own account; make another user an admin first. Nothing was deleted. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The account's data was deleted, but some Auth0 users of its sign-in identities from this Public API's Auth0 tenant could not be deleted; every one was tried. The message says how many of them remain. It names no email, subject or token. A retry answers 404, since the user is gone: find the remaining Auth0 users in Auth0 by the email the admin user routes showed for the user before the deletion, and delete them there. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Auth0 Management credentials could not be obtained, or persistence is unavailable; nothing was deleted. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  change_user_type_v2_admin_users__user_id__patch: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        user_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserTypePatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminUserResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user's type is no longer the expected one, or the change would leave no admin. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable, or, for an email search, users' emails can't be read from Auth0. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_user_type_changes_v2_admin_users__user_id__user_type_changes_get: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        user_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserTypeChangeListResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user's type is no longer the expected one, or the change would leave no admin. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable, or, for an email search, users' emails can't be read from Auth0. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_saved_items_v2_admin_users__user_id__saved_items_get: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        user_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminUserSavedItemsResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No signed-in user has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user's type is no longer the expected one, or the change would leave no admin. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or an email search's text holds < or >, or more than 200 Auth0 users match it. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable, or, for an email search, users' emails can't be read from Auth0. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_invitations_v2_admin_invitations_get: {
    parameters: {
      query?: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminInvitationPageResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_invitation_v2_admin_invitations_post: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['InvitationCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminInvitationResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  resend_invitation_v2_admin_invitations__invitation_id__resend_post: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        invitation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['AdminInvitationResponse'];
        };
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No open invitation has this ID: it is unknown, accepted or revoked. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  revoke_invitation_v2_admin_invitations__invitation_id__delete: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        invitation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description A valid bearer access token is required. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Only admins may use these routes. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No open invitation has this ID: it is unknown, accepted or revoked. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_reports_v2_user_reports_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        legacy_report_id?: number | null;
        /** @description Only the reports that include this user-household association: the household reports of its household, and the society-wide reports it is linked to */
        user_household_id?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportPageResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_report_v2_user_reports_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. Or budget_window_years disagrees with the budget window of the detailed-save report the saved report names. Or current_run_id is not a run of that report (a budget window's budget-window run, else one of its report runs), or the saved report names no detailed-save report. Or, on a create, the user-report association named by copied_from_user_report_id names another report. Or an update of a team report sends archived: a team report can't be archived. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_report_v2_user_reports__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_report_route_v2_user_reports__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_report_route_v2_user_reports__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. Or budget_window_years disagrees with the budget window of the detailed-save report the saved report names. Or current_run_id is not a run of that report (a budget window's budget-window run, else one of its report runs), or the saved report names no detailed-save report. Or, on a create, the user-report association named by copied_from_user_report_id names another report. Or an update of a team report sends archived: a team report can't be archived. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. Or a policy, dynamic or household the household report a link moves to names is not stored, and nothing was changed. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. Or the user-report association has household links (/v2/user-reports/{user_report_id}/households) and the update names a report that isn't an economy report or a budget window, or leaves it naming only an API v1 report; or the association or its links changed while the household reports its links move to were created. Nothing was changed. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. Or a linked household can't be copied into the new report's first year (inputs for more than one year, or a value set by a period other than a year or ETERNITY), or the households service refuses the copy (the message says why). Or the household report a link moves to lists variables the running catalog version does not have (code unknown_variables), or the simulation service can't run it. Nothing was changed. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service failed, or its answer was lost or can't be read, while it created the household report a link moves to; or it created that household report, which can't be read back: the answer gives its report_id and run_id. Nothing was changed. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['CreatedReportUnreadableResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. Or the simulation service or the v2 database is unavailable while the household report a link moves to is created, and nothing was changed. When the service created that household report and then failed its run, or the request for its run could not be recorded, the answer names the report (and run). */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['UnavailableAfterReportCreatedResponse']
            | components['schemas']['ReportRunNotRecordedResponse'];
        };
      };
    };
  };
  get_shared_report_v2_shared_reports__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SharedUserReportDetailResponse'];
        };
      };
      /** @description No saved report has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID or the query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_team_report_v2_team_reports_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. Or budget_window_years disagrees with the budget window of the detailed-save report the saved report names. Or current_run_id is not a run of that report (a budget window's budget-window run, else one of its report runs), or the saved report names no detailed-save report. Or, on a create, the user-report association named by copied_from_user_report_id names another report. Or an update of a team report sends archived: a team report can't be archived. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No server credential, or one that is not valid. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The caller is not a server whose token carries the team_reports:write permission. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No team report this server created has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_team_report_v2_team_reports__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No server credential, or one that is not valid. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The caller is not a server whose token carries the team_reports:write permission. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No team report this server created has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_team_report_v2_team_reports__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No server credential, or one that is not valid. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The caller is not a server whose token carries the team_reports:write permission. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No team report this server created has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_team_report_v2_team_reports__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. Or budget_window_years disagrees with the budget window of the detailed-save report the saved report names. Or current_run_id is not a run of that report (a budget window's budget-window run, else one of its report runs), or the saved report names no detailed-save report. Or, on a create, the user-report association named by copied_from_user_report_id names another report. Or an update of a team report sends archived: a team report can't be archived. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No server credential, or one that is not valid. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The caller is not a server whose token carries the team_reports:write permission. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No team report this server created has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_user_report_households_v2_user_reports__user_report_id__households_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        user_report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportHouseholdListResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_report_household_v2_user_reports__user_report_id__households_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        user_report_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportHouseholdCreateRequest'];
      };
    };
    responses: {
      /** @description The user-household association was already linked for this year; the stored link is answered and nothing is created. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportHouseholdDetailResponse'];
        };
      };
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportHouseholdDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The principal has no user-report association with this ID in the country, or a policy, dynamic or household the household report names is not stored. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The user-report association names no economy report or budget window, or only an API v1 report; the user-household association names only an API v1 household; the year is not the economy report's or one of the budget window's; the household is of another year, can be copied into the link's year, and copy_into_year is not true (the message names both years); or either association was changed to name another record while the household report was created, and nothing was linked. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema; the principal has no user-household association with this ID in the country; the household can't be copied into the year (inputs for more than one year, or a value set by a period other than a year or ETERNITY), whether or not copy_into_year is sent, or the households service refuses the copy (the message says why); the household report lists variables the running catalog version does not have (code unknown_variables); or the simulation service can't run the household report. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service failed, or its answer was lost or can't be read; or it created the household report, which can't be read back: the answer gives its report_id and run_id, and nothing was linked. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['CreatedReportUnreadableResponse'];
        };
      };
      /** @description The simulation service or the v2 database is unavailable, and nothing was linked. When the service created the household report and then failed its run, or the request for its run could not be recorded, the answer names the report (and run). */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['UnavailableAfterReportCreatedResponse']
            | components['schemas']['ReportRunNotRecordedResponse'];
        };
      };
    };
  };
  delete_user_report_household_v2_user_reports__user_report_id__households__link_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        user_report_id: string;
        link_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The principal has no user-report association with this ID in the country, or the association has no link with this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_report_household_v2_user_reports__user_report_id__households__link_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        user_report_id: string;
        link_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserReportHouseholdPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserReportHouseholdDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The principal has no user-report association with this ID in the country, or the association has no link with this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description current_run_id is not a run of the link's household report. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_publication_v2_user_reports__association_id__publication_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublicationDetailResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user, or is not published. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID, the query or the body does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  publish_report_v2_user_reports__association_id__publication_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['PublicationCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublicationDetailResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Publishing, editing and moving a published report need an author or admin; machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist or belongs to another user; the run is not one of its report's runs; or a card names a household report that isn't on the saved report or its page, a run that isn't that report's or a calculation that isn't its run's. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report is published already, names only a v1 report output or has no name; the run has not succeeded; another published report has the slug, or had it before; a card names a household's run that has not succeeded or a calculation its chart can't draw; or a chart names no household on a society-wide report's page. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 16 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID, the query or the body does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  withdraw_publication_v2_user_reports__association_id__publication_delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user, or is not published. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID, the query or the body does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  update_publication_v2_user_reports__association_id__publication_patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['PublicationPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublicationDetailResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Publishing, editing and moving a published report need an author or admin; machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user or is not published; or a card names a household report that isn't on the saved report or its page, a run that isn't that report's or a calculation that isn't its run's. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Another published report has the slug, or had it before; a card names a household's run that has not succeeded or a calculation its chart can't draw; or a chart names no household on a society-wide report's page. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 16 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID, the query or the body does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  add_publication_version_v2_user_reports__association_id__publication_versions_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['PublicationVersionRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublicationDetailResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Publishing, editing and moving a published report need an author or admin; machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user or is not published; the run is not one of its report's runs; or a card names a household report that isn't on the saved report or its page, a run that isn't that report's or a calculation that isn't its run's. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The run has not succeeded, or the page has shown it already; a card names a household's run that has not succeeded or a calculation its chart can't draw; or a chart names no household on a society-wide report's page. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 16 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID, the query or the body does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_published_reports_v2_published_reports_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        /** @description Lists only the published report that has, or had, this slug, the last part of its address; none when there isn't one in the country. The card's own slug is its current one. */
        slug?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublishedReportPageResponse'];
        };
      };
      /** @description The query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The published reports could not be listed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description V2 report storage is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_published_report_v2_published_reports__user_report_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        /** @description The run of the published report's version to read: its newest version's, or an earlier one's while its author shows past versions. Without it, the newest. */
        run_id?: string | null;
      };
      header?: never;
      path: {
        user_report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublishedReportDetailResponse'];
        };
      };
      /** @description No published report has this ID in this country, or it has no version with the run run_id that readers may open. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID or the query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The report's stored result cannot be read. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description V2 report storage is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  put_publication_image_v2_user_reports__association_id__publication_image_put: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'image/png': string;
        'image/jpeg': string;
        'image/webp': string;
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PublicationImageDetailResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Changing a card image needs an author or admin; machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user, or is not published. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The image is larger than 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The body is not a PNG, JPEG or WebP image, or the Content-Type does not name its type. */
      415: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID or the query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  remove_publication_image_v2_user_reports__association_id__publication_image_delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Changing a card image needs an author or admin; machine (client-credentials) principals are not permitted. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The saved report does not exist, belongs to another user or is not published, or the page has no card image. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body is larger than 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID or the query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_published_report_image_v2_published_reports__user_report_id__image_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        user_report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description The card image, as its author uploaded it. */
      200: {
        headers: {
          /** @description The image's SHA-256 in lower-case hexadecimal, quoted. */
          ETag?: string;
          /** @description public, max-age=300. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by the encoding a reader accepts. */
          Vary?: string;
          /** @description nosniff: a browser never takes the image for another type. */
          'X-Content-Type-Options'?: string;
          /** @description default-src 'none'; sandbox: an image opened directly loads and runs nothing. */
          'Content-Security-Policy'?: string;
          [name: string]: unknown;
        };
        content: {
          'image/png': string;
          'image/jpeg': string;
          'image/webp': string;
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description The image's SHA-256 in lower-case hexadecimal, quoted. */
          ETag?: string;
          /** @description public, max-age=300. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by the encoding a reader accepts. */
          Vary?: string;
          /** @description nosniff: a browser never takes the image for another type. */
          'X-Content-Type-Options'?: string;
          /** @description default-src 'none'; sandbox: an image opened directly loads and runs nothing. */
          'Content-Security-Policy'?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description No published report has this ID in this country, or it has no card image. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The ID or the query does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The card image read failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description V2 report storage is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_simulations_v2_user_simulations_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        legacy_simulation_id?: number | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserSimulationPageResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_simulation_v2_user_simulations_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserSimulationCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserSimulationDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_simulation_v2_user_simulations__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserSimulationDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_simulation_route_v2_user_simulations__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_simulation_route_v2_user_simulations__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserSimulationPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserSimulationDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_households_v2_user_households_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        household_id?: string | null;
        legacy_household_id?: number | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserHouseholdPageResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_household_v2_user_households_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserHouseholdCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserHouseholdDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_household_v2_user_households__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserHouseholdDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_household_route_v2_user_households__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_household_route_v2_user_households__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserHouseholdPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserHouseholdDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. Or a policy, dynamic or household the household report a link moves to names is not stored, and nothing was changed. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. Or the user-household association is linked to user-report associations (/v2/user-reports/{user_report_id}/households), and the association, its links or their user-report associations changed while the household reports its links move to were created. Nothing was changed. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. Or the household can't be copied into a link's year (inputs for more than one year, or a value set by a period other than a year or ETERNITY), or the households service refuses the copy (the message says why). Or the household report a link moves to lists variables the running catalog version does not have (code unknown_variables), or the simulation service can't run it. Nothing was changed. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service failed, or its answer was lost or can't be read, while it created the household report a link moves to; or it created that household report, which can't be read back: the answer gives its report_id and run_id. Nothing was changed. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['CreatedReportUnreadableResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. Or the simulation service or the v2 database is unavailable while the household report a link moves to is created, and nothing was changed. When the service created that household report and then failed its run, or the request for its run could not be recorded, the answer names the report (and run). */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['UnavailableAfterReportCreatedResponse']
            | components['schemas']['ReportRunNotRecordedResponse'];
        };
      };
    };
  };
  get_user_policies_v2_user_policies_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policy_id?: string | null;
        legacy_policy_id?: number | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserPolicyPageResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_policy_v2_user_policies_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserPolicyCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserPolicyDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_policy_v2_user_policies__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserPolicyDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_policy_route_v2_user_policies__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_policy_route_v2_user_policies__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserPolicyPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserPolicyDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_dynamics_v2_user_dynamics_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        dynamic_id?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserDynamicPageResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_user_dynamic_v2_user_dynamics_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserDynamicCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserDynamicDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_user_dynamic_v2_user_dynamics__association_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserDynamicDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  delete_user_dynamic_route_v2_user_dynamics__association_id__delete: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      204: {
        headers: {
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  patch_user_dynamic_route_v2_user_dynamics__association_id__patch: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        association_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['UserDynamicPatchRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['UserDynamicDetailResponse'];
        };
      };
      /** @description The supplied references or countries contradict each other. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A valid bearer access token, or a canonical UUID in the PolicyEngine-Unauthenticated-User header, is required; that UUID may not name a signed-in account. The response carries WWW-Authenticate: Bearer. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Machine (client-credentials) principals are not permitted, and unauthenticated users cannot edit account details. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The record does not exist or belongs to another user. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The change conflicts with stored state, such as a record maintained by the v1 saved-policy mirror. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 256 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or a referenced v1 artifact or linked record does not exist. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description User authentication or persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_household_v2_households_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['HouseholdCreateRequest'];
      };
    };
    responses: {
      /** @description Equivalent immutable content already exists. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdDetailResponse'];
        };
      };
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdDetailResponse'];
        };
      };
      /** @description The household content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected household does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable household content conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The household request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the household schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored household integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase household persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_household_v2_households__household_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        household_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdDetailResponse'];
        };
      };
      /** @description The household content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected household does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable household content conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The household request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the household schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored household integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase household persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  submit_household_calculation_v2_household_calculations_post: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json':
          | components['schemas']['HouseholdCalculationRequest']
          | components['schemas']['InlineHouseholdCalculationRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      202: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdCalculationSubmittedResponse'];
        };
      };
      /** @description The household, policy or dynamic a submission names is not stored in its country, or the calculation does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema; the country does not offer household calculations; the household has no default year; a household given in the request gives a variable neither one plain value nor one plain value for each month of its year, holds axes, or has an axis in a period other than its year, which the message names; the household, given or stored, has other text for a number, which the message names; the policy or the dynamic sets parameters the running catalog version does not have (code missing_parameters, which names them; the policy is checked first); the request lists variables the running catalog version does not have (code unknown_variables, which names them; checked last); or the simulation service refuses the caller's data, with its reason in the message: its 422, such as a parameter both the policy and the dynamic set, or its 400 for a dynamic it does not find, with its code. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2MissingParametersErrorResponse']
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The calculation failed unexpectedly, or a succeeded calculation's stored result cannot be read. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service accepted the calculation, so its job exists, but its answer cannot be read; it failed (500); it answered a status the Public API does not expect, such as 200, a redirect, 408, 409 or 501; its answer was lost after the submission may have reached it; or a proxy in front of it answered 502, 504, or a 503 without the simulation service's code, in its place. In each case it may have created the job, and no route finds a job without its ID. Submit the household calculation again; if the first request went through, this creates a second job. The message gives the simulation service's status and code, or what came in place of its answer. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No job of the submission will run: the simulation service cannot be reached, or API v1 has no URL or credentials for it; it refuses a household or policy API v1 has already checked, or has no worker, household function or catalog version for the PolicyEngine.py version API v1 is deployed with (400); its authentication, routing, body-size or rate limits refuse the request; it answers its own 503, naming its code, because it is not configured, cannot read its manifest or database, or Modal refused the call; or it refuses in a shape API v1 cannot read. Or v2 storage is unavailable. Of the simulation service's answers, the message gives the reason only for a 400, otherwise only its status and code. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_household_calculation_v2_household_calculations__calculation_id__get: {
    parameters: {
      query?: never;
      header?: never;
      path: {
        calculation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdCalculationResponse'];
        };
      };
      /** @description The household, policy or dynamic a submission names is not stored in its country, or the calculation does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The calculation failed unexpectedly, or a succeeded calculation's stored result cannot be read. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service or v2 storage is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_household_run_calculations_v2_reports__report_id__runs__run_id__household_calculations_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        report_id: string;
        run_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['HouseholdRunCalculationsRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdRunCalculationsCreatedResponse'];
        };
      };
      /** @description No report has this ID in this country, or the report has no run of that ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The run failed, or the simulation service will not calculate it now: the run calculated on other versions than API v1 is deployed with (report_run_not_current), or the stored report lacks a row its runs calculate on (rerun_not_supported). Run the report again, then request the calculations of its new run. Nothing was started. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema (such as an empty list of variables, one naming a variable twice, or axes of one group with different point counts); the report is not a household report; the country has no household calculations; the list names variables the running catalog version does not have (code unknown_variables, which names them); or the simulation service cannot calculate the stored household or policies, with its code and reason. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service may have created the calculations, but its answer does not say so: its answer was lost, a proxy answered in its place, it failed (500), or it answered in a shape or status API v1 does not expect. Request the same calculations again: an identical request finds those it created. Or it created them, but they cannot be read back: the answer names each, to read with GET /v2/household-run-calculations/{id}. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['HouseholdRunCalculationsUnreadableResponse'];
        };
      };
      /** @description The simulation service is not configured or unavailable, and started nothing; or the v2 database is not configured or cannot be read. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_household_run_calculation_v2_household_run_calculations__calculation_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        calculation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['HouseholdRunCalculationResponse'];
        };
      };
      /** @description No extra calculation of that ID is of one of the country's household runs. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A succeeded calculation's stored result cannot be read, or the read failed unexpectedly. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database is not configured or cannot be read. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_policies_v2_policies_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        tax_benefit_model_id?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PolicyPageResponse'];
        };
      };
      /** @description The policy content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected policy or catalog does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable policy identity conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The policy request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the policy schema, or the policy sets parameters only a dynamic may hold (code dynamic_parameters, naming them). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2DynamicParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored policy integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase policy persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_policy_v2_policies_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['PolicyCreateRequest'];
      };
    };
    responses: {
      /** @description Equivalent immutable content already exists. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PolicyDetailResponse'];
        };
      };
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PolicyDetailResponse'];
        };
      };
      /** @description The policy content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected policy or catalog does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable policy identity conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The policy request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the policy schema, or the policy sets parameters only a dynamic may hold (code dynamic_parameters, naming them). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2DynamicParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored policy integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase policy persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_policy_v2_policies__policy_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        policy_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['PolicyDetailResponse'];
        };
      };
      /** @description The policy content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected policy or catalog does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable policy identity conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The policy request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the policy schema, or the policy sets parameters only a dynamic may hold (code dynamic_parameters, naming them). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2DynamicParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored policy integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase policy persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_dynamic_v2_dynamics_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['DynamicCreateRequest'];
      };
    };
    responses: {
      /** @description Equivalent immutable content already exists. */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['DynamicDetailResponse'];
        };
      };
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['DynamicDetailResponse'];
        };
      };
      /** @description The dynamic content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected dynamic or catalog does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable dynamic identity conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dynamic request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the dynamic schema (a dynamic sets at least one value), or the dynamic sets parameters that belong in a policy (code policy_parameters, naming them). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2PolicyParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored dynamic integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase dynamic persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_dynamic_v2_dynamics__dynamic_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        dynamic_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['DynamicDetailResponse'];
        };
      };
      /** @description The dynamic content or country selection is invalid. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The selected dynamic or catalog does not exist. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Immutable dynamic identity conflicts with stored state. */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dynamic request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the dynamic schema (a dynamic sets at least one value), or the dynamic sets parameters that belong in a policy (code policy_parameters, naming them). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2PolicyParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Stored dynamic integrity validation failed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description Supabase dynamic persistence is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_reports_v2_reports_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        /** @description A report to list; repeat the key for each report. Not with dataset_independent_key */
        report_id?: string[];
        /** @description Find the country's reports with this dataset_independent_key, which a national report shares with its local-area report. Not with report_id */
        dataset_independent_key?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportListResponse'];
        };
      };
      /** @description The request sent a user credential that is not valid: a bearer access token that is invalid, or an unauthenticated-user header that is not a canonical UUID or names a signed-in user. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A server forwarded a machine client's token as the user's: reports are read as users see them. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database or the simulation service is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  create_report_v2_reports_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json':
          | components['schemas']['EconomyReportCreateRequest']
          | components['schemas']['HouseholdReportCreateRequest']
          | components['schemas']['BudgetWindowReportCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportDetailResponse'];
        };
      };
      /** @description The body and query name different countries. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request sent a user credential that is not valid: a bearer access token that is invalid, or an unauthenticated-user header that is not a canonical UUID or names a signed-in user. Nothing was started. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A server forwarded a machine client's token as the user's: these routes record requests for users only. Nothing was started. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A policy or dynamic the report names, or a household report's household, is not stored in the country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema (such as a budget window of fewer than 1 or more than 75 years, or one ending after 2200, or a household report's empty list of variables, or one naming a variable twice); the country has no economy reports (such as a household-only country), for an economy report or budget window, or no household calculations, for a household report; a household report's household has no default year, or has other text for a number; a policy or dynamic the report names sets parameters the running catalog version does not have (code missing_parameters, which names them; the policies are checked before the dynamics, the baseline's first); a household report lists variables the running catalog version does not have (code unknown_variables, which names them; checked after the dynamics); or the simulation service cannot run the report: its 422, or its 400 for a region, dynamic or dataset it does not have. The message says which; for the simulation service's refusal, it gives the service's code, when it gave one, and its reason, but not its status. A simulation service that doesn't calculate cliffs per simulation run answers that 422 for include_cliffs: true. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2MissingParametersErrorResponse']
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service may have created the report, but its answer does not say so. The answer was lost after the request may have reached it, or a proxy in front of it answered 502 or 504 in its place: the message says the service may have received the request, but its answer was lost. Or it failed (500), answered 503 in a shape the Public API cannot read or naming only another record, or answered a status the Public API does not expect, which its route may answer after writing rows: the message says it may have created the report, but failed, with its status and code but not its reason. Either message asks the caller to submit the report again, which creates a second report if the first request went through. Or it created the report, but its answer cannot be read. Or it created the report, but the report cannot be read back: the answer gives its report_id and run_id, to read with GET /v2/reports/{report_id}?run_id={run_id} rather than submitting it again. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['CreatedReportUnreadableResponse'];
        };
      };
      /** @description The simulation service created nothing: it cannot be reached or is not configured; it answered a readable 503 naming no record, and the message gives its status and code; it answered a 400 for anything but a missing region, dynamic or region dataset (such as no worker for the PolicyEngine.py version API v1 is deployed with), and the message gives its code and reason; it answered 400 or 422 in a shape API v1 cannot read; or it answered 401, 403, 404, 405, 413 or 429, which are sent before its route runs. Or the v2 database, or the catalog the policies are checked against, cannot be read. Or the service created the report, then Modal refused the run's call and the service failed the run: its 503 named the report, with its status and code, and the answer gives its report_id. Or the simulation service started the run, but the user's request for it could not be recorded: the answer gives its report_id and run_id, to read with GET /v2/reports/{report_id}?run_id={run_id}. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['UnavailableAfterReportCreatedResponse']
            | components['schemas']['ReportRunNotRecordedResponse'];
        };
      };
    };
  };
  get_report_v2_reports__report_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        /** @description The report's run to read: one of its report runs, or a budget window's budget-window run. Without it, the requesting user's newest recorded run, else the newest succeeded run that wasn't forced, else the newest run that wasn't forced. */
        run_id?: string | null;
        /** @description A year of a budget window to read as an economy report: that year's report run of the window run read, and its result. Only a budget window takes it. */
        year?: number | null;
      };
      header?: never;
      path: {
        report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportDetailResponse'];
        };
      };
      /** @description The request sent a user credential that is not valid: a bearer access token that is invalid, or an unauthenticated-user header that is not a canonical UUID or names a signed-in user. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A server forwarded a machine client's token as the user's: reports are read as users see them. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No report has this ID in this country, run_id is not one of the report's runs (a budget window's budget-window runs; any other report's own report runs), or year is not a year of the report's budget window. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema, or it names a year of a report that isn't a budget window. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The run read succeeded but its stored result cannot be read (for a household report, a simulation run's calculated household; for a budget window, a year has no succeeded run or no budget figures); for a read of one year of a budget window, the window run read has no run for that year; or the operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database or the simulation service is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_survey_households_v2_reports__report_id__survey_households_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        /** @description The report's run to read: one of its report runs, or a budget window's budget-window run. Without it, the requesting user's newest recorded run, else the newest succeeded run that wasn't forced, else the newest run that wasn't forced. */
        run_id?: string | null;
        /** @description A year of a budget window to read as an economy report: that year's report run of the window run read, and its result. Only a budget window takes it. */
        year?: number | null;
      };
      header?: never;
      path: {
        report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SurveyHouseholdsResponse'];
        };
      };
      /** @description The request sent a user credential that is not valid: a bearer access token that is invalid, or an unauthenticated-user header that is not a canonical UUID or names a signed-in user. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A server forwarded a machine client's token as the user's: reports are read as users see them. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No report has this ID in this country, run_id is not one of the report's runs (a budget window's budget-window runs; any other report's own report runs), or year is not a year of the report's budget window. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The run is pending, running or failed, or the report has no run (code report_run_not_succeeded). */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2CodedErrorResponse'];
        };
      };
      /** @description The run's simulation output was not kept, as for runs before 2026-11-11, or no longer exists (code simulation_output_gone). Run the report again to get its households. */
      410: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2CodedErrorResponse'];
        };
      };
      /** @description The report isn't a US nationwide or state economy report or a budget window of one, a budget window's year isn't named, or the run's simulation output lacks a value, which the message names (code survey_households_not_available). Or the request does not match the schema, or names a year of a report that isn't a budget window (no code). */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2CodedErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The run's simulation output cannot be read, the window run read has no run for the year named, or the operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database cannot be read, or the run's simulation output cannot be downloaded. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_report_runs_v2_reports__report_id__runs_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        report_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportRunListResponse'];
        };
      };
      /** @description No report has this ID in this country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database or the simulation service is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  rerun_report_v2_reports__report_id__runs_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        report_id: string;
      };
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['ReportRerunRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportDetailResponse'];
        };
      };
      /** @description The request sent a user credential that is not valid: a bearer access token that is invalid, or an unauthenticated-user header that is not a canonical UUID or names a signed-in user. Nothing was started. Or the request forces a re-run without a user credential: only an admin user may force one. */
      401: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description A server forwarded a machine client's token as the user's: these routes record requests for users only. Nothing was started. Or the request forces a re-run, and its user is not an admin: only an admin user may force one. */
      403: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description No report has this ID in this country. Or a policy a simulation of the report names is no longer stored in the country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service will not run the report again now, and started nothing: the report has a run pending or running (run_in_progress), which run_id names, or it is one the service does not run again, or of a kind it does not run again yet (rerun_not_supported). */
      409: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['ReportRerunConflictResponse'];
        };
      };
      /** @description The request body exceeds 1 MiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema (such as an empty list of variables, or one naming a variable twice); a household report or budget window asks for cliffs (include_cliffs), which only an economy report has; an economy report or budget window lists variables, which only a household report takes; a household report lists variables the running catalog version does not have (code unknown_variables, which names them); a simulation service that doesn't calculate cliffs per simulation run refuses include_cliffs: true; the country has no economy reports, or no household calculations for a household report; a policy of the report's simulations sets parameters the running catalog version does not have (code missing_parameters, which names them), where a dynamic that does is the simulation service's 422 instead; or the simulation service cannot run the report as stored: its 422, or its 400 for a region, dataset or dynamic the report names that the current catalog version does not have, with its code and reason. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2MissingParametersErrorResponse']
            | components['schemas']['V2UnknownVariablesErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service may have started a new run, but its answer does not say so: its answer was lost, a proxy answered in its place, it failed (500), or it answered in a shape or status the Public API does not expect. The message asks the caller to read the report to see whether it has a new run before running it again; while that run is pending or running, running it again answers 409. Or it started the run, but the report cannot be read back: the answer gives its report_id and run_id, to read with GET /v2/reports/{report_id}?run_id={run_id}. Or it started a budget window's run, but its answer named no budget-window run: run_id is null, and the message points to GET /v2/reports/{report_id}/runs. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['RerunReportUnreadableResponse'];
        };
      };
      /** @description The simulation service started nothing that runs: it cannot be reached or is not configured; it answered a readable 503, and the message gives its status and code, and names the new run it failed when Modal refused the run's call; it answered a 400 about its own state rather than a row the report names (such as no worker for the PolicyEngine.py version API v1 is deployed with), and the message gives its code and reason; it answered 400, 409 or 422 in a shape API v1 cannot read; or it answered 401, 403, 404, 405, 413 or 429, which it sends before writing anything. Or the v2 database, or the catalog the policies are checked against, cannot be read. Or the simulation service started the run, but the user's request for it could not be recorded: the answer gives its report_id and run_id, to read with GET /v2/reports/{report_id}?run_id={run_id}. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['ReportRunNotRecordedResponse'];
        };
      };
    };
  };
  create_simulation_v2_simulations_post: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody: {
      content: {
        'application/json': components['schemas']['SimulationCreateRequest'];
      };
    };
    responses: {
      /** @description Successful Response */
      201: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SimulationDetailResponse'];
        };
      };
      /** @description The body and query name different countries. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The policy or dynamic the simulation names is not stored in the country. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request body exceeds 16 KiB. */
      413: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema; the country has no economy calculations; the policy or dynamic sets parameters the running catalog version does not have (code missing_parameters, which names them; the policy is checked first); or the simulation service cannot run the simulation: its 422, or its 400 for a region or dataset it does not have. The message says which; for the simulation service's refusal, it gives the service's code, when it gave one, and its reason, but not its status. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2MissingParametersErrorResponse']
            | components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The simulation service may have created the simulation, but its answer does not say so. The answer was lost after the request may have reached it, or a proxy in front of it answered 502 or 504 in its place: the message says the service may have received the request, but its answer was lost. Or it failed (500), answered 503 in a shape the Public API cannot read or naming only another record, or answered a status the Public API does not expect, which its route may answer after writing rows: the message says it may have created the simulation, but failed, with its status and code but not its reason. Either message asks the caller to submit the simulation again, which creates a second simulation if the first request went through. Or it created the simulation, but its answer cannot be read. Or it created the simulation, but the simulation cannot be read back: the answer gives its simulation_id, to read with GET /v2/simulations/{simulation_id} rather than submitting it again. */
      502: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['CreatedSimulationUnreadableResponse'];
        };
      };
      /** @description The simulation service created nothing: it cannot be reached or is not configured; it answered a readable 503 naming no record, and the message gives its status and code; it answered a 400 for anything but a missing region, dynamic or region dataset (such as no worker for the PolicyEngine.py version API v1 is deployed with), and the message gives its code and reason; it answered 400 or 422 in a shape API v1 cannot read; or it answered 401, 403, 404, 405, 413 or 429, which are sent before its route runs. Or the v2 database, or the catalog the policy is checked against, cannot be read. Or the service created the simulation, then Modal refused the run's call and the service failed the run: its 503 named the simulation, with its status and code, and the answer gives its simulation_id. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json':
            | components['schemas']['V2ErrorResponse']
            | components['schemas']['UnavailableAfterSimulationCreatedResponse'];
        };
      };
    };
  };
  get_simulation_v2_simulations__simulation_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
      };
      header?: never;
      path: {
        simulation_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['SimulationDetailResponse'];
        };
      };
      /** @description No simulation of this country's model has this ID. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request does not match the schema. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The operation could not be completed. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database or the simulation service is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_countries_v2_countries_get: {
    parameters: {
      query?: never;
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['CountryListResponse'];
        };
      };
      /** @description The countries list supports GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The request has query parameters; the list takes none. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The countries query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The v2 database is not configured or cannot be reached. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_models_v2_tax_benefit_models_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_model_by_country_v2_tax_benefit_models_by_country__country_id__get: {
    parameters: {
      query?: {
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        country_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelSelectionResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The country in the path is not supported. Query parameters are checked first: an invalid one, including the PolicyEngine.py version, returns 422. */
      400: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_model_v2_tax_benefit_models__model_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        model_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_model_versions_v2_tax_benefit_model_versions_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelVersionPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_model_version_v2_tax_benefit_model_versions__version_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        version_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelVersionDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_variables_v2_variables_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Case-insensitive substring of the name, label or description */
        search?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataVariablePageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_variable_v2_variables__variable_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        variable_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataVariableDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_parameters_v2_parameters_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Case-insensitive substring of the name, label or description */
        search?: string | null;
        /** @description Keep only these exact parameter paths; repeat the key */
        name?: string[] | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_parameter_children_v2_parameters_children_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Path of the node whose direct children are listed; empty for the top level. A bracket schedule's brackets are its children. */
        parent_path?: string;
        /** @description List only the children a reform can change, sorted by label, with child counts that count only those */
        reform_changeable?: boolean;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterChildPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable, or the catalog version has no parameter tree (publication writes trees only for the versions it publishes and for the installed version with catalog format 2); the message then names the version. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_parameter_search_file_v2_parameters_search_file_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description The search file format the client reads. API v2 refuses a format it doesn't publish, so a client can put the format in the address it caches */
        format?: 2 | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description The catalog version's parameter search file, gzip-encoded when the request accepts gzip. */
      200: {
        headers: {
          /** @description Strong tag of this representation: the SHA-256 of the uncompressed JSON, with "-gzip" appended for the gzip-encoded one. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          /** @description gzip when the request accepts gzip; absent otherwise. */
          'Content-Encoding'?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterSearchFileContent'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable, or the catalog version has no parameter search file of the current format: only catalog format 2 versions that publication has published, or run with installed, since that format was added have one. The message then names the version. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_parameter_v2_parameters__parameter_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        parameter_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_parameter_values_v2_parameter_values_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        parameter_id?: string | null;
        /** @description Keep only these exact parameter paths' values; repeat the key */
        parameter_name?: string[] | null;
        /** @description Keep only the values in effect today (UTC) */
        current?: boolean;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterValuePageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_parameter_value_v2_parameter_values__value_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        value_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataParameterValueDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_dynamic_parameters_v2_dynamic_parameters_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Case-insensitive substring of the name, label or description */
        search?: string | null;
        /** @description Keep only these exact parameter paths; repeat the key */
        name?: string[] | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDynamicParameterPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_dynamic_parameter_children_v2_dynamic_parameters_children_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Path of the node whose direct children are listed; empty for the top level. A bracket schedule's brackets are its children. */
        parent_path?: string;
        /** @description List only the children a dynamic may set (a dynamic parameter whose economy or household flag is true, and every node above one), sorted by label, with child counts that count only those */
        settable?: boolean;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDynamicParameterChildPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_dynamic_parameter_v2_dynamic_parameters__parameter_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        parameter_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDynamicParameterDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_dynamic_parameter_values_v2_dynamic_parameter_values_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        parameter_id?: string | null;
        /** @description Keep only these exact parameter paths' values; repeat the key */
        parameter_name?: string[] | null;
        /** @description Keep only the values in effect today (UTC) */
        current?: boolean;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDynamicParameterValuePageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_dynamic_parameter_value_v2_dynamic_parameter_values__value_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        value_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDynamicParameterValueDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_datasets_v2_datasets_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDatasetPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_dataset_v2_datasets__dataset_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        dataset_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataDatasetDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  list_regions_v2_regions_get: {
    parameters: {
      query: {
        /** @description Zero-based result offset */
        offset?: number;
        /** @description Maximum number of returned resources */
        limit?: number;
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Keep only regions of this type */
        region_type?: components['schemas']['MetadataRegionType'] | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataRegionPageResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_region_by_code_v2_regions_by_code__region_code__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        region_code: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataRegionDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_region_v2_regions__region_id__get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path: {
        region_id: string;
      };
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataRegionDetailResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_economy_options_v2_economy_options_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataEconomyOptionsResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_model_catalog_v2_model_catalog_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataModelCatalogResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_catalog_variables_v2_model_catalog_variables_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataCatalogVariablesResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_catalog_parameters_v2_model_catalog_parameters_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
        /** @description Exact parameter paths; repeat the key for each one */
        name: string[];
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataCatalogParametersResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
  get_catalog_dynamic_parameters_v2_model_catalog_dynamic_parameters_get: {
    parameters: {
      query: {
        /** @description Supported PolicyEngine country ID */
        country_id: 'us' | 'uk';
        policyengine_version?: string | null;
      };
      header?: never;
      path?: never;
      cookie?: never;
    };
    requestBody?: never;
    responses: {
      /** @description Successful Response */
      200: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['MetadataCatalogDynamicParametersResponse'];
        };
      };
      /** @description Not modified: If-None-Match names the current ETag. No body is sent. */
      304: {
        headers: {
          /** @description Strong validator: a hash of the uncompressed response body, so a gzip-encoded response carries the same tag. */
          ETag?: string;
          /** @description public, with max-age 86400 when the request names policyengine_version and 300 otherwise; current parameter values expire at the next UTC midnight. */
          'Cache-Control'?: string;
          /** @description Origin, Accept-Encoding: caches keep responses apart by origin and by compression; a 304 carries the same value. */
          Vary?: string;
          [name: string]: unknown;
        };
        content?: never;
      };
      /** @description The requested catalog resource is absent. A catalog version other than the running one that catalog publication pruned (it removed the version's current-law parameter values, parameter tree and parameter search file, which return when that PolicyEngine.py version is installed again) also returns 404, with Cache-Control: no-store and a message naming the country and version. */
      404: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The dormant v2 metadata resources support GET only. */
      405: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The query parameters do not match the resource schema, for example an unknown parameter or a malformed PolicyEngine.py version. */
      422: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The resource query failed internally. */
      500: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
      /** @description The initialized v2 catalog is unavailable. If catalog pruning removed the data of the running PolicyEngine.py version, which a request without policyengine_version selects, it also returns 503, with Cache-Control: no-store and a message naming the country and version. */
      503: {
        headers: {
          [name: string]: unknown;
        };
        content: {
          'application/json': components['schemas']['V2ErrorResponse'];
        };
      };
    };
  };
}
