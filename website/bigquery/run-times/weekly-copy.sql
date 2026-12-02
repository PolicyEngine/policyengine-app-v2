-- Stand-in: the weekly copy comes in the next commit.
SELECT *
FROM (
  -- Source query begins.
  SELECT CAST(NULL AS STRING) AS log_entry_id
  LIMIT 0
  -- Source query ends.
)
