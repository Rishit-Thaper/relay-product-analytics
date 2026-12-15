# Auth module

**Source** [auth feature](../../src/modules/features/auth/)

Register and sign-in are public NestJS routes. The credentials DTO trims and normalizes email and validates the password length. The service hashes passwords with salted scrypt. Registration inserts the account and its first session in the same PostgreSQL transaction. Sign-in compares derived keys with a timing-safe comparison and returns an opaque 24-hour session. The repository persists only the session hash.

Protected controllers use `SessionGuard` and `CurrentAccountId`. The guard reads a `ses_` bearer credential and resolves the unexpired account in PostgreSQL. Public ingestion uses the separate `ing_` credential type. Never trust an account ID supplied by a request body.

The [console proxy](console-proxy.md) sets or clears the HttpOnly cookie. Dashboard sign-out clears that cookie. A direct API bearer token remains valid until expiry. Verify register, sign-in, invalid credentials, and credential separation with the existing API integration suite.
