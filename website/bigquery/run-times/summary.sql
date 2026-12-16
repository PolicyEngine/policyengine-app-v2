-- The run-times summary: run counts, failures and run times of six reports,
-- per complete week, per complete month and per .py version. Each report has
-- one series: API v1's run_simulation calls until API v2 began serving
-- production reports (api_v2_switch below), and API v2's report runs from
-- then on. Its rows are the public summary file's rows; README.md describes
-- each column and {{run_table}}.
--
-- What counts for API v1:
--   * One row per call. Modal runs a preempted call again under the same call
--     ID, and each attempt writes its own record; the call's last attempt
--     decides its outcome, its run time and the period it falls in.
--   * Only calls API v1 requested: its economy requests always carry
--     include_cliffs. Requests sent straight to the simulation gateway, such
--     as the simulation API's release check on each deploy, don't, and are
--     left out.
--   * Production calls (the only ones the copy keeps) of scope macro, for the
--     simulation year the call finished in (UTC) or the next one. A call that
--     failed before the worker recorded its simulation year is judged by its
--     request's time period.
--   * Not the per-year runs inside a multi-year report. A record that carries
--     report_type is decided by it: budget_window_year, which the
--     budget-window batch sets on each year's request, is a per-year run, and
--     single_year is not. A record without report_type is a per-year run when
--     its request says segmented: false and it recorded no queue time: until
--     the batch set that marker it started each year itself with
--     segmented: false, and with no queue time. A year run in segments
--     without the marker would be counted. Since 1 December 2026 the
--     gateway also sends segmented: false on an ordinary US nationwide request
--     it runs as one process, but such a call records its queue time
--     (job_queue_seconds), so it still counts. Worker apps deployed since about
--     27 November 2026 record that time for every call the gateway starts; an
--     unmarked call routed to an older worker app would be taken for a
--     per-year run. The table's segmented column isn't used: it is also false
--     for a single-process call whose request had no flag. Multi-year reports
--     before about 8 November 2026 sent one ordinary request per year, which
--     this can't tell apart.
--   * Run time is the worker's duration_ms, in seconds.
--   * Only calls that finished before the switch to API v2.
-- What counts for API v2:
--   * One row per report run. The call that runs a whole report writes a
--     stage12_coordinator_execution record when it ends, which names its row
--     of report_runs (database_table and database_row_id). Records that name
--     no report run, such as comparison runs, are left out, and so are
--     household report runs, which another function records.
--   * A second call for a report run that has already started ends within
--     seconds and is recorded as a success. So a report run's longest
--     successful record, or its last record if none succeeded, decides its
--     outcome, its run time and the period it falls in.
--   * API v1's rules for the scope and the simulation year. A year of a
--     multi-year report says report_type budget_window_year and isn't counted.
--   * Run time is the coordinator's duration_ms, in seconds.
--   * Only report runs whose deciding record finished at or after the switch.
--     API v2's earlier runs, made while API v1 served production reports,
--     are left out.
-- Periods:
--   * Weeks run Monday to Sunday and months by calendar, in UTC. Each is
--     computed from its own runs: weekly percentiles can't be combined. The
--     week and month that contain the switch count API v1's calls before it
--     and API v2's report runs after it together.
--   * Each row's api names the API that served production reports in its
--     period: v1 before the switch, v2 after it, and both for a period that
--     contains it.
--   * A week or month is complete once it ended at or before the latest copy's
--     run time (data_through); later ones are left out. Every complete period
--     has a row for each report row, with 0 runs if none.
--   * A period that began before the table's first record is partial, and
--     covered_from says where its data starts.
--   * A .py version row covers all of the version's calls the table holds:
--     API v1's records before the switch and API v2's after it. Its api is v1
--     when they all came before the switch, v2 when they all came after it,
--     and both otherwise. It is partial when the version's first record in
--     the table is less than 24 hours after the table's first record, since
--     the version then probably ran before the table begins.
WITH
-- When API v2 began serving production reports: the time of app v3's first
-- production deployment that sends its reports to API v2.
-- PLACEHOLDER until that deployment: a time after every record, so the
-- summary counts API v1's calls only. runTimesSqlFiles.test.ts fails until
-- the real time replaces it.
api_v2_switch AS (
  SELECT TIMESTAMP '2999-12-31T00:00:00Z' AS switched_at
),

table_coverage AS (
  SELECT
    MIN(finished_at) AS covered_from,
    MAX(copied_at) AS data_through
  FROM `{{run_table}}`
),

report_rows AS (
  SELECT *
  FROM UNNEST([
    STRUCT(
      1 AS row_order,
      'uk_wide' AS row_id,
      'uk' AS country,
      'uk' AS region,
      CAST(NULL AS STRING) AS breakdown
    ),
    STRUCT(2, 'uk_local_areas', 'uk', 'uk', 'local_areas'),
    STRUCT(3, 'us_nationwide', 'us', 'us', NULL),
    STRUCT(4, 'california', 'us', 'state/ca', NULL),
    STRUCT(5, 'utah', 'us', 'state/ut', NULL),
    STRUCT(6, 'rhode_island', 'us', 'state/ri', NULL)
  ])
),

run_simulation_attempts AS (
  SELECT
    COALESCE(call_id, log_entry_id) AS call_key,
    log_entry_id,
    finished_at,
    SAFE_CAST(JSON_VALUE(attributes, '$.job_attempts') AS INT64) AS attempt_number,
    outcome,
    duration_seconds,
    py_version,
    country,
    region,
    breakdown,
    scope,
    COALESCE(
      simulation_year,
      SAFE_CAST(JSON_VALUE(attributes, '$.time_period') AS INT64)
    ) AS simulation_year,
    COALESCE(
      JSON_VALUE(attributes, '$.report_type') = 'budget_window_year',
      COALESCE(SAFE_CAST(JSON_VALUE(attributes, '$.segmented') AS BOOL) = FALSE, FALSE)
        AND JSON_VALUE(attributes, '$.job_queue_seconds') IS NULL
    ) AS multi_year_report_year
  FROM `{{run_table}}`
  WHERE api = 'v1'
    AND operation_name = 'run_simulation'
    AND JSON_VALUE(attributes, '$.include_cliffs') IS NOT NULL
),

-- Every record of API v2 that names a report run.
api_v2_report_run_records AS (
  SELECT
    COALESCE(JSON_VALUE(attributes, '$.database_row_id'), log_entry_id)
      AS report_run_key,
    log_entry_id,
    finished_at,
    outcome,
    duration_seconds,
    py_version,
    country,
    region,
    breakdown,
    scope,
    COALESCE(
      simulation_year,
      SAFE_CAST(JSON_VALUE(attributes, '$.time_period') AS INT64)
    ) AS simulation_year,
    COALESCE(
      JSON_VALUE(attributes, '$.report_type') = 'budget_window_year',
      FALSE
    ) AS multi_year_report_year
  FROM `{{run_table}}`
  WHERE api = 'v2'
    AND operation_name = 'stage12_coordinator_execution'
    AND JSON_VALUE(attributes, '$.database_table') = 'report_runs'
),

-- One record per report run: its longest successful one, or its last.
api_v2_report_runs AS (
  SELECT *
  FROM api_v2_report_run_records
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY report_run_key
    ORDER BY
      COALESCE(outcome = 'success', FALSE) DESC,
      IF(outcome = 'success', duration_seconds, NULL) DESC NULLS LAST,
      finished_at DESC,
      log_entry_id DESC
  ) = 1
),

-- One row per API v1 call and per API v2 report run, whenever it ran.
calls AS (
  SELECT
    'v1' AS api,
    finished_at,
    outcome,
    duration_seconds,
    py_version,
    country,
    region,
    breakdown,
    scope,
    simulation_year,
    multi_year_report_year
  FROM run_simulation_attempts
  QUALIFY ROW_NUMBER() OVER (
    PARTITION BY call_key
    ORDER BY attempt_number DESC NULLS LAST, finished_at DESC, log_entry_id DESC
  ) = 1
  UNION ALL
  SELECT
    'v2',
    finished_at,
    outcome,
    duration_seconds,
    py_version,
    country,
    region,
    breakdown,
    scope,
    simulation_year,
    multi_year_report_year
  FROM api_v2_report_runs
),

-- Each API's calls while it served production reports: API v1's before the
-- switch, API v2's from it.
counted_calls AS (
  SELECT
    report_rows.row_id,
    calls.finished_at,
    COALESCE(calls.outcome = 'success', FALSE) AS succeeded,
    calls.duration_seconds,
    calls.py_version
  FROM calls
  CROSS JOIN api_v2_switch
  JOIN report_rows
    ON calls.country = report_rows.country
    AND calls.region = report_rows.region
    AND calls.breakdown IS NOT DISTINCT FROM report_rows.breakdown
  WHERE IF(
      calls.api = 'v1',
      calls.finished_at < api_v2_switch.switched_at,
      calls.finished_at >= api_v2_switch.switched_at
    )
    AND calls.scope = 'macro'
    AND NOT calls.multi_year_report_year
    AND calls.simulation_year IN (
      EXTRACT(YEAR FROM calls.finished_at),
      EXTRACT(YEAR FROM calls.finished_at) + 1
    )
),

-- Each counted call once per view: its week, its month and its .py version.
call_periods AS (
  SELECT
    'week' AS view,
    CAST(DATE_TRUNC(DATE(finished_at), WEEK(MONDAY)) AS STRING) AS period_key,
    row_id,
    succeeded,
    duration_seconds
  FROM counted_calls
  UNION ALL
  SELECT
    'month',
    CAST(DATE_TRUNC(DATE(finished_at), MONTH) AS STRING),
    row_id,
    succeeded,
    duration_seconds
  FROM counted_calls
  UNION ALL
  SELECT 'py_version', py_version, row_id, succeeded, duration_seconds
  FROM counted_calls
  WHERE py_version IS NOT NULL
),

period_counts AS (
  SELECT
    view,
    period_key,
    row_id,
    COUNT(*) AS runs,
    COUNTIF(NOT succeeded) AS failed_runs,
    COUNTIF(succeeded) AS successful_runs,
    COUNTIF(succeeded AND duration_seconds IS NOT NULL) AS timed_runs,
    MIN(IF(succeeded, duration_seconds, NULL)) AS min_seconds,
    MAX(IF(succeeded, duration_seconds, NULL)) AS max_seconds
  FROM call_periods
  GROUP BY view, period_key, row_id
),

period_percentiles AS (
  SELECT DISTINCT
    view,
    period_key,
    row_id,
    PERCENTILE_CONT(duration_seconds, 0.5) OVER run_times AS p50_seconds,
    PERCENTILE_CONT(duration_seconds, 0.95) OVER run_times AS p95_seconds
  FROM call_periods
  WHERE succeeded
    AND duration_seconds IS NOT NULL
  WINDOW run_times AS (PARTITION BY view, period_key, row_id)
),

complete_periods AS (
  SELECT
    'week' AS view,
    week_start AS period_start,
    DATE_ADD(week_start, INTERVAL 6 DAY) AS period_end
  FROM
    table_coverage,
    UNNEST(GENERATE_DATE_ARRAY(
      DATE_TRUNC(DATE(covered_from), WEEK(MONDAY)),
      DATE_SUB(DATE_TRUNC(DATE(data_through), WEEK(MONDAY)), INTERVAL 1 WEEK),
      INTERVAL 1 WEEK
    )) AS week_start
  UNION ALL
  SELECT
    'month',
    month_start,
    LAST_DAY(month_start, MONTH)
  FROM
    table_coverage,
    UNNEST(GENERATE_DATE_ARRAY(
      DATE_TRUNC(DATE(covered_from), MONTH),
      DATE_SUB(DATE_TRUNC(DATE(data_through), MONTH), INTERVAL 1 MONTH),
      INTERVAL 1 MONTH
    )) AS month_start
),

-- When each counted .py version was in use: API v1's records of it before the
-- switch, and API v2's after it.
version_spans AS (
  SELECT
    py_version,
    MIN(finished_at) AS first_run_at,
    MAX(finished_at) AS latest_run_at
  FROM (
    SELECT run_simulation_attempts.py_version, run_simulation_attempts.finished_at
    FROM run_simulation_attempts
    CROSS JOIN api_v2_switch
    WHERE run_simulation_attempts.finished_at < api_v2_switch.switched_at
    UNION ALL
    SELECT
      api_v2_report_run_records.py_version,
      api_v2_report_run_records.finished_at
    FROM api_v2_report_run_records
    CROSS JOIN api_v2_switch
    WHERE api_v2_report_run_records.finished_at >= api_v2_switch.switched_at
  )
  WHERE py_version IN (SELECT py_version FROM counted_calls)
  GROUP BY py_version
),

output_periods AS (
  SELECT
    complete_periods.view,
    CAST(complete_periods.period_start AS STRING) AS period_key,
    complete_periods.period_start,
    complete_periods.period_end,
    CAST(NULL AS STRING) AS py_version,
    CASE
      WHEN TIMESTAMP(DATE_ADD(complete_periods.period_end, INTERVAL 1 DAY))
        <= api_v2_switch.switched_at THEN 'v1'
      WHEN TIMESTAMP(complete_periods.period_start) >= api_v2_switch.switched_at
        THEN 'v2'
      ELSE 'both'
    END AS api,
    TIMESTAMP(complete_periods.period_start) < table_coverage.covered_from AS partial,
    GREATEST(TIMESTAMP(complete_periods.period_start), table_coverage.covered_from)
      AS covered_from
  FROM complete_periods
  CROSS JOIN table_coverage
  CROSS JOIN api_v2_switch
  UNION ALL
  SELECT
    'py_version',
    version_spans.py_version,
    DATE(version_spans.first_run_at),
    DATE(version_spans.latest_run_at),
    version_spans.py_version,
    CASE
      WHEN version_spans.latest_run_at < api_v2_switch.switched_at THEN 'v1'
      WHEN version_spans.first_run_at >= api_v2_switch.switched_at THEN 'v2'
      ELSE 'both'
    END,
    version_spans.first_run_at
      < TIMESTAMP_ADD(table_coverage.covered_from, INTERVAL 1 DAY),
    version_spans.first_run_at
  FROM version_spans
  CROSS JOIN table_coverage
  CROSS JOIN api_v2_switch
)

SELECT
  output_periods.view,
  output_periods.period_start,
  output_periods.period_end,
  output_periods.py_version,
  report_rows.row_id,
  output_periods.api,
  IFNULL(period_counts.runs, 0) AS runs,
  IFNULL(period_counts.failed_runs, 0) AS failed_runs,
  IFNULL(period_counts.successful_runs, 0) AS successful_runs,
  ROUND(period_counts.min_seconds, 1) AS min_seconds,
  ROUND(period_percentiles.p50_seconds, 1) AS p50_seconds,
  IF(
    period_counts.timed_runs >= 20,
    ROUND(period_percentiles.p95_seconds, 1),
    NULL
  ) AS p95_seconds,
  ROUND(period_counts.max_seconds, 1) AS max_seconds,
  output_periods.partial,
  FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', output_periods.covered_from) AS covered_from,
  FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', table_coverage.data_through) AS data_through
FROM output_periods
CROSS JOIN report_rows
CROSS JOIN table_coverage
LEFT JOIN period_counts
  ON period_counts.view = output_periods.view
  AND period_counts.period_key = output_periods.period_key
  AND period_counts.row_id = report_rows.row_id
LEFT JOIN period_percentiles
  ON period_percentiles.view = output_periods.view
  AND period_percentiles.period_key = output_periods.period_key
  AND period_percentiles.row_id = report_rows.row_id
ORDER BY
  CASE output_periods.view WHEN 'week' THEN 1 WHEN 'month' THEN 2 ELSE 3 END,
  output_periods.period_start,
  output_periods.py_version,
  report_rows.row_order
