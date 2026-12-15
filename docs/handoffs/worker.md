# Queue worker

**Source** [worker entry point](../../src/worker.ts), [dispatch repository](../../src/modules/features/events/repository/ingestion.repository.ts), and [publication service](../../src/modules/features/events/services/ingestion-worker.service.ts)

Run `npm run start:worker` with `DATABASE_URL` and `REDIS_URL`. The dispatcher polls every 500 ms, leases due PostgreSQL rows for 10 seconds, and sends their IDs to BullMQ. A bounded lease gives another dispatcher a chance to recover after a crash or a lost Redis job. Redis receives the batch ID only. A worker uses the same per-project lock as ingestion and can safely receive the same job more than once.

One commit inserts published events, clears the staged payload, and records completion. Publication failures roll back to a savepoint. PostgreSQL records the retry schedule and failure count. After three attempts a batch stops dispatching automatically. Repair the underlying error, identify the batch in `ingestion_batches`, and use `npm run replay:batch -- <batch-id>`. Replay resets only failed, unpublished batches.

Check pending count and oldest pending age in the Events feed. Check worker logs for a batch ID and error code. The acceptance and retry behavior is tested with real PostgreSQL and Redis.
