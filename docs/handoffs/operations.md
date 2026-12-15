# Operations

**Source** [Compose](../../compose.yaml), [tests](../../test/), and [scripts](../../scripts/)

The [README](../../README.md) contains the setup commands and benchmark inputs. Compose exposes PostgreSQL and Redis on loopback, using local volumes. NestJS handles ingestion and report HTTP calls, Next.js serves the dashboard, and the worker should be a separately supervised process.

- Apply migrations before restarting the processes.
- Deploy the API and dashboard together when their authentication contract changes. Set the API signing secret before starting it.
- Run the production build and automated tests before release. The integration tests use an isolated PostgreSQL schema and Redis prefix.
- To investigate missing data, check the API health route, staging and retry state, worker logs, and finally report filters.
- Run the report benchmark for database query timing or the ingestion benchmark for HTTP acceptance and worker completion. These local synthetic measurements measure different parts of the pipeline.
- A Redis restart test should leave the API accepting batches and publish each accepted event once after recovery.
