# Next.js console proxy

**Source** [console route](../../apps/dashboard/src/app/api/console/), [proxy helpers](../../apps/dashboard/src/app/api/_lib/), and [server auth](../../apps/dashboard/src/features/auth/lib/)

Browser hooks call the same-origin `/api/console/*` routes. The route allowlist chooses the upstream path, method, and permitted query fields. The common helper reads the access cookie, validates request bodies and responses with Zod, calls NestJS, and sends a private no-store reply. NestJS verifies owner credentials and ownership on every protected call.

The auth routes exchange credentials with NestJS and set secure-on-HTTPS, strict HttpOnly cookies for the access JWT and refresh token. The browser JavaScript receives the account ID. After an unauthorized protected request, the shared client coordinates one refresh per tab and retries the request once it has a new access cookie. If another tab has rotated the credential, the client briefly retries with the browser's updated cookies. Sign-out revokes the upstream session before clearing cookies.

Keep changes to `ANALYTICS_API_URL` consistent across Next.js build and runtime. Verify sign-in, expiration and refresh, sign-out, and the separate storefront path that sends events with an ingestion key.
