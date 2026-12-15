# Ingestion API

**Source** [events feature](../../src/modules/features/events/)

`POST /v1/events/batch` takes a project ingestion bearer key and one to 100 events, within a 256 KiB JSON request. DTOs validate event IDs, names, actor IDs, UTC timestamps, and properties. Inside one transaction the service resolves and locks the project, charges its quota, and stages new events. The repository stores typed rows and preserves the first payload for a repeated ID within or across batches. A duplicate-only submission leaves no empty batch.

`202` confirms the request was durably accepted. It includes the submitted event count, including duplicates. It can be returned while Redis or the worker is unavailable. A per-project quota of 120 valid batches per minute produces `429` with `Retry-After`; invalid batches roll back without publishing.

Keep the project write lock aligned with the [worker transaction](worker.md). Verify bad payload rejection, concurrent retries, key rotation, durable acceptance, and rate limiting in the integration suite.
