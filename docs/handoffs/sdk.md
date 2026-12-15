# TypeScript SDK

**Source** [SDK workspace](../../packages/sdk/)

`createAnalytics` accepts an ingestion endpoint and project key. Use `track` to assign an event ID and capture the occurrence timestamp. The client serializes event properties at track time. Its in-memory queue flushes by count or timer and splits batches by encoded byte size as well as count. `flush()` lets callers await acceptance.

Retries use the exact same serialized payload. Network errors, HTTP 408, 429, and server errors are retryable within a three-attempt budget. The client respects bounded `Retry-After` delays. Use a stable project ID to preserve a generated browser actor across key rotation, or pass an app-supplied actor ID explicitly.

Queued events can be lost when the tab closes before submission. A resolved flush means the server accepted the events. Publication follows asynchronously. Run `npm run build:sdk` before packaging, and use the SDK tests to verify retries, byte limits, and actor identity.
