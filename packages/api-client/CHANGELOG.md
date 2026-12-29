# Changelog

Changes to `@policyengine/api-client`, newest first. Versions before 0.1.2 are not listed.

<!-- towncrier release notes start -->

## [0.4.0] - 2026-12-29

### Added

- `getDynamicParameters` gives each folder's description in `node_descriptions`.


## [0.3.1] - 2026-12-23

### Changed

- `getMetadata` resolves with only the versions PolicyEngine runs for the country, `{version, policyengine_version}`: the website's `GET /api/metadata/{country}` now reads them from API v2 and no longer gives variables or parameters. Read those with `getVariables`, `getParameterChildren`, `getParameters`, `getDynamicParameters` and `getParameterSearchFile`.


## [0.3.0] - 2026-12-23

### Changed

- `compareEconomy` takes the reform's parameter values, with an optional baseline, a region and a year, and compares them through API v2: it starts the comparison once with `POST /api/economy/compare`, then reads it with `GET /api/economy/compare?country=&report=&run=`. A comparison that failed throws `PolicyEngineApiError` with `status` 200 and the calculation's error message.

### Removed

- `createPolicy`, `getEconomyComparison` and the `PolicyCreationRequest` type: `compareEconomy` now takes the reform itself, and a script reads one comparison with `GET /api/economy/compare?country=&report=&run=`.


## [0.2.0] - 2026-12-22

### Added

- Read API v2's variables and parameters in parts: `getVariables`, `getParameterChildren` (one folder at a time), `getParameters` (up to 100 named parameters, with values), `getDynamicParameters` and `getParameterSearchFile`, each with exported types.


## [0.1.2] - 2026-11-18

### Changed

- Release this package automatically from changelog fragments, as PolicyEngine's other packages are released.
