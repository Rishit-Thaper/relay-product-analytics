# Next.js console proxy

**Source** [console route](../../apps/dashboard/src/app/api/console/), [proxy handlers](../../apps/dashboard/src/app/api/_lib/), and [server auth](../../apps/dashboard/src/features/auth/lib/serverAuth.ts)

Browser hooks call the same-origin `/api/console/*` routes. The route allowlist chooses the upstream path, method, and permitted query fields. The common helper reads the HttpOnly session, validates relevant request bodies with Zod, calls NestJS, validates the upstream response, and sends a private no-store reply. The route forwards upstream HTTP errors. An expired owner session clears the cookie and causes the client to recheck project access.

The auth handlers exchange credentials with NestJS and return only the account ID to browser JavaScript. The bearer value stays in the cookie. NestJS still authenticates each protected request and checks owner access. The public ingestion rewrite is separate and uses an ingestion key directly.

Keep changes to `ANALYTICS_API_URL` consistent across Next.js build and runtime. Verify unauthenticated reads, valid session forwarding, and the direct storefront ingestion path.
