# Run-times SQL

The BigQuery SQL behind the developer tools' Run times page: a permanent table
of production run records, the weekly scheduled query that fills it, and the
summary query whose rows become the page's public summary file. They are kept
here so that they are reviewed and versioned; BigQuery runs copies of them.

| File              | What it is                                                                                                                                                                                                         |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `runs-table.sql`  | Creates the runs table: one row per completion record of API v1's `run_simulation` calls and of API v2's simulation runtime.                                                                                       |
| `weekly-copy.sql` | The scheduled query, run early each Monday (UTC). It adds every production completion record that the 30-day log view holds and the table doesn't, and stamps each new row with the copy's run time (`copied_at`). |
| `summary.sql`     | Run counts, failures and run times per complete week, complete month and .py version, for six report rows. Its comments say what counts.                                                                           |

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

One row per view, period or .py version, and report row. The rows of a
complete period are all present, with 0 runs where nothing ran.

| Column            | Meaning                                                                                                                                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `view`            | `week`, `month` or `py_version`.                                                                                                                                                                                 |
| `period_start`    | The week's Monday or the month's first day; for a .py version, the date of its first `run_simulation` record in the table.                                                                                       |
| `period_end`      | The week's Sunday or the month's last day; for a .py version, the date of its latest `run_simulation` record.                                                                                                    |
| `py_version`      | The .py version, in `py_version` rows only.                                                                                                                                                                      |
| `row_id`          | `uk_wide`, `uk_local_areas`, `us_nationwide`, `california`, `utah` or `rhode_island`.                                                                                                                            |
| `runs`            | Calls counted, whatever their outcome.                                                                                                                                                                           |
| `failed_runs`     | Calls whose last attempt didn't succeed: it ended in an error, was interrupted, or has no outcome recorded.                                                                                                      |
| `successful_runs` | Calls whose last attempt succeeded.                                                                                                                                                                              |
| `min_seconds`     | The shortest run time of the successful calls that recorded one, in seconds, rounded to 0.1 s. Blank when there is none.                                                                                         |
| `p50_seconds`     | The median of those run times (exact, interpolated between the two middle values).                                                                                                                               |
| `p95_seconds`     | The 95th percentile of those run times; blank below 20 of them.                                                                                                                                                  |
| `max_seconds`     | The longest of those run times.                                                                                                                                                                                  |
| `partial`         | True when the period began before the table's first record, or when the .py version's first record is less than 24 hours after the table's first record (the version then probably ran before the table begins). |
| `covered_from`    | Where the period's data starts, as an ISO 8601 time in UTC: the period's start, or the table's first record if later; for a .py version, its first record in the table.                                          |
| `data_through`    | The latest copy's run time, as an ISO 8601 time in UTC. The same on every row: the data is complete up to this time.                                                                                             |

A run time is the worker's own measure (`duration_ms`). It leaves out saving
the report, API v1's handling of the request, Modal's scheduling and the app's
polling. For a US nationwide run split into region-group jobs, it includes the
time those jobs wait for containers.

BigQuery's JSON export writes one object per row, in no fixed order, and
writes the INT64 columns (`runs`, `failed_runs`, `successful_runs`) as strings,
such as `"5"`; the seconds columns are numbers. Readers should sort the rows and
convert the counts.

Two known limits:

- A call still being retried when a copy runs is counted by its latest attempt
  so far. The next copy adds its later attempts, which can move it into the
  next week and change a week already shown.
- A week in which the copy adds no row at all doesn't advance `data_through`,
  so that week stays out of the summary until a later copy adds a row.

## API v2's names

The weekly copy finds API v2's records by the names its workers log: services
that begin with `policyengine-v2-economy-`, and the operations
`v2_economy_coordinator_execution`, `v2_economy_simulation_execution` and
`v2_economy_segment_execution`.

Workers deployed before those names existed logged services that begin with
`policyengine-stage12-` and operations that begin with `stage12_`. The copy
doesn't find those records. The rows it had stored from them were given the new
`operation_name` and `service_name` by hand, so one name counts old and new
calls. Their `attributes` stay as they were logged: `stage12_execution` there
says what `national_execution` says in newer rows, and the `segmented` column
holds the value of either.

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
