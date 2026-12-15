# Database and health

**Source** [database infrastructure](../../src/database/), [health controller](../../src/modules/utilities/health/health.controller.ts), and [SQL migrations](../../db/migrations/)

The global NestJS database module exposes one PostgreSQL pool per API process. The worker creates its own pool. Use the transaction helper for an operation that needs one connection and commit boundary. The health endpoint checks access to both the published and pending event tables.

Migration 001 creates owner accounts, legacy sessions, projects, and the published event table. Migration 002 adds access paths for reports and timelines. Migration 003 adds durable batches and pending events. Migration 004 adds refresh sessions and hashed refresh credentials. Run `npm run db:migrate` before starting a new build. The runner tracks applied files and serializes migration transactions with an advisory lock. Add new migrations in order and leave applied migrations intact.

The SDK event ID is unique within a project in both staging and publication. The application holds the project lock across movement between those tables. Reporting SQL uses bound parameters and UTC occurrence timestamps.
