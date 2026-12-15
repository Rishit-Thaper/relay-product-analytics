# Relay · Product Analytics

Relay includes a Next.js dashboard, a NestJS API, a BullMQ worker, a TypeScript SDK, and a sample storefront. PostgreSQL stores accepted events and serves the event feed, daily trends, ordered funnels, and actor journeys. Redis carries work for the ingestion worker.

See the [architecture](architecture.md) and [project and module handoffs](HANDOFF.md) for code ownership and operating details.

## Run locally

Use Node.js 22 or newer and Docker Compose. The local PostgreSQL and Redis services bind to ports 55432 and 56379.

Run setup from the repository root. Use `npm ci` or `pnpm install --frozen-lockfile` to install the workspace dependencies. Both commands link the private `@relay/analytics-sdk` package from `packages/sdk`. The build compiles the SDK before the dashboard.

```sh
cp .env.example .env
printf 'JWT_ACCESS_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
docker compose up -d --wait postgres redis
npm ci
npm run db:migrate
npm run build
```

Run `npm run start:api`, `npm run start:worker`, and `npm start` in separate terminals. Open the dashboard at `http://localhost:3000` and use **New project** to register and create your first project. In **Project settings**, copy the ingestion key or use **Open sample storefront** to carry it into the storefront in the same tab. Use the three storefront actions and return to **Events** to inspect the stored events.

Open **Funnels** in the sample project to see four actors enter, three start checkout, and two complete a purchase. Open the final shopper’s **User journey** to see how the timeline orders their late-arriving checkout by occurrence time. In your own project, use the dashboard to run the same reports on your events.

The NestJS API listens on port 4000 by default. Set `DATABASE_URL` for both the API and worker, `JWT_ACCESS_SECRET` for the API, and `REDIS_URL` for the worker. For an existing checkout, add the signing secret to your existing `.env` and rerun the migrations before starting the API. Set `PORT` to change the API's HTTP port. When using a different API origin, set `ANALYTICS_API_URL` in the dashboard's build and start environments so both the ingestion proxy and owner API routes use it. The credentials in `.env.example` are for local development.

## TypeScript SDK

The SDK is a local npm workspace package named `@relay/analytics-sdk`. Build it with `npm run build:sdk`. The storefront imports it from the workspace. To use it in another local project, package it with `npm pack --workspace @relay/analytics-sdk` and install the resulting tarball there.

```ts
import { createAnalytics } from '@relay/analytics-sdk';

const analytics = createAnalytics({
  endpoint: 'https://your-analytics-host.example/v1/events/batch',
  ingestKey: 'ing_…',
  projectId: 'your-stable-relay-project-id',
  onError: error => console.error(error),
});

analytics.track('product_viewed', { productId: 'studio-01' });
await analytics.flush(); // Optional. Pending events normally flush on the SDK timer.
```

The SDK batches events and retries transient failures with the original event IDs. It uses a browser actor ID when local storage is available. Set `projectId` to preserve that ID after ingestion key rotation, or pass `actorId` to supply a stable application ID. The queue lives in memory, so events still queued when a tab closes can be lost. Project ingestion keys have write access only. Keep owner session credentials out of the SDK.

## How reports count

- **Trends** count occurrences of a selected event by UTC day and show zero for days without events.
- **Funnels** count unique actor IDs through two or three ordered events. The first occurrence of step 1 within the selected UTC dates anchors that actor’s attempt. Each following step uses the earliest matching event with a strictly later occurrence time. All steps must finish within the configurable window measured from the first step, including the deadline itself. Step 1 can occur on the last selected day and finish after the selected period. Unrelated events can appear between steps. A second attempt does not restart the clock.
- **User journeys** show the latest 100 events for one actor ID in one project, ordered oldest to newest by when they happened. Open an actor directly from the Events feed to see repeats, detours, and events received late. Actor IDs represent the same user across browsers only when the app supplies the same identifier. A journey can span multiple funnel attempts.
- **Conversion and drop-off** use cumulative counts. Overall conversion is final-step actors divided by first-step actors. Each step uses the previous step as its denominator and reports the difference as drop-off. For a zero denominator, the dashboard displays a dash.

Reports are based on events the platform has received. Counts can change when delayed events arrive or actors complete a funnel while their conversion window is still open.

## REST API

The following routes are on the NestJS port.

| Request | Authentication | Body |
|---|---|---|
| `POST /v1/auth/register` | None | `email` and `password` (12–128 characters) |
| `POST /v1/auth/sign-in` | None | `email` and `password` |
| `POST /v1/auth/refresh` | Refresh token | |
| `POST /v1/auth/sign-out` | Refresh token | |
| `POST /v1/projects` | Session token | `name` |
| `GET /v1/projects` | Session token | |
| `POST /v1/projects/:projectId/rotate-key` | Session token | |
| `POST /v1/events/batch` | Ingestion key | `events` array |
| `GET /v1/projects/:projectId/events?limit=25` | Session token | |
| `GET /v1/projects/:projectId/event-names` | Session token | |
| `GET /v1/projects/:projectId/trends?event=product_viewed&from=2026-01-01&to=2026-01-07` | Session token | |
| `GET /v1/projects/:projectId/funnel?first=product_viewed&second=checkout_started&third=purchase_completed&from=2026-01-01&to=2026-01-07&windowHours=24` | Session token | |
| `GET /v1/projects/:projectId/journey?actor=shopper-1` | Session token | |
| `GET /health` | None | |

Registration and sign-in return a signed `accessToken` valid for up to 15 minutes and an opaque `refreshToken` belonging to a seven-day session. Send the access token as `Authorization: Bearer …` for project and report requests. The `sessionToken` response field is an alias for the access token for existing API callers.

Send the refresh token as the bearer credential to `/v1/auth/refresh` and replace both tokens with the response. PostgreSQL stores the refresh-token hash, and each successful refresh consumes the previous token. A duplicate request within 10 seconds gets `409`. Later reuse of that token revokes the session. Sending the refresh token to `/v1/auth/sign-out` revokes the session and invalidates its access tokens. The dashboard handles refresh through HttpOnly cookies.

Project creation and rotation return a separate ingestion key. The API stores only its hash, and rotating the key revokes the old key.

```sh
curl -i http://localhost:4000/v1/events/batch \
  -H "Authorization: Bearer $INGEST_KEY" \
  -H 'Content-Type: application/json' \
  -d '{
    "events": [{
      "eventId": "7ab4eea3-9d2d-4769-8f36-559507035c78",
      "name": "product_viewed",
      "actorId": "shopper-1",
      "occurredAt": "2026-01-01T15:00:00.000Z",
      "properties": { "productId": "101" }
    }]
  }'
```

A `202` response means the batch was durably accepted, including any previously accepted events in the batch. Events appear in the feed and reports after the worker commits them. Retry with the same event IDs. PostgreSQL preserves the first accepted version of each event per project. The limits are 100 events per batch, 256 KiB per JSON request, and 120 valid batches per project per minute. A rate-limited response includes `Retry-After` in seconds.

## Ingestion and recovery

1. The API validates the batch and commits new events to a PostgreSQL staging table before returning `202`. The API can accept events while either Redis or the worker is unavailable.
2. The worker process leases pending batches for 10 seconds and sends their IDs to BullMQ. If dispatch stops after a lease or a queue job goes missing, the database batch becomes eligible for dispatch again when the lease expires.
3. A worker writes the batch to the analytics table, preserves its API receipt timestamp, and clears the staged payload in a single transaction. Repeated jobs are safe because the worker checks batch state and the events table enforces a unique project and event ID.
4. A publication failure rolls back the batch and is retried after one second and again after another two seconds. After three failed attempts it stays in PostgreSQL for operator replay. The Events feed shows pending and failed batch counts for the current project.

For a local recovery check, stop the worker or run `docker compose stop redis`, send an event, and confirm the API accepts it. Restart the worker or Redis and check that the event appears once in the feed. The Events tab checks every 10 seconds, or every second while there are pending batches. Its **Refresh** button checks immediately.

An operator can find replay candidates in PostgreSQL and schedule one after correcting its failure.

```sql
SELECT id, project_id, received_at, failures, last_error_code
FROM ingestion_batches
WHERE failed_at IS NOT NULL
ORDER BY failed_at;
```

```sh
npm run replay:batch -- <batch-id>
```

Successful batches keep their small timing records in PostgreSQL. A failed batch keeps its staged events until it can be replayed.

## Verify

Run the SDK tests and API integration suite against local or dedicated PostgreSQL and Redis services. The API tests use a temporary database schema and a unique Redis queue prefix.

```sh
TEST_DATABASE_URL=postgresql://analytics:analytics_dev@127.0.0.1:55432/analytics \
TEST_REDIS_URL=redis://127.0.0.1:56379 npm test
```

## Ingestion benchmark

The benchmark sends 5,000 events in 100 HTTP batches with eight concurrent clients. It reports HTTP acceptance latency separately from the elapsed time between PostgreSQL receipt and worker completion. It checks that all 5,000 events are published.

```sh
npm run build:api
BENCHMARK_DATABASE_URL=postgresql://analytics:analytics_dev@127.0.0.1:55432/analytics \
BENCHMARK_REDIS_URL=redis://127.0.0.1:56379 node scripts/ingestion-benchmark.cjs
```

One local run accepted about 3,186 events per second. HTTP acceptance took 102 ms at p50 and 228 ms at p95. Receipt to worker completion took 568 ms at p50 and 707 ms at p95. Worker completion timings exclude the dashboard's refresh interval.

## PostgreSQL baseline

Run the benchmark against a local or dedicated PostgreSQL database. It creates a temporary schema, generates four events for each actor, verifies the results, and reports median database execution time across nine warm runs per query. It leaves application data untouched.

```sh
npm run build:api
BENCHMARK_DATABASE_URL=postgresql://analytics:analytics_dev@127.0.0.1:55432/analytics node scripts/benchmark.cjs
```

One local run on PostgreSQL 17.12 used 100,000 synthetic events for 25,000 actors. The checkout result was 25,000 → 18,750 → 12,500.

| Query | Median database execution |
|---|---:|
| Seven-day daily trend | 10.3 ms |
| Three-step checkout funnel | 432.2 ms |
| One actor’s journey | 0.02 ms |

These timings exclude HTTP, network, and rendering time. The seeded actor journeys have four events each.
