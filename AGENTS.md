# Working in Relay

Read [architecture.md](architecture.md) for process and data boundaries and [HANDOFF.md](HANDOFF.md) for the module map and local workflow.

## NestJS

- Wire features in `src/app.module.ts`. Put each domain under `src/modules/features/<domain>/` with separate module, controller, service, DTO, and repository files where relevant.
- Controllers own transport concerns. Use guards for credentials, DTOs and pipes for input, and response DTOs to expose public fields. Keep authorization and business decisions in services. Keep SQL in repositories and use bound parameters.
- Use `class-validator` and `class-transformer` for backend DTOs. The global validation pipe rejects unknown fields on typed bodies and query objects. Shared validation helpers belong in `src/shared/validation/`.
- Use the existing PostgreSQL transaction wrapper and SQL migration runner. Preserve per-project write locks, the unique event keys, the lease and retry boundaries, and the separation between API acceptance and worker publication.
- Preserve the v1 response fields and error statuses. Validate project and event UUIDs at the boundary. Add a new contract version if a change breaks an existing integration.
- Use signed owner access tokens, rotating opaque refresh tokens with only hashes persisted, and write-only project ingestion keys. Resolve owner identity from the session guard. Scope every project read or update to that owner. Resolve ingestion credentials under the staging transaction's project lock.

## Next.js

- Keep `src/app/` for routes and layout. Put feature components, hooks, and Zod schemas in `src/features/`. Put reusable UI and API infrastructure in `src/shared/`.
- Keep authenticated reads client-side behind TanStack Query hooks. Define keys in `src/shared/lib/queryKeys.ts`, invalidate related queries after mutations, and cancel obsolete requests.
- Validate forms with React Hook Form and Zod. Keep validation schemas in the owning feature and reuse its inferred types. Keep submission and error feedback near the form.
- The console proxy authenticates routes next to the data and validates responses. Keep both owner credentials in HttpOnly cookies and keep upstream fetch helpers server-only.
- Use the semantic CSS tokens and responsive layouts in `src/theme/`. Keep table overflow inside the panel. Keep sample data clearly labelled and isolated from API results.

## Verification

Run the production build and the existing SDK, PostgreSQL, and Redis suite before handoff. Run a browser check for changes that cross the storefront, dashboard, and API. Keep example data synthetic. Update the module handoffs when ownership, commands, or operational behavior change.
