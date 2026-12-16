# US counties

The counties of each US state, for the household builder's county choice. With local poverty thresholds chosen (the "Supplemental Poverty Measure (SPM) geography" choice, under "Advanced features"), the builder lists the counties of the household's state by name, and writes the chosen county's five-digit FIPS code to the household's `county_fips`. `libs/usCounties.ts` reads these files.

| File | What it holds |
|---|---|
| `counties_2020.json` | Each state's counties, keyed by the state's two-letter code (the household's `state_name`), as `[FIPS code, name]` pairs in alphabetical order of name: 3,235 counties and county equivalents under 57 codes (the 50 states, the District of Columbia, and AS, GU, MP, PR, UM and VI). Loaded only when a county list is first shown. |
| `state_fips_2020.json` | Each state's two-digit FIPS code, the first two digits of its counties' codes. The builder's readiness check reads it to tell whether a household's county is in its state. |

## Source

policyengine-us's `policyengine_us/data/county_fips_2020.csv.gz` (columns `state`, `county_name`, `county_fips`), the 2020 county list that the model's `county_fips` input and its local SPM thresholds use. The files here were built from policyengine-us 2.180.7; the source file is the same in every release from 1.764.6 to 2.180.7.

## Updating

1. Install the policyengine-us release to read from, and find its file: `python3 -c "import pathlib, policyengine_us; print(pathlib.Path(policyengine_us.__file__).parent / 'data' / 'county_fips_2020.csv.gz')"`.
2. From the repository root, run `python3 app/scripts/build-us-counties.py <that path>`. It checks every row (a two-letter state code, a five-digit FIPS code used once, a name, and one two-digit prefix for each state) and writes nothing if one fails.
3. Update the release and the counts above.
4. Run `bun run vitest -- src/tests/unit/libs/usCounties.test.ts -t "given the county files"` from `app/`.
