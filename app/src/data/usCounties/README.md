# US counties

The counties of each US state, for the household builder's county choice. With local poverty thresholds chosen (the "Supplemental Poverty Measure (SPM) geography" choice, under "Advanced features"), the builder's County list holds the counties of the household's state by name, or, with no State chosen, every county named with its state ("Los Angeles County, California"). It writes the chosen county's five-digit FIPS code to the household's `county_fips`, and the county's state to `state_name` when none was chosen. `libs/usCounties.ts` reads these files, and holds the states' full names (`US_STATE_NAMES`). American Samoa (AS) and the U.S. Minor Outlying Islands (UM) are left out of the list of every county, because the model's State input has no value for them.

| File | What it holds |
|---|---|
| `counties_2020.json` | Each state's counties, keyed by the state's two-letter code (the household's `state_name`), as `[FIPS code, name]` pairs in alphabetical order of name: 3,235 counties and county equivalents under 57 codes (the 50 states, the District of Columbia, and AS, GU, MP, PR, UM and VI). Loaded only when a county list is first shown. |
| `state_fips_2020.json` | Each state's two-digit FIPS code, the first two digits of its counties' codes. The builder's readiness check reads it to tell whether a household's county is in its state. |

## Source

policyengine-us's `policyengine_us/data/county_fips_2020.csv.gz` (columns `state`, `county_name`, `county_fips`), the 2020 county list that the model's `county_fips` input uses. The files here were built from policyengine-us 2.180.7; the source file is the same in every release from 1.764.6 to 2.180.7.

The list is wider than the counties that have local SPM thresholds. API v1 assigns a county to its SPM area with spm-calculator, whose county assignments (version 1.0.0) cover only the counties of the 50 states and the District of Columbia. It refuses a county in a territory (for example Puerto Rico, `72xxx`) with `SPM_GEOGRAPHY_UNAVAILABLE`, though this list offers one.

## Updating

1. Install the policyengine-us release to read from, and find its file: `python3 -c "import pathlib, policyengine_us; print(pathlib.Path(policyengine_us.__file__).parent / 'data' / 'county_fips_2020.csv.gz')"`.
2. From the repository root, run `python3 app/scripts/build-us-counties.py <that path>`. It checks every row (a two-letter state code, a five-digit FIPS code used once, a name, and one two-digit prefix for each state) and writes nothing if one fails.
3. Update the release and the counts above.
4. Run `bun run vitest -- src/tests/unit/libs/usCounties.test.ts -t "given the county files"` from `app/`.
