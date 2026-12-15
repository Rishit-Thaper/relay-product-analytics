# Relay architecture

Relay collects explicit application events and exposes owner-scoped trends, checkout funnels, and actor timelines. It runs as three application processes backed by PostgreSQL and Redis.

```mermaid
flowchart LR
    App["Instrumented app / sample storefront"] --> SDK["TypeScript SDK"]
    SDK -->|Bearer ingestion key| API["NestJS API"]
    Owner["Project owner"] --> UI["Next.js dashboard"]
    UI -->|HttpOnly access and refresh cookies| BFF["Next.js console proxy"]
    BFF -->|Owner bearer token| API
    API -->|Durable acceptance and reports| PG[("PostgreSQL")]
    Worker["Dispatcher and BullMQ worker"] -->|Lease and publish| PG
    Worker <-->|Batch IDs| Redis[("Redis")]
```

The local dashboard is on port 3000 and the NestJS API is on 4000. The storefront uses the Next.js ingestion rewrite so its SDK can submit to the same origin. An independently instrumented app can call the NestJS ingestion endpoint directly.

## Boundaries

| Layer | Responsibility |
| --- | --- |
| Next.js routes | Render the dashboard and storefront shells and provide the owner console proxy. |
| Frontend features | Use TanStack Query for server state and React Hook Form with Zod for input. Signed-out visitors can explore the sample fixture. |
| NestJS controllers and guards | Accept HTTP traffic, resolve credentials, validate DTOs, and expose documented response fields. |
| Services | Apply project ownership, credential rules, report definitions, and the ingestion transaction. |
| Repositories | Execute parameterized PostgreSQL statements. Analytics queries remain available to the database benchmark. |
| Queue process | Discover pending batches, dispatch IDs through BullMQ, and publish their staged payloads. |
| PostgreSQL | Holds identity, configuration, staging and retry state, and the published events queried by the dashboard. |
| Redis | Holds BullMQ job and scheduling state. Jobs carry batch IDs. |

## Acceptance and publication

```mermaid
sequenceDiagram
    participant SDK
    participant API as NestJS
    participant PG as PostgreSQL
    participant W as Queue process
    participant R as Redis
    SDK->>API: Submit a batch with project ingestion key
    API->>PG: Lock project, charge quota, stage new event IDs
    PG-->>API: Commit
    API-->>SDK: 202 with accepted count
    W->>PG: Lease due batches for 10 seconds
    W->>R: Add jobs keyed by batch ID
    R-->>W: Deliver batch
    W->>PG: Publish events and clear staging in one transaction
    PG-->>W: Commit and record completion time
```

The API and publisher acquire the project lock before changing event staging. The lock and unique constraints preserve the first accepted payload for each `(project_id, event_id)`, including retries while the first event is still pending. The published `received_at` comes from the acceptance batch. The worker records publication time separately.

The dispatcher leases rows using `FOR UPDATE SKIP LOCKED`. A missing queue job becomes eligible again when the lease expires. The worker checks persisted batch state before publishing. A failed publication rolls back the insert and schedules another attempt. After three failures, the batch remains staged for operator replay. The Events feed returns pending and failed counts from the same database snapshot as the feed.

## Identity and reports

- Owner credentials use salted password hashes. NestJS signs 15-minute access JWTs and rotates opaque refresh tokens within a seven-day session. PostgreSQL stores the refresh hashes and revocation state. Next.js holds both credentials in strict HttpOnly cookies. The API checks that the session behind a JWT is still active so sign-out takes effect immediately.
- A project ingestion key is write-only. Rotating it revokes the previous key. The API resolves the key inside the staging transaction.
- The SDK uses a browser actor ID or an app-supplied stable actor ID. Its queue is in memory and its retry attempts reuse the original event IDs.
- Trends bucket published events by UTC occurrence date. Funnels use the first selected step in range, strict step ordering, and a deadline measured from entry. Actor journeys show the newest 100 stored events for a single actor in occurrence order.
- Reporting reads may change after late events are published. The ingestion response confirms durable acceptance. The dashboard polls the live events feed every 10 seconds, or every second while there are pending batches.

## Operational scope

Compose runs PostgreSQL and Redis with local volumes. The API, dashboard, and worker run from separate commands. Successful batches keep timing records. Failed batches keep the payload until replay. An open report only shows events already published by its query snapshot.

See the [project handoff](HANDOFF.md) for module owners and [README](README.md) for local setup, replay, and benchmarks.
