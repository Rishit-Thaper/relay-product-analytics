CREATE TABLE ingestion_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  received_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  next_dispatch_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  retry_at timestamptz,
  processed_at timestamptz,
  failed_at timestamptz,
  failures integer NOT NULL DEFAULT 0,
  last_error_code text
);

CREATE INDEX ingestion_batches_due_idx
  ON ingestion_batches (next_dispatch_at, id)
  WHERE processed_at IS NULL AND failed_at IS NULL;

CREATE INDEX ingestion_batches_open_project_idx
  ON ingestion_batches (project_id, received_at) WHERE processed_at IS NULL;

CREATE TABLE pending_events (
  batch_id uuid NOT NULL REFERENCES ingestion_batches(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  event_id uuid NOT NULL,
  name text NOT NULL,
  actor_id text NOT NULL,
  occurred_at timestamptz NOT NULL,
  properties jsonb NOT NULL,
  PRIMARY KEY (project_id, event_id)
);

CREATE INDEX pending_events_batch_idx ON pending_events (batch_id);
