-- The permanent runs table: one row per completion record of API v1's
-- run_simulation calls and of API v2's simulation runtime, copied weekly from
-- the log view by weekly-copy.sql. See README.md for {{run_table}}.
CREATE TABLE `{{run_table}}` (
  log_entry_id STRING NOT NULL OPTIONS (description = "Cloud Logging insert ID of the operation.completed record"),
  finished_at TIMESTAMP NOT NULL OPTIONS (description = "The record's log time: when the call finished"),
  api STRING NOT NULL OPTIONS (description = "v1: API v1's run_simulation Modal app; v2: API v2's simulation runtime (services policyengine-stage12-*)"),
  operation_name STRING,
  service_name STRING,
  modal_app_name STRING,
  py_version STRING OPTIONS (description = ".py version from service.version; NULL where an API v2 record carried the observability package's fallback 0.1.0"),
  outcome STRING,
  duration_seconds FLOAT64,
  country STRING,
  region STRING,
  breakdown STRING,
  scope STRING,
  simulation_year INT64,
  segmented BOOL,
  call_id STRING OPTIONS (description = "Modal function call ID: function_call_id (API v1) or modal_call_id (API v2)"),
  observability_id STRING OPTIONS (description = "Shared by every call of one report, and by an API v2 shadow run and the API v1 run it repeats"),
  simulation_role STRING,
  execution_mode STRING,
  attributes JSON OPTIONS (description = "The record's other attributes, without baseline_artifact"),
  copied_at TIMESTAMP NOT NULL OPTIONS (description = "When the weekly copy added the row")
)
PARTITION BY TIMESTAMP_TRUNC(finished_at, MONTH)
CLUSTER BY api, country
OPTIONS (description = "Production run records of API v1's run_simulation app and API v2's simulation runtime, copied weekly from the 30-day log view. Task 1.8 · 1 of 14. Report runtimes.");
