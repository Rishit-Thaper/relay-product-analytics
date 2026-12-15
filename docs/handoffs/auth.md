# Auth module

**Source** [auth feature](../../src/modules/features/auth/)

Registration and sign-in validate normalized email and password length, then use salted scrypt for password hashing and verification. The API issues a signed access JWT valid for up to 15 minutes and an opaque refresh token tied to a fixed seven-day session. Configure `JWT_ACCESS_SECRET` with at least 32 bytes. The JWT carries the account and session IDs. The session guard verifies the signature, issuer, audience, expiry, and active session before passing the account ID to project controllers.

PostgreSQL stores SHA-256 hashes of the random refresh tokens. Refresh locks the session and consumes the old credential in the same transaction that issues its replacement. A repeat request within 10 seconds gets `409` and receives no credentials. Reuse after that interval revokes the session. The [console proxy](console-proxy.md) keeps both tokens in HttpOnly cookies. Sign-out revokes the refresh session, invalidates its access tokens, and clears both cookies.

Previously issued opaque `ses_` credentials remain valid up to their original expiry. New clients use the `accessToken` field and the refresh endpoint. The `sessionToken` response field aliases the new access JWT for existing direct callers. Project ingestion still uses a separate write-only key.

Verify expiry, refresh-token hashing and rotation, concurrent refresh, replay revocation, sign-out, and legacy compatibility with the API integration suite.
