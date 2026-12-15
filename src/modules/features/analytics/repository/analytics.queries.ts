export const trendsQuery = `
  WITH daily AS (
    SELECT (occurred_at AT TIME ZONE 'UTC')::date AS day, count(*) AS events
    FROM events
    WHERE project_id = $1 AND name = $2
      AND occurred_at >= ($3::date::timestamp AT TIME ZONE 'UTC')
      AND occurred_at < (($4::date + 1)::timestamp AT TIME ZONE 'UTC')
    GROUP BY 1
  )
  SELECT to_char($3::date + days.day_offset, 'YYYY-MM-DD') AS date,
         COALESCE(daily.events, 0)::float8 AS count
  FROM generate_series(0, $4::date - $3::date) AS days(day_offset)
  LEFT JOIN daily ON daily.day = $3::date + days.day_offset
  ORDER BY days.day_offset
`;

export const funnelQuery = `
  WITH entries AS (
    SELECT actor_id, min(occurred_at) AS entered_at
    FROM events
    WHERE project_id = $1 AND name = $2
      AND occurred_at >= ($3::date::timestamp AT TIME ZONE 'UTC')
      AND occurred_at < (($4::date + 1)::timestamp AT TIME ZONE 'UTC')
    GROUP BY actor_id
  )
  SELECT count(*)::float8 AS entered, count(second.occurred_at)::float8 AS second,
         count(third.occurred_at)::float8 AS third
  FROM entries
  LEFT JOIN LATERAL (
    SELECT occurred_at
    FROM events
    WHERE project_id = $1 AND actor_id = entries.actor_id AND name = $5
      AND occurred_at > entries.entered_at
      AND occurred_at <= entries.entered_at + $7::int * interval '1 hour'
    ORDER BY occurred_at LIMIT 1
  ) second ON true
  LEFT JOIN LATERAL (
    SELECT occurred_at
    FROM events
    WHERE project_id = $1 AND actor_id = entries.actor_id AND name = $6
      AND occurred_at > second.occurred_at
      AND occurred_at <= entries.entered_at + $7::int * interval '1 hour'
    ORDER BY occurred_at LIMIT 1
  ) third ON true
`;

export const journeyQuery = `
  SELECT event_id AS "eventId", name, actor_id AS "actorId",
         occurred_at AS "occurredAt", received_at AS "receivedAt", properties
  FROM events
  WHERE project_id = $1 AND actor_id = $2
  ORDER BY occurred_at DESC, event_id DESC
  LIMIT $3
`;
