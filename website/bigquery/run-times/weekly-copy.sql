-- The weekly copy: a BigQuery scheduled query, run early each Monday (UTC),
-- that adds to the runs table every production completion record of API v1's
-- run_simulation calls and of API v2's simulation runtime that the log view
-- holds and the table doesn't. The log view keeps 30 days, so each run checks
-- all of them, and up to three missed weekly runs fill themselves in on the
-- next success. The first run is the backfill. copied_at records the copy's
-- run time, which the summary query reads as the time its data runs through.
-- See README.md for {{run_table}}, {{log_view}} and {{log_name}}.
MERGE `{{run_table}}` AS runs
USING (
  -- Source query begins.
  SELECT
    insert_id AS log_entry_id,
    timestamp AS finished_at,
    IF(
      STARTS_WITH(JSON_VALUE(json_payload, '$."service.name"'), 'policyengine-stage12-'),
      'v2',
      'v1'
    ) AS api,
    JSON_VALUE(json_payload, '$."operation.name"') AS operation_name,
    JSON_VALUE(json_payload, '$."service.name"') AS service_name,
    JSON_VALUE(json_payload, '$.attributes.modal_app_name') AS modal_app_name,
    NULLIF(JSON_VALUE(json_payload, '$."service.version"'), '0.1.0') AS py_version,
    JSON_VALUE(json_payload, '$.outcome') AS outcome,
    SAFE_CAST(JSON_VALUE(json_payload, '$.duration_ms') AS FLOAT64) / 1000 AS duration_seconds,
    COALESCE(
      LOWER(JSON_VALUE(json_payload, '$.attributes.country')),
      REGEXP_EXTRACT(JSON_VALUE(json_payload, '$."service.name"'), r'^policyengine-stage12-(us|uk)-')
    ) AS country,
    JSON_VALUE(json_payload, '$.attributes.region') AS region,
    JSON_VALUE(json_payload, '$.attributes.breakdown') AS breakdown,
    LOWER(JSON_VALUE(json_payload, '$.attributes.scope')) AS scope,
    SAFE_CAST(JSON_VALUE(json_payload, '$.attributes.simulation_year') AS INT64) AS simulation_year,
    CASE
      WHEN JSON_VALUE(json_payload, '$.attributes.segmented') IS NOT NULL
        THEN SAFE_CAST(JSON_VALUE(json_payload, '$.attributes.segmented') AS BOOL)
      WHEN JSON_VALUE(json_payload, '$.attributes.national_execution') IS NOT NULL
        THEN JSON_VALUE(json_payload, '$.attributes.national_execution') = 'segmented'
      WHEN JSON_VALUE(json_payload, '$.attributes.stage12_execution') IS NOT NULL
        THEN JSON_VALUE(json_payload, '$.attributes.stage12_execution') = 'segmented'
    END AS segmented,
    COALESCE(
      JSON_VALUE(json_payload, '$.attributes.function_call_id'),
      JSON_VALUE(json_payload, '$.attributes.modal_call_id')
    ) AS call_id,
    JSON_VALUE(json_payload, '$.attributes.observability_id') AS observability_id,
    JSON_VALUE(json_payload, '$.attributes.simulation_role') AS simulation_role,
    JSON_VALUE(json_payload, '$.attributes.execution_mode') AS execution_mode,
    JSON_REMOVE(json_payload.attributes, '$.baseline_artifact') AS attributes
  FROM `{{log_view}}`
  WHERE log_name = '{{log_name}}'
    AND JSON_VALUE(json_payload, '$."event.name"') = 'operation.completed'
    AND JSON_VALUE(json_payload, '$."deployment.environment.name"') = 'main'
    AND JSON_VALUE(json_payload, '$."operation.name"') IN (
      'run_simulation',
      'stage12_coordinator_execution',
      'stage12_simulation_execution',
      'stage12_segment_execution'
    )
  QUALIFY ROW_NUMBER() OVER (PARTITION BY insert_id, timestamp ORDER BY receive_timestamp) = 1
  -- Source query ends.
) AS records
ON runs.log_entry_id = records.log_entry_id
  AND runs.finished_at = records.finished_at
WHEN NOT MATCHED THEN
  INSERT (
    log_entry_id, finished_at, api, operation_name, service_name, modal_app_name,
    py_version, outcome, duration_seconds, country, region, breakdown, scope,
    simulation_year, segmented, call_id, observability_id, simulation_role,
    execution_mode, attributes, copied_at
  )
  VALUES (
    records.log_entry_id, records.finished_at, records.api, records.operation_name,
    records.service_name, records.modal_app_name, records.py_version, records.outcome,
    records.duration_seconds, records.country, records.region, records.breakdown,
    records.scope, records.simulation_year, records.segmented, records.call_id,
    records.observability_id, records.simulation_role, records.execution_mode,
    records.attributes, CURRENT_TIMESTAMP()
  );
