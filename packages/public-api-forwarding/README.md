# @policyengine/public-api-forwarding

Server-side code that sends requests to the PolicyEngine Public API (api.policyengine.org) for the website's and the calculator's route handlers. It is a private workspace package; it is not published.

Its users are the website's dashboard API (`website/src/app/api/`), the calculator's own route, `/api/policyengine/{Public API path}` in `calculator-app`, whose allow list is `app/src/libs/publicApiRoute/allowList.ts`, the calculator's US ask route, which reads `/us/metadata` with `fetchFromServer`, the calculator's page for a published report (`/{country}/research/{slug}`), which reads `/v2/published-reports` with `fetchFromServer`, the calculator's report page (`/{country}/report/{user-report association ID}`) and its charts' pictures (`/{country}/chart-picture/…`, drawn from the page at `/{country}/chart-picture-page/…`), which read `/v2/shared-reports`, `/v2/reports` and `/v2/variables` with `fetchFromServer`, and the website's research pages (`/{country}/research`) and sitemap, which read the list of published reports, `GET /v2/published-reports`, with `fetchFromServer`. The calculator's two routes share one forwarder, in `calculator-app/src/app/api/calculatorPublicApi.ts`.

The calculator's pages reach the Public API only through its route (`BASE_URL` in `app/src/constants.ts`), and dashboards are to use the website's API. The routes send PolicyEngine's own server credential. Each route keeps its own allow list of operations; this package only forwards a request the route has already checked.

## What it does

`createPublicApiForwarder()` returns a `forward(request, options)` function that:

- **Chooses the Public API** from `POLICYENGINE_API_URL`. A production deployment without it uses https://api.policyengine.org. Every other deployment without it, or with it naming https://api.policyengine.org, answers 503, so a preview never reaches the production Public API by omission or by a variable saved for every environment.
- **Adds the server credential** when the four `POLICYENGINE_API_AUTH0_*` variables are set: an Auth0 client-credentials access token in `Authorization: Bearer`. With none of them set it forwards without a credential; with only some set it answers 503.
- **Caches the token** until five minutes before it expires (or halfway through the life of a token shorter than ten minutes): in the function instance's memory, then in Vercel Runtime Cache (one copy per region, kept apart for previews and production), shared by the deployment's instances. Requests that arrive while a token is being fetched wait for that one request. Auth0 counts issued machine-to-machine tokens per tenant per month, so tokens are never fetched per request.
- **Sends the body as it is given**: JSON text, sent as `application/json`, or `{ bytes, contentType }`, sent byte for byte with that `Content-Type`, as for a published report's picture.
- **Sends only these headers**, built from nothing rather than copied: `Accept`, `Content-Type` for a body, `User-Agent` (the caller's name), `X-Forwarded-For` (the browser's address, from Vercel's `x-real-ip`), `PolicyEngine-Unauthenticated-User` when the browser sent it, `If-None-Match` and `If-Modified-Since` for reads, `PolicyEngine-Dashboard` when the route gives a `dashboardName` (see below), and the user's token:
  - with a server credential, the browser's `Authorization` moves to `PolicyEngine-User-Authorization`;
  - without one, it stays in `Authorization`, as on a direct browser call.

  Cookies, `Origin`, `Referer` and any `PolicyEngine-User-Authorization` the browser sends are dropped.
- **Streams the answer back** with an allow list of response headers (`Content-Type`, `ETag`, `Last-Modified`, `Retry-After`, `WWW-Authenticate`, `X-Content-Type-Options`, `Content-Security-Policy` and the Public API's request IDs). The two security headers are passed on for every answer; API v2 sends them with a published report's picture, so that a browser uses its bytes only as an image of its stated type, never as a script or a page. `Content-Encoding` and `Content-Length` are dropped, because `fetch` has already decompressed the body. Streaming matters because Vercel caps a buffered function answer at 4.5 MB.
- **Sends a gzip file when the route asks** (`gzipBodyAsFile: true`, a Node.js runtime only): a GET or HEAD without a body asks API v2 for gzip, whatever the browser accepts, and reads the answer with Node's own HTTP client, which, unlike `fetch`, doesn't decompress it. A successful answer's gzip bytes go to the browser unchanged as a file, `Content-Type: application/gzip` with no `Content-Encoding`, and the browser decompresses them itself; a successful answer that isn't gzip gets 502. An error's gzip body is decompressed here, so the browser reads its JSON. This is for the parameter search file, 23.6 MB decoded and about 1 MB as gzip: Vercel's CDN keeps no answer over 10 MB, and Next.js removes `Content-Encoding` from every answer a route handler returns, so gzip bytes reach the browser only as a file.
- **Caches nothing it should not**: the route's `cacheControl` applies only to 2xx and 304 answers; every other answer is `no-store`, and so is every answer when the route gives none.
- **Lets Vercel's CDN keep an answer on its own rule**: the route's optional `vercelCdnCacheControl` becomes the `Vercel-CDN-Cache-Control` header of 2xx and 304 answers, and no other answer has that header. Vercel's CDN reads it in place of `Cache-Control` and doesn't pass it on, so the browser sees only `cacheControl`. The calculator's route uses it to let the browser keep a catalog answer that names its .py version for a day, while Vercel's CDN keeps it for an hour.
- **Maps failures to JSON** in the Public API's own error shape, `{"status": "error", "message": ..., "result": null}`, marked with `X-PolicyEngine-Route-Error: true` (`ROUTE_ERROR_HEADER`) so a same-origin caller, such as the calculator's pages, can tell them from the Public API's own errors, such as its 502 for a failed calculation. A cross-origin caller sees the header only if the route's CORS policy exposes it, and the website's dashboard API doesn't:

  | Failure | Status |
  | --- | --- |
  | A path outside the letters, digits and `-_.~` segments a route may name | 404 |
  | `POLICYENGINE_API_URL` missing outside production, or a partial credential | 503 |
  | Auth0 refuses or does not answer the token request | 502 |
  | The Public API cannot be reached | 502 |
  | The Public API answers with a redirect (never followed: it would carry the credential) | 502 |
  | No response headers within the route's timeout | 504 |
  | A non-JSON error from in front of the Public API, such as the load balancer's 429 | same status, JSON body |

  JSON errors from the Public API itself pass through unchanged.

The same object's `fetchFromServer(request, options)` is for the server's own requests, not a browser's. It uses the same settings, token cache and path check. It sends only `Accept`, `User-Agent`, `Content-Type` for a body, `PolicyEngine-Dashboard` for a `dashboardName`, and the server token, and never follows redirects. It passes Next.js's `next` cache options through, gives up after 30 seconds by default, and resolves with the Public API's response as it is, whatever its status. When the request cannot be sent, because the settings are missing, the token cannot be obtained, the path is refused, the Public API cannot be reached or it does not answer in time, it throws `PublicApiUnavailableError` with the status a route would answer with.

The website's `withPublicApiCredential(fetch)` wraps a `fetch` so that requests to https://api.policyengine.org go through `fetchFromServer()`, and requests to other hosts pass unchanged. `/api/deployments` uses it for the Public API's version reports.

`checkOrigin()`, `corsResponseHeaders()` and `preflightResponse()` apply a route's CORS rules. A request whose `Origin` is neither the route's own site nor allowed gets 403 and is never forwarded: CORS alone only stops another site's page from reading the answer, not the request from running. So does a browser request with no `Origin` whose `Sec-Fetch-Site` is `cross-site` or `same-site`, which is how browsers send another site's `<img>`, `<script>` or no-cors GET. Requests without either header, such as from servers, are let through; rate limits hold those back. So are no-Origin GETs from browsers that send no `Sec-Fetch-Site`, such as Safari before 16.4.

The Auth0 token request never follows a redirect, which would re-send the client secret.

`isJsonMediaType()` is the JSON content-type check the package and its routes share: `application/json` or any `application/...+json` type.

A note on names: the rest of this README calls the `policyengine-api` service "the Public API". The next three paragraphs and the "Household calculations" section call it API v1, its name in PolicyEngine's other repositories, and call its `/v2/` routes, which household calculations use, together with the simulation service behind them, API v2.

`dashboardName`, an option of both functions, is the dashboard a request came from. API v1 records it with the request, and its daily error report uses it to find a dashboard whose calls are refused. The website's dashboard API matches the page's address (`Referer`, or else `Origin`) against its own lists in `website/src/lib/dashboardApi/dashboardName.ts` and gives only the matching name, such as `keep-your-pay-act`. Every other page, local development and previews included, has no name. The page's address itself is never sent.

`fetchFromServer()` also takes a `signal`. When it aborts, the request stops and `fetchFromServer()` rejects with the signal's reason at once, also while the server credential is being fetched; that token request goes on, since other requests may be waiting on it.

Its `PublicApiUnavailableError` names why API v1 cannot be called in `reason`: `unknown_route`, `not_configured` or `credential_unavailable`, found before anything is sent; or `unreachable`, `timed_out` or `answer_lost` (API v1 answered, but the answer was lost while it arrived). `requestMayHaveArrived` is `false` for the first three and `true` for the others: API v1 may have received the request. Fetch doesn't say whether anything was sent, so it is `true` even for a connection refused before sending.

## Household calculations

`createHouseholdCalculator({ forwarder })` returns `calculateHousehold(request, options)`, which calculates a household on API v2 without storing it. It is for server code that used to send API v1's synchronous `POST /{country}/calculate`, and takes the same household and policy:

```ts
import { createHouseholdCalculator } from "@policyengine/public-api-forwarding";

const calculator = createHouseholdCalculator({ forwarder: websitePublicApi });
const calculated = await calculator.calculateHousehold(
  {
    country: "us",
    household: situation, // /calculate's situation; its axes are sent separately
    policy: {
      "gov.irs.credits.ctc.amount.base[0].amount": {
        "2026-01-01.2100-12-31": 3000,
      },
    },
  },
  { signal: request.signal },
);
calculated.household; // what /calculate answered as `result`
```

What it does, through `fetchFromServer()`:

1. Submits `{country_id, year, household, policy?, axes?, add_missing_variables?, spm?}` to `POST /v2/household-calculations`. API v2 takes one `year` and plain values, so the helper works out the year from the situation's period keys (see below). `household` is the situation without its `axes`, which go in the request's own `axes` field; the caller's object is not changed. API v2 keeps the calculation as a household job only: no stored household, policy or user association.
2. Reads `GET /v2/household-calculations/{calculation_id}` until the calculation succeeds or fails: 1 second after the submission is accepted, then every second until 10 seconds after it, when a warm calculation has usually finished, then every 2 seconds. When the submission's answer already says `succeeded` or `failed`, which the simulation service answers for a job that finished before it could confirm the call, it reads the calculation at once.
3. Gives up 10 minutes after the call starts, or after `timeLimitMilliseconds`: a number, 0 or more, or `Infinity`; anything else rejects with `RangeError` before submitting. No wait runs past that deadline; the last read happens at it, and an accepted calculation is read at least once, even with a limit of 0.

The submission's timeout is the time left before the deadline, and at least 30 seconds: it may wait for a `policyengine-api` instance to start, which takes minutes after the service has scaled to zero, and timing it out sooner would leave a job that may exist. In practice it can't take longer than 300 seconds, after which Node's `fetch` stops waiting for the answer's headers and the Cloud Run service that runs `policyengine-api` ends the request; either way the submission is not sent again. Each read takes at most 30 seconds. A request's timeout starts once the server credential is in hand, which takes up to 10 seconds when a new token is needed. So a call can end up to about 80 seconds after the deadline (a submission started just before it, then the read it is owed); with the 10-minute default, a call ends within about 11.5 minutes, inside the website route's 800-second limit.

The year and the values sent, from `/calculate`'s period-keyed situation:

- A value keyed by one year (`"age": {"2026": 40}`) or by the eternity period (`{"ETERNITY": "NY"}` or `{"eternity": "NY"}`, policyengine-core's two spellings) is sent as the plain value (`"age": 40`).
- A value keyed by months (`{"2026-01": 4000, "2026-02": 4000}`) is sent unchanged; API v2 passes it on, so it is calculated per month as `/calculate` did.
- A plain value, and a list such as a group's `members`, is sent unchanged.
- An axis's `period`, when it is a year (`2026` or `"2026"`), names that year too, and is left out of the axis sent, as is a null period: API v2 takes an axis with no period as varying a value in the request's year, and refuses an axis whose period is anything else. A household whose `axes` is null sends `axes: []` (see below).
- The request's `year` is the one year the keys and axis periods name (a month names its year). When none does, it is the current calendar year in UTC, which is what policyengine-core assumes for a value with no period. API v2 takes the years 1900 to 2200.
- These throw `HouseholdSituationError` before anything is sent:
  - values and axis periods naming several years (`path` is null);
  - a value keyed by any other period (a day, `year:2026:1`, `"Eternity"`, no period at all), by periods of different kinds together, by the eternity period twice, by a year outside 1900 to 2200, or by a period whose value isn't one plain value, that is a string, a finite number, a boolean or null (`path` names the value, such as `people.you.employment_income`);
  - a plain value that isn't one of those either (a BigInt, a function, a symbol, a number that isn't finite), which only a JavaScript caller can give;
  - an axis period that isn't such a year (`path` such as `axes[0][0].period`).

The calculated household comes back keyed by period, as from `/calculate`. `/calculate` answered with the caller's own household and calculated only values keyed by a period, while sim keys every plain value it is sent by the request's year (and, with axes, calculates them all). So the helper gives back a value the caller sent plain (`null` included) exactly as the caller gave it, and one keyed by the eternity period under that key with sim's calculated value (`"is_household_head": {"ETERNITY": true}` stays so; with axes, a list per axis point, as from `/calculate`). A value sim didn't key by the request's year alone is left as sim answered it. The result's `axes` are those sim kept, each with the caller's own `period` (sim writes the request's year into each axis it returns; a group it answers that matches none sent keeps that period): sim, like `/calculate`, drops an axis naming a deprecated variable, a group left empty, and `axes` altogether when nothing is left. A caller's `axes: null` is sent as an empty list, so the household is calculated as one with axes (each value a one-element list), as `/calculate` did, and comes back null.

It resolves with the calculated household, `warnings`, `spmConfig`, `spmProvenance`, the calculation ID and the versions it ran with. It throws:

- `HouseholdSituationError` when the situation can't be sent as one year and plain values (see above), before anything is sent.
- `HouseholdCalculationFailedError` when the calculation fails, with the household function's `code` (such as `invalid_inputs`), `inputErrors` and `spmError`. A null `code` means the function raised or was cancelled, and submitting again may succeed.
- `HouseholdCalculationTimeoutError` when the time limit passes, with the calculation ID and the last status read (the submission's status if no read succeeded).
- `RangeError` for a time limit that is not a number, 0 or more, or `Infinity`. A limit that isn't a whole number is fine: timeouts are rounded up to whole milliseconds.
- `HouseholdCalculationRefusedError` when API v2 refuses a request or its answer cannot be read, with the HTTP status, API v2's message and `code` (such as `missing_parameters`), the parsed body, `Retry-After` and the observability and request IDs.
- `PublicApiUnavailableError` when API v2 cannot be called.
- The signal's reason when the signal aborts.

Brief outages are retried until 90 seconds pass without a good answer:

- **Reads** are retried on 429, 502, 503 and 504, and on a `PublicApiUnavailableError` whose `reason` is `credential_unavailable`, `unreachable`, `timed_out` or `answer_lost`. A 429 or 503 with `Retry-After` waits that many seconds, or 2 seconds if that is longer; anything else waits 2 seconds. After the next good answer, reads follow step 2's schedule again.
- **The submission** is retried only when no job can exist: on API v2's own 503 (with its `{status: "error", message}` body), which it answers when no job of the submission will run, and when the credential cannot be obtained (`reason: "credential_unavailable"`), so the request was never sent. It is not retried on any other 503, such as Cloud Run's plain-text one when its connection to an instance fails; on a 502; or when fetch rejects or times out after the request was handed to it: in each case API v2 may have created the job, and submitting again would create a second one. Nor is it retried when the wait before it would reach the deadline, since the calculation could then not be read.
- Nothing else is retried, including 400, 401, 403, 404, 409, 413, 422 and 500.

How `calculated` differs from `/calculate`'s answer: there is no `{status, message, result}` envelope; `warnings` and `spm_provenance` are fields of the result, as `warnings` and `spmProvenance`; and inputs the model does not recognise come back as a failed calculation (`code: "invalid_inputs"`, `inputErrors`), thrown as `HouseholdCalculationFailedError`, not as a 400 with `errors`.

## Configuration

| Variable | Meaning |
| --- | --- |
| `POLICYENGINE_API_URL` | The Public API's base URL, https (or http on localhost). Required outside production. |
| `POLICYENGINE_API_AUTH0_DOMAIN` | Host of the Auth0 token endpoint. Tokens carry this host as their issuer, so it must be the issuer the Public API checks. |
| `POLICYENGINE_API_AUTH0_AUDIENCE` | The Auth0 API identifier the token is for. |
| `POLICYENGINE_API_AUTH0_CLIENT_ID` | The caller's own Auth0 machine-to-machine client. |
| `POLICYENGINE_API_AUTH0_CLIENT_SECRET` | That client's secret. Read on the server only; never put it in a `NEXT_PUBLIC_*` or `VITE_*` variable. |

Production deployments use the production Public API and a production Auth0 client. Preview and development deployments use the Public API's staging service and a staging client. For local work, `vercel env pull` writes the development values.

## Tests

```bash
cd packages/public-api-forwarding && bun run test
```
