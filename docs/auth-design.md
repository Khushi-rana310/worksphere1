# Authentication design

- Access tokens are JWTs valid for 15 minutes and contain `userId`, `orgId`, `role`, and `isPlatformAdmin`.
- Refresh tokens are random 48-byte values stored only as SHA-256 hashes and expire after 7 days.
- Refresh rotation revokes the presented token before issuing its replacement, limiting the usefulness of a stolen token.
- Reuse detection revokes every token in the family when a previously used token is presented, containing replayed credentials.
- Tokens are kept out of `localStorage`; the refresh token is an `httpOnly`, `SameSite=Lax` cookie to reduce script access and XSS exposure.
- Known limits: access-token revocation waits for expiry, refresh sessions are not device-labelled, and CSRF protection beyond SameSite cookies is not included yet.
