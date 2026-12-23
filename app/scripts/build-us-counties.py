#!/usr/bin/env python3
"""Build the US county lists that the household builder's county choice reads.

Reads policyengine-us's `policyengine_us/data/county_fips_2020.csv.gz` (one
row per county: its state's two-letter code, its name and its five-digit FIPS
code) and writes two files to app/src/data/usCounties/:

- counties_2020.json: each state's counties, as [FIPS code, name] pairs,
  in alphabetical order of name.
- state_fips_2020.json: each state's two-digit FIPS code, the first two
  digits of each of its counties' codes.

It checks every row first, and writes nothing if one fails: a state code of
two capital letters, a five-digit FIPS code used once, a name, and one
two-digit prefix for each state (and one state for each prefix). It uses only
the Python standard library.

Usage (from the repository root):
    python3 app/scripts/build-us-counties.py PATH/TO/county_fips_2020.csv.gz

The file is in the installed policyengine-us package:
    python3 -c "import pathlib, policyengine_us; print(pathlib.Path(policyengine_us.__file__).parent / 'data' / 'county_fips_2020.csv.gz')"
"""

import argparse
import csv
import gzip
import io
import json
import pathlib
import re
import sys

OUTPUT_DIR = (
    pathlib.Path(__file__).resolve().parent.parent / "src" / "data" / "usCounties"
)
EXPECTED_HEADER = ["", "state", "county_name", "county_fips"]
STATE_CODE = re.compile(r"^[A-Z]{2}$")
FIPS_CODE = re.compile(r"^\d{5}$")


def read_rows(source: pathlib.Path) -> list[dict[str, str]]:
    with gzip.open(source, "rt", encoding="utf-8", newline="") as handle:
        reader = csv.reader(io.StringIO(handle.read()))
        header = next(reader)
        if header != EXPECTED_HEADER:
            sys.exit(f"Unexpected header {header}; expected {EXPECTED_HEADER}.")
        return [
            {"state": state, "name": name, "fips": fips}
            for _index, state, name, fips in reader
        ]


def check(rows: list[dict[str, str]]) -> dict[str, str]:
    """Each state's two-digit prefix, after checking every row."""
    problems: list[str] = []
    seen_fips: set[str] = set()
    state_prefixes: dict[str, str] = {}
    prefix_states: dict[str, str] = {}
    for number, row in enumerate(rows, start=2):
        state, name, fips = row["state"], row["name"], row["fips"]
        if not STATE_CODE.match(state):
            problems.append(f"row {number}: state code {state!r}")
        if not FIPS_CODE.match(fips):
            problems.append(f"row {number}: FIPS code {fips!r}")
        if not name.strip():
            problems.append(f"row {number}: no name")
        if fips in seen_fips:
            problems.append(f"row {number}: FIPS code {fips} listed twice")
        seen_fips.add(fips)
        prefix = fips[:2]
        if state_prefixes.setdefault(state, prefix) != prefix:
            problems.append(
                f"row {number}: {state} has prefixes {state_prefixes[state]} and {prefix}"
            )
        if prefix_states.setdefault(prefix, state) != state:
            problems.append(
                f"row {number}: prefix {prefix} is {prefix_states[prefix]} and {state}"
            )
    if problems:
        sys.exit("\n".join(problems))
    return state_prefixes


def write_json_by_state(path: pathlib.Path, by_state: dict[str, object]) -> None:
    """One state to a line, so an update's diff shows which states changed."""
    lines = [
        f"  {json.dumps(state)}: {json.dumps(value, ensure_ascii=False)}"
        for state, value in sorted(by_state.items())
    ]
    path.write_text("{\n" + ",\n".join(lines) + "\n}\n", encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("source", type=pathlib.Path, help="county_fips_2020.csv.gz")
    arguments = parser.parse_args()

    rows = read_rows(arguments.source)
    state_prefixes = check(rows)

    counties: dict[str, list[list[str]]] = {}
    for row in rows:
        counties.setdefault(row["state"], []).append([row["fips"], row["name"]])
    for state_counties in counties.values():
        state_counties.sort(key=lambda county: (county[1].casefold(), county[0]))

    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    write_json_by_state(OUTPUT_DIR / "counties_2020.json", counties)
    write_json_by_state(OUTPUT_DIR / "state_fips_2020.json", state_prefixes)
    print(f"Wrote {len(rows)} counties in {len(counties)} states to {OUTPUT_DIR}.")


if __name__ == "__main__":
    main()
