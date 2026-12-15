# Relay project handoff

Relay lets a developer register a project, connect an app with a write-only ingestion key, and inspect the resulting events, daily trends, user journeys, and checkout funnel. The sample dashboard is available before sign-in.

Start with the [architecture](architecture.md) for the process and data flow. Use the [README](README.md) to run the app, call the REST API, replay failures, and reproduce the benchmarks.

## Local workflow

1. Copy `.env.example` to `.env`, set the API's JWT signing secret as shown in the README, and start Docker Compose with PostgreSQL and Redis.
2. From the repository root, install with `npm ci` or `pnpm install --frozen-lockfile`. Then run `npm run db:migrate` and `npm run build`.
3. Run `npm run start:api`, `npm run start:worker`, and `npm start` in separate terminals.
4. Open port 3000. Create a project, open the sample storefront from Project settings, and complete the demo checkout.
5. Open Events, follow an actor into User journey, and run the checkout funnel. With a fresh project and a single completed checkout, each funnel step should show one actor.

## Module handoffs

| Module | Handoff |
| --- | --- |
| Owner accounts, credentials, and sessions | [Auth](docs/handoffs/auth.md) |
| Project ownership, keys, and recent events | [Projects](docs/handoffs/projects.md) |
| Event acceptance and staging | [Ingestion API](docs/handoffs/ingestion.md) |
| Dispatch, publication, retries, and replay | [Worker](docs/handoffs/worker.md) |
| Trends, funnels, and timelines | [Analytics](docs/handoffs/analytics.md) |
| PostgreSQL connections, migrations, and health | [Database and health](docs/handoffs/database.md) |
| Browser client state and dashboard UI | [Dashboard](docs/handoffs/dashboard.md) |
| Cookie handling and Next.js API routes | [Console proxy](docs/handoffs/console-proxy.md) |
| Embeddable TypeScript client | [SDK](docs/handoffs/sdk.md) |
| Checkout integration and sample events | [Storefront](docs/handoffs/storefront.md) |
| Runtime, tests, and benchmarks | [Operations](docs/handoffs/operations.md) |

## Maintenance notes

The supplied conventions were adapted in [AGENTS.md](AGENTS.md). Relay uses PostgreSQL with SQL migrations, UUIDs, signed JWT access paired with opaque refresh credentials, a CSS theme, and versioned API response bodies. It applies class-validator DTOs and response serialization on the backend, and feature-level Zod schemas, React Hook Form, and TanStack Query on the dashboard. Repository-specific framework conventions from the source applications, including the ORM, identity provider, role themes, and external notes vault, do not apply here.

When an event is missing, check the project first, then the API receipt, the Events feed's pending and failed counts, the worker, and finally the report filters. A `202` can precede visibility by design. Sample data, local benchmark results, and Cloud preview access do not describe a public production deployment.
