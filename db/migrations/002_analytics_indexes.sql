CREATE INDEX events_project_name_occurred_idx
  ON events (project_id, name, occurred_at) INCLUDE (actor_id);

CREATE INDEX events_project_actor_name_occurred_idx
  ON events (project_id, actor_id, name, occurred_at);

CREATE INDEX events_project_actor_occurred_idx
  ON events (project_id, actor_id, occurred_at DESC, event_id DESC);
