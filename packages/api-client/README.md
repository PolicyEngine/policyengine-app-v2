# @policyengine/api-client

A browser client for www.policyengine.org's dashboard API. PolicyEngine dashboards use it instead of calling API v1 (api.policyengine.org) directly. The website's server sends PolicyEngine's credential, so a dashboard needs none.

It has no dependencies and uses the browser's `fetch`.

## Install

```bash
npm install @policyengine/api-client
```

## Use

```ts
import { createPolicyEngineApiClient } from "@policyengine/api-client";

const policyengine = createPolicyEngineApiClient();

// A household under current law, or under parameter changes.
const household = await policyengine.calculateHousehold({
  country: "us",
  household: {
    people: { you: { age: { 2026: 40 }, employment_income: { 2026: 50000 } } },
    households: { your_household: { members: ["you"] } },
  },
  policy: {
    "gov.irs.credits.ctc.amount.base[0].amount": {
      "2026-01-01.2100-12-31": 3000,
    },
  },
});

// Compare parameter changes with current law across a state's economy.
// compareEconomy starts the comparison, then reads it until it is ready,
// which can take several minutes.
const impact = await policyengine.compareEconomy(
  {
    country: "us",
    region: "state/mo",
    year: 2027,
    reform: {
      "gov.states.mo.tax.income.rates[1].rate": {
        "2027-01-01.2100-12-31": 0.04,
      },
    },
  },
  { onProgress: (answer) => console.log(answer.status) },
);

// What is in one folder of parameters, then one parameter's values.
const credits = await policyengine.getParameterChildren(
  "us",
  "gov.irs.credits",
);
const { parameters } = await policyengine.getParameters("us", [
  "gov.irs.credits.ctc.amount.base[0].amount",
]);

// The versions PolicyEngine runs for the UK now:
// {version, policyengine_version}.
const versions = await policyengine.getMetadata("uk");
```

A comparison's `reform`, and its optional `baseline`, map each parameter to its values, each keyed by a start and an end date joined by a dot, as `calculateHousehold`'s `policy` does. Leave `baseline` out to compare with current law. `reform` must change at least one parameter. A value may be any JSON value; an infinite one is the text `"Infinity"` or `"-Infinity"`, since JSON has no infinite number. A parameter that only a dynamic sets, such as a labour supply elasticity, is refused. A comparison may name up to 500 parameters, in its reform and baseline together, and each name up to 512 characters. `region` is API v2's code for the region: `"us"` or `"uk"` for the whole country, or a part of it such as `"state/mo"`. `year` is a four-digit year.

## Operations

| Method | Dashboard API route | Resolves with |
| --- | --- | --- |
| `calculateHousehold({country, household, policy?})` | `POST /api/household/calculate` | The calculated household (`result`) |
| `compareEconomy({country, region, year, reform, baseline?}, {intervalMilliseconds?, timeoutMilliseconds?, onProgress?, signal?})` | `POST /api/economy/compare` once, then `GET /api/economy/compare?country=&report=&run=` until the comparison is ready | The comparison's `result`, API v2's economy result |
| `getMetadata(country)` | `GET /api/metadata/{country}` | The versions PolicyEngine runs for the country now (`result`): `{version, policyengine_version}`, the country package's version, such as policyengine-us's, and the `policyengine` Python package's |
| `getVariables(country)` | `GET /api/metadata/v2/model-catalog/variables` | Every variable (`result`, a `CatalogVariables`) |
| `getParameterChildren(country, parentPath)` | `GET /api/metadata/v2/parameters/children`, once for each 500 children | What is directly in one folder: a list of `CatalogParameterChild` |
| `getParameters(country, names)` | `GET /api/metadata/v2/model-catalog/parameters` | The named parameters with their values, and the names it has no parameter for (`result`, a `CatalogParameters`) |
| `getDynamicParameters(country)` | `GET /api/metadata/v2/model-catalog/dynamic-parameters` | Every dynamic parameter with its values, and the label and description of each folder above them (`result`, a `CatalogDynamicParameters`) |
| `getParameterSearchFile(country)` | `GET /api/metadata/v2/parameters/search-file` | The file itself, a `ParameterSearchFile` |

`country` is `"us"` or `"uk"`. Every method's last argument is its options, such as `{signal}`.

`calculateHousehold`, `compareEconomy` and `getMetadata` take the result's type, for example `calculateHousehold<MyHousehold>(…)` or `compareEconomy<MyImpact>(…)`. The type is not checked at run time. Without one, the result is `unknown`. The last five methods have types of their own, which this package exports.

## Variables and parameters

The last five methods each read one part of a country's model. The dashboard API passes API v2's answer on as it is, for the version of PolicyEngine that API v1 runs, and browsers keep each answer for an hour. Load a part only when the page shows it:

- **Parameters: one folder at a time.** `getParameterChildren(country, "gov")` gives the folders and parameters directly in `gov`, without values. Read the next folder when a visitor opens it. A child's `type` is `"node"` for a folder and `"parameter"` for a parameter. A bracket schedule is a folder whose children are its brackets. A folder's `child_count` is how many items are directly in it, and its `logical_parameter_count` how many logical parameters it holds, as the model explorer's folder cards count them. A bracket schedule, or a parameter broken down by household size or by region, is one logical parameter. A folder counts those whose path is the folder itself or below it, and a folder that holds only parts of one logical parameter above it, such as one region of a breakdown, counts 1.
- **Values: only for the parameters shown.** `getParameters(country, names)` takes 1 to 100 names, such as `gov.irs.credits.ctc.amount.base[0].amount`. With none or more than 100 it throws, so split a longer list. A name that the model no longer has comes back in `missing_names`.
- **Search: only once a visitor searches.** `getParameterSearchFile(country)` lists the parameters under `gov`, without values. `parameters` holds the name, label, unit and description of each parameter that app v3 lets a reform change (one whose `economy` or `household` is true, apart from those under `gov.abolitions` and those whose name contains `taxsim` or `pycache`), `other_parameters` the name and label of the rest, and `nodes` the path and label of each folder that has a label. Most folders have none, so `nodes` isn't a list of every folder: take a folder's path from its parameters' names. For the US it is about 1 MB compressed and 24 MB unpacked, so don't load it with the page.
- **Dynamic parameters** are settings of the simulation itself, such as labour supply elasticities, rather than of a policy. `getDynamicParameters(country)` gives them all, with the label and description of each folder above them: `node_labels` and `node_descriptions` have the same paths as keys, and null where a folder has none. The other parameter reads leave them out, so `getParameters` gives a dynamic parameter's name back in `missing_names`.
- **Variables:** `getVariables(country)` gives them all. For the US that is about 0.6 MB compressed.

For up to an hour after API v1 moves to a newer version of PolicyEngine, some answers can still be of the older one. Every result has its `policyengine_version`, except the list from `getParameterChildren`, which is always of one version: if a large folder's requests answer for two, it throws, and works again within the hour.

`getMetadata` gives none of these: it gives only the versions, `{version, policyengine_version}`.

## Options

`createPolicyEngineApiClient({ baseUrl, fetch, unauthenticatedUserId })`:

- `baseUrl`: where the dashboard API is served. The default is https://www.policyengine.org, which works from a dashboard served on www.policyengine.org, from its own allowed host (see [Which pages may call it](#which-pages-may-call-it)), from its preview and from local development. Pass `""` to call the page's own origin.
- `fetch`: a `fetch` to use instead of the global one.
- `unauthenticatedUserId`: sent as `PolicyEngine-Unauthenticated-User`, for pages that keep one.

Every method takes a `signal` to cancel the request (or the polling).

## Polling

`compareEconomy` starts the comparison with one `POST /api/economy/compare`, whose answer, HTTP 201, names the comparison's report and run: `{report, run}`. It then reads `GET /api/economy/compare?country=&report=&run=` every 5 seconds by default, and gives up 30 minutes after the call with `EconomyComparisonTimeoutError`. No wait runs past that deadline: the last one is shortened so that polling reads once more at the deadline.

The start is sent once and never again, because it can create records. Any answer to it but 201 with both IDs throws at once, a 429 or a gateway failure included. The dashboard API answers a start within about 110 seconds, or with 504. Asking again for the same comparison gives the same report. API v2 names the run: an existing run of the same comparison where its simulation service finds one, and otherwise a new run, as after a run that failed.

While reading:

- A rate-limited read (429) waits the number of seconds in `Retry-After`; only decimal digits count, and a date or anything else is ignored. Without one, it waits 60 seconds (`RATE_LIMIT_WAIT_MILLISECONDS`), the length of the rate limit's window. It waits at least a second, or one interval if that is longer, unless the deadline comes sooner. On a page that can read the 429 (see [Rate limits](#rate-limits)), rate-limited reads never end polling by themselves; the deadline still applies.
- A brief gateway failure (502, 503 or 504) waits the seconds in `Retry-After`, or one interval without it. The fourth gateway failure since the last answer ends polling.

`intervalMilliseconds` must be a finite number, 0 or more. `timeoutMilliseconds` must be a number, 0 or more, or `Infinity`. Any other value, including one that is not a number, rejects with `RangeError` before the comparison starts.

Keep the interval at a few seconds: the dashboard API allows 120 comparison requests a minute from one address, starts and reads together.

A comparison that failed is answered with HTTP 200, `status: "error"` and the calculation's error message. `compareEconomy` throws it at once rather than reading again: a read never starts a calculation, so it would give the same answer. Calling `compareEconomy` again starts a new calculation.

To read a comparison once, as a script may, send `GET /api/economy/compare?country=&report=&run=` with the IDs from the start's answer. Its answer is `{status: "computing" | "ok" | "error", message, result}`.

## Errors

Every failure throws `PolicyEngineApiError`, with:

- `status`: the HTTP status, or `null` when no answer arrived;
- `message`: the dashboard API's message;
- `body`: the parsed answer;
- `retryAfterSeconds`: from `Retry-After`, when the answer had one.

A comparison that ends in `"error"` throws it with `status` 200, the answer as `body`, the answer's `message`, and `retryAfterSeconds` `null`. An abort rejects with the abort's reason, also when the answer is still arriving. A connection that drops mid-answer throws with `status` `null`.

## Rate limits

www.policyengine.org's firewall limits the requests from each IP address, counted in fixed 60-second windows:

| Requests | Allowed a minute |
| --- | --- |
| `calculateHousehold` | 30 |
| `compareEconomy`'s start and each read it makes | 120 |
| `getMetadata` and the five catalog functions, together | 300 |

The five catalog functions are `getVariables`, `getParameterChildren`, `getParameters`, `getDynamicParameters` and `getParameterSearchFile`. `getParameterChildren` makes one request for each 500 children of the folder.

Everyone behind one address, such as an office network, shares these limits. Each Vercel region counts separately.

Over a limit, the firewall itself answers 429 with the text "Too Many Requests" and no `Retry-After`. The error therefore has `status` 429, `retryAfterSeconds` `null`, `body` `null`, and the message "The dashboard API answered HTTP 429.". Requests are accepted again when the window ends, within 60 seconds. `compareEconomy`'s reads wait that out; its start, and the other methods, throw the 429.

That answer has no CORS headers. A page on www.policyengine.org reads it as above. A page on another origin cannot read it: the browser reports a network failure, so `status` is `null`, and `compareEconomy` stops at once with that error. Other origins include `http://localhost` in development, a preview, or a dashboard's own `*.vercel.app` host.

## Which pages may call it

The dashboard API answers browser requests from www.policyengine.org itself, from `http://localhost` and `http://127.0.0.1` on any port, from the PolicyEngine team's Vercel previews (`*-policy-engine.vercel.app`), from the dashboards' own `*.vercel.app` hosts that www.policyengine.org serves, and from the exact hosts of a few other PolicyEngine dashboards, listed in `website/src/lib/dashboardApi/cors.ts` in [PolicyEngine/policyengine-app-v2](https://github.com/PolicyEngine/policyengine-app-v2). It refuses other sites' pages with 403.

## Releases

This package is versioned and released on its own, the same way as PolicyEngine's other packages. It has its own `changelog.d`, `towncrier.toml`, `CHANGELOG.md` and version, separate from the rest of this repository. Merging a change to `main` with a changelog fragment releases a new version. Nobody needs to start anything, and nobody edits `version` by hand.

Every PR that changes anything in this folder needs a fragment, including changes to tests and tooling. PRs that change nothing here don't. The "API client changelog fragment" check enforces this. Add a file named `changelog.d/<name>.<type>.md` containing a sentence for the changelog:

| Type       | Use it for                               | Version raise |
| ---------- | ---------------------------------------- | ------------- |
| `breaking` | a change existing callers must adapt to  | major         |
| `added`    | new functionality                        | minor         |
| `removed`  | functionality taken away                 | minor         |
| `changed`  | a change to existing behaviour           | patch         |
| `fixed`    | a bug fix                                | patch         |

If a release holds several fragments, the largest raise applies once. The first `breaking` fragment takes the package from 0.x to 1.0.0.

The "Publish @policyengine/api-client" workflow (`.github/workflows/publish-api-client.yaml`) runs on each push to `main`. When it finds fragments, it raises `version` in `package.json`, moves the fragments into `CHANGELOG.md` and pushes that commit to `main` as "Update @policyengine/api-client". The push starts the workflow again, and that run tests, builds and publishes the new version. It uses npm trusted publishing, so no npm token is stored, and the versions it publishes carry provenance. It publishes directly with `npm publish`, not `npm stage publish`, so a version is public as soon as the run finishes, with no approval step on npm.

To push to `main`, the workflow uses a token for the organisation's `policyengine` GitHub App, from the organisation secrets `APP_ID` and `APP_PRIVATE_KEY`. The App must stay on the bypass list of the `protect-master` ruleset.

If a release fails, fix the cause if it needs fixing, then run the workflow on `main` (Actions → "Publish @policyengine/api-client" → Run workflow). It releases any fragments still waiting and publishes the version in `package.json` if npm doesn't have it.

0.1.0 was published by hand by an owner of the `@policyengine` npm scope, from a tarball packed on `main`, because npm lets a package trust a workflow only once the package exists. npm also lists a `0.0.0-stage` version, a placeholder its registry created during that publish. `latest` points to 0.1.0, so installs don't get the placeholder.

### Setting up the workflow's publishing

This is done once, in this order, by a repository admin and an owner of the `@policyengine` npm scope:

1. **Set up the environment.** In the repository's Settings → Environments, open `npm-publish`, or create it if it isn't listed. Under "Deployment branches and tags", choose "Selected branches and tags" and make the branch `main` its only entry. Do this first. A workflow run that names a missing environment creates it with no restrictions, so `npm-publish` may already exist without a branch rule.
2. **Add the trusted publisher.** On npmjs.com, open the package's Settings → Trusted Publisher and choose GitHub Actions. The names are case-sensitive:
   - organization or user: `PolicyEngine`;
   - repository: `policyengine-app-v2`;
   - workflow filename: `publish-api-client.yaml`;
   - environment: `npm-publish`;
   - allowed actions: allow direct `npm publish` as well as `npm stage publish`, which npm always allows. npm refuses the workflow's `npm publish` without this.

   A package can have several trusted publishers, and npm accepts a token that matches any one of them. If others are listed, remove each one that doesn't name the environment `npm-publish`.
3. **Release a version within 2 days.** npm expires a new trusted publisher that hasn't completed a publish within 2 days. Merge a PR with a changelog fragment, then check that npm shows the new version with a provenance record. If the 2 days pass first, npm marks the trusted publisher expired and it can't be edited: delete it, add it again as in step 2, and release again.
4. **Optionally, disallow tokens.** Under the package's Publishing access, choose "Require two-factor authentication and disallow tokens". This stops publishing with npm access tokens. The package's maintainers on npm can still publish by hand with two-factor authentication.

npm accepts the workflow's OIDC token only when its repository, workflow file and environment match the trusted publisher, and the repository also matches `repository.url` in `package.json`. The workflow's own `main`-only conditions are in the workflow file, which a copy on another branch could leave out. The environment's branch rule is what stops such a copy from getting a token that names `npm-publish`. GitHub's documentation doesn't say whether its "Allow administrators to bypass configured protection rules" setting lets admins skip that branch rule.

## Licence

MIT. See [LICENSE](LICENSE).
