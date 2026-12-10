# 4. RS256 JWT access tokens verified with JWKS

**Status:** accepted

## Context

Every service must check who is calling and whether they are an admin, without calling
`auth-service` on each request.

## Decision

- `auth-service` signs short-lived RS256 access tokens (default 15 minutes) and issues rotating
  refresh tokens (default 7 days) stored hashed in Postgres. Passwords are hashed with scrypt.
- Other services verify tokens with `@platform/auth` using the public keys from
  `/.well-known/jwks.json`, which is reachable only on the internal network.
- Roles are `user` and `admin`. Users see only their own videos and jobs; admins see everything
  plus stats.
- The frontend keeps the access token in memory and the refresh token in local storage, refreshes
  once on a `401`, and logs out only when the refresh token is rejected.

## Consequences

- Services verify tokens locally; `auth-service` is not on the hot path.
- Logging out revokes the refresh token, but an access token stays valid until it expires (at
  most 15 minutes).
