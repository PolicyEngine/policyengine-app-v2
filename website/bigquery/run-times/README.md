# Run-times SQL

The BigQuery SQL behind the developer tools' Run times page: a permanent table
of production run records, the weekly scheduled query that fills it, and the
summary query whose rows become the page's public summary file. They are kept
here so that they are reviewed and versioned; BigQuery runs copies of them.

| File              | What it is                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `runs-table.sql`  | Creates the runs table: one row per completion record of API v1's `run_simulation` calls and of API v2's simulation runtime.                                                                                       |
| `weekly-copy.sql` | The scheduled query, run early each Monday (UTC). It adds every production completion record that the 30-day log view holds and the table doesn't, and stamps each new row with the copy's run time (`copied_at`). |
| `summary.sql`     | Run counts, failures and run times per complete week, complete month and .py version, for six reports: API v1's runs until API v2 began serving production reports, then API v2's. Its comments say what counts.   |

## Placeholders

The files hold no Google Cloud project, dataset or log names. Before running a
file, replace each placeholder with the real name. The real names are in the
BigQuery scheduled queries of the observability Google Cloud project.

| Placeholder     | Replace with                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `{{run_table}}` | The runs table, as `<project>.<dataset>.<table>`.                                                                         |
| `{{log_view}}`  | The observability project's linked log view, as `<project>.<dataset>.<view>`.                                             |
| `{{log_name}}`  | The full name of the log the simulation workers write, `projects/<project>/logs/<log>`; a shorter name matches no record. |

## The summary's rows

One row per view, period or .py version, and report row. Each of the six
reports has one series: API v1's `run_simulation` calls until API v2 began
serving production reports, and API v2's report runs from then on (see "The
switch to API v2" below). The week and month that contain the switch count
both together. The rows of a complete period are all present, with 0 runs
where nothing ran. Periods begin with the table's first record.

| Column            | Meaning                                                                                                                                                                                                                                           |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `view`            | `week`, `month` or `py_version`.                                                                                                                                                                                                                  |
| `period_start`    | The week's Monday or the month's first day; for a .py version, the date of its first record in the table that names it: API v1's `run_simulation` records before the switch, and API v2's records of report runs after it.                        |
| `period_end`      | The week's Sunday or the month's last day; for a .py version, the date of its latest such record.                                                                                                                                                 |
| `py_version`      | The .py version, in `py_version` rows only.                                                                                                                                                                                                       |
| `row_id`          | `uk_wide`, `uk_local_areas`, `us_nationwide`, `california`, `utah` or `rhode_island`.                                                                                                                                                             |
| `runs`            | API v1's calls before the switch and API v2's report runs after it, whatever their outcome.                                                                                                                                                       |
| `failed_runs`     | Those whose deciding record didn't succeed: it ended in an error, was interrupted, or has no outcome recorded.                                                                                                                                    |
| `successful_runs` | Those whose deciding record succeeded.                                                                                                                                                                                                            |
| `min_seconds`     | The shortest run time of the successful ones that recorded one, in seconds, rounded to 0.1 s. Blank when there is none.                                                                                                                           |
| `p50_seconds`     | The median of those run times (exact, interpolated between the two middle values).                                                                                                                                                                |
| `p95_seconds`     | The 95th percentile of those run times; blank below 20 of them.                                                                                                                                                                                   |
| `max_seconds`     | The longest of those run times.                                                                                                                                                                                                                   |
| `partial`         | True when the period began before the table's first record, or when the .py version's first record (as `period_start` describes it) is less than 24 hours after the table's first record (the version then probably ran before the table begins). |
| `covered_from`    | Where the period's data starts, as an ISO 8601 time in UTC: the period's start, or the table's first record if later; for a .py version, the time of its first record as `period_start` describes it.                                             |
| `data_through`    | The latest copy's run time, as an ISO 8601 time in UTC. The same on every row: the data is complete up to this time.                                                                                                                              |

An API v1 run time is the worker's own measure (`duration_ms`). It leaves out
saving the report, API v1's handling of the request, Modal's scheduling and the
app's polling. For a US nationwide run split into region-group jobs, it includes
the time those jobs wait for containers.

An API v2 run time is the `duration_ms` of the call that runs the whole report:
its `v2_economy_coordinator_execution` record. It includes waiting for the
simulation workers' containers to start and storing the results, and API v2's
UK local-area report run calculates the whole report as well. So the two APIs'
times measure different work, though the page shows them as one series. It
leaves out the handling of the request by API v2's `/v2/reports` route, Modal's
scheduling of the call and the app's polling.

What counts for API v2:

- One per report run: the record names its row of `report_runs`
  (`database_table` and `database_row_id`). A report run's longest successful
  record, or its last record if none succeeded, decides its outcome, its run
  time and the period it falls in.
- Every report run, including one that reused a stored calculation and so ran
  faster: no record says when that happened. A report that someone already ran
  isn't counted again, because asking for it again joins the first run.
- Not counted: records that name no report run, such as comparison runs, whose
  results are compared with API v1's; household report runs, whose records
  are named `v2_household_execution` and which the weekly copy doesn't keep;
  the simulation workers' records; a year of a multi-year report
  (`report_type` `budget_window_year`); report runs whose deciding record
  finished before the switch, made while API v1 served production reports;
  and, as for API v1, other scopes, regions and simulation years.

The scheduled query writes the file as one JSON document, `{"generated_at":
..., "rows": [...]}`, with the rows in order (see "Replacing the scheduled
query" below). Each column keeps its type: the counts and seconds are numbers,
`partial` is true or false, and blank values are null.

Three known limits:

- A call still being retried when a copy runs is counted by its latest attempt
  so far. The next copy adds its later attempts, which can move it into the
  next week and change a week already shown.
- A week in which the copy adds no row at all doesn't advance `data_through`,
  so that week stays out of the summary until a later copy adds a row.
- A second call for an API v2 report run that has already started ends within
  seconds and is recorded as a success, and nothing marks it. Keeping the
  longest successful record leaves it out, except when the report run itself
  failed: the short record then counts that run as a success.

## The switch to API v2

`summary.sql`'s `api_v2_switch` holds the time API v2 began serving production
reports: the time of app v3's first production deployment that sends its
reports to API v2. API v1's calls count before that time, and API v2's report
runs from it. A call of API v1 that finished later, and a report run of API v2
that finished earlier, count nowhere.

That deployment began serving app v3's production address at 13:11:54.134
UTC on 17 December 2026, the time its hosting provider records for assigning
it the production address, and `api_v2_switch` holds that time. The text check
in `runTimesSqlFiles.test.ts` checks that the file holds one switch time, no
earlier than 16 December 2026 and not in the future.

## Replacing the scheduled query

The scheduled query in the observability Google Cloud project runs two
statements: the weekly copy (`weekly-copy.sql`), then an `EXPORT DATA`
statement that writes the summary file. No workflow deploys it, so a change to
either file is copied into it by hand. The `EXPORT DATA` statement's
subquery is `summary.sql` with `{{run_table}}` filled in; around it, the
statement builds the file's one document, `{"generated_at": ..., "rows":
[...]}`, from every column of each row (`TO_JSON`), ordering the rows by view,
period start, .py version and `row_id`, in `summary.sql`'s order of report
rows.

These steps replace the summary's half. For a change to `weekly-copy.sql`,
replace the first statement in step 2 instead, with its three placeholders
filled in. A change to a name that both files read, such as an operation's, has
to replace both halves in the same edit, or the summary counts none of those
runs. Start from the text the scheduled query holds at that moment, not from a
copy saved earlier.

1. Save the scheduled query's current text and settings. The first command
   lists the config's name, which the second needs:

   ```bash
   bq ls --transfer_config --transfer_location=us --project_id=<project>
   bq show --format=prettyjson --transfer_config <config name>
   ```

2. In that text, replace only the `EXPORT DATA` statement's subquery with the
   new `summary.sql`, with `{{run_table}}` filled in. Leave the weekly copy as
   it is.
3. Save the new text in a file, and update the scheduled query from it.
   `jq` writes the text as the JSON object the command takes, so its quotes,
   apostrophes and line breaks need no escaping by hand. The query runs as its
   own service account, which `--service_account_name` keeps; the account
   making the change must be allowed to act as it:

   ```bash
   bq update --transfer_config \
     --params="$(jq -Rs '{query: .}' <file with the new text>)" \
     --service_account_name=<its service account> <config name>
   ```

4. Run it once by hand, then open the Run times page. The website and Cloud
   Storage each keep a copy of the file for an hour:

   ```bash
   bq mk --transfer_run --run_time=<now, in UTC> <config name>
   ```

To undo it, put back only the half that changed, the `EXPORT DATA` statement's
subquery or the first statement, from the saved text. Update the scheduled
query from that text as step 3 does, and run it again as step 4 does. Putting
back the whole saved text would also undo any change made to the other half
since. To undo a change of names, first put the old names back in the stored
rows, then in both halves in one edit.

## API v2's names

The weekly copy finds API v2's records by the names its workers log: services
that begin with `policyengine-v2-economy-`, and the operations
`v2_economy_coordinator_execution`, `v2_economy_simulation_execution` and
`v2_economy_segment_execution`.

Workers deployed before those names existed log services that begin with
`policyengine-stage12-` and operations that begin with `stage12_`, and keep
doing so until they are removed. The copy skips their records, which the log
view drops after 30 days. Replacing the query that read the old names with this
one takes three steps, by hand, in one sitting. They can start once API v1 runs
a .py version whose workers log the new names, and every call that began on the
older workers has ended. Otherwise the copy misses the calls that end later.
They have to be done within 30 days of the first record with a new name, while
the log view still holds it:

1. Run the old query once more, so that the table holds the last records with
   old names.
2. Change `operation_name` and `service_name` in the stored rows with one
   `UPDATE`, so that one name counts old and new calls. Set the description of
   the table's `api` column to the one in `runs-table.sql`.
3. Replace the scheduled query, and run it once.

The `attributes` of those rows stay as they were logged, so some names and
values in them still begin with `stage12`, such as `stage12_execution`, which
is now `national_execution`. The `segmented` column means the same in old and
new rows.

## Tests

`website/src/__tests__/bigquery/` holds the tests. CI runs the text checks in
`runTimesSqlFiles.test.ts`. The other two files run the summary query and the
weekly copy's source query on BigQuery over fixture rows, so they need a `bq`
login and a project to run query jobs in. They read no table, so BigQuery
bills no bytes. They are skipped unless `RUN_TIMES_BIGQUERY_PROJECT` is set:

```bash
cd website
RUN_TIMES_BIGQUERY_PROJECT=<project> bun run test -- src/__tests__/bigquery
```
