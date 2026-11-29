# Security

## Threat model (one line)

An anonymous or signed-in user, or someone holding a stolen or forged token, tries to read or change offer data or grant themselves a privileged role; a leaked credential or dependency must not expose the whole system.

## Controls

Status: **Done** is built and tested in Phase 2.0. **Planned** is not built yet.

| Control                                       | How                                                                                                                          | Status                                              |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Authentication                                | Firebase ID token in `Authorization: Bearer`, verified server-side with `firebase-admin`. No cookies, so no CSRF surface.    | Done                                                |
| Authorization (roles)                         | `role` custom claim set only by `npm run grant-role`. Missing or invalid claim means `candidate`. `requireRole` returns 403. | Done                                                |
| Roles cannot be self-assigned                 | Custom claims are writable only with Admin credentials.                                                                      | Done                                                |
| Error hygiene                                 | One error handler. Generic messages, request id, no stack, no provider text.                                                 | Done                                                |
| Input validation                              | zod, strict mode, unknown fields rejected, error messages never echo values.                                                 | Done (helper). Applied to routes as they are added. |
| Body size limit                               | 64 KB, 413 beyond that.                                                                                                      | Done                                                |
| Security headers (API)                        | `hono/secure-headers`, CSP `default-src 'none'`, `Cache-Control: no-store`.                                                  | Done                                                |
| Security headers (web)                        | Strict CSP, nosniff, Referrer-Policy, Permissions-Policy, HSTS in `vercel.json`.                                             | Done                                                |
| No inline script or style                     | Build output checked in tests.                                                                                               | Done                                                |
| CORS                                          | Off by default (one origin). Exact origins only when configured. No credentials.                                             | Done                                                |
| Request ids and logs                          | Server-generated id, structured logs with ids only, no personal data. Client ids are ignored.                                | Done                                                |
| Fail-fast configuration                       | Pure `loadConfig`. One message naming variables, never values.                                                               | Done                                                |
| Secrets out of git                            | `.gitignore` for keys and env files, local `npm run secrets:scan`, gitleaks in CI.                                           | Done                                                |
| Firestore deny-all                            | `firestore.rules` denies all client access. The server uses the Admin SDK.                                                   | Done (no collections yet)                           |
| Enforced layer boundaries                     | Lint fails on forbidden imports.                                                                                             | Done                                                |
| Dependency hygiene                            | Dependabot weekly. `npm audit --audit-level=high` in CI.                                                                     | Done                                                |
| Rate limiting and abuse controls              | Per-user and per-IP limits on sensitive routes.                                                                              | Planned                                             |
| Field-level encryption of sensitive values    | `FIELD_ENCRYPTION_KEY`, `HMAC_PEPPER` reserved.                                                                              | Planned                                             |
| Audit log of moderation and consent decisions | Append-only record.                                                                                                          | Planned                                             |
| Upload scanning and file-type checks          | Needed before any upload feature.                                                                                            | Planned                                             |
| Firestore rules tests with the emulator       | Later phase.                                                                                                                 | Planned                                             |

## Known limitations

- **Token revocation is not checked.** `verifyIdToken` runs without `checkRevoked` to avoid a network call per request. A signed-out or disabled user's token stays valid until it expires (up to one hour). Revoking a role also waits for the token to refresh.
- **Role changes need a token refresh.** After `grant-role`, the user must sign out and in, or press "Refresh session". The old token keeps the old role until then.
- **The service-account key is long-lived.** Anyone holding it has Admin access to the Firebase project. Keep it out of the repository and rotate it if in doubt (see below).
- **Client-side role checks are not security.** They hide links and show a "no access" page. The server is the control.
- **Account creation reveals whether an email is registered.** Firebase returns "email already in use". The sign-in error does not reveal it.
- **Firebase web config is public by design.** `VITE_FIREBASE_*` values identify the project. Do not rely on hiding them. Restrict the API key to your domains in the Google Cloud console if you want to narrow its use.
- **reCAPTCHA Enterprise enforcement is not supported under the current CSP.** If you turn on email and password protection with reCAPTCHA in Firebase, add the reCAPTCHA hosts to the CSP and test again.
- **Dependencies.** `@firebase/firestore` pins an older `@grpc/grpc-js` that has known advisories. `package.json` overrides it to the patched version `firebase-admin` already uses. The browser build never loads gRPC.
- **Synthetic data only.** Do not use real personal data. Controls for real data (retention, deletion, encryption at rest beyond Firebase defaults) are not designed yet.

## If a key is ever exposed

Delete it in the Firebase console, create a new key, update `.env.local` and Vercel.

In detail:

1. Firebase console, Project settings, Service accounts, Manage service account permissions (opens Google Cloud), Keys. Delete the exposed key.
2. Create a new key. Base64-encode it without printing it: `base64 -i key.json | tr -d '\n' > /tmp/b64` then paste into `.env.local` as `FIREBASE_SERVICE_ACCOUNT_B64`.
3. Update the same variable in the Vercel dashboard (Project, Settings, Environment Variables) and redeploy.
4. Store the new JSON file outside the repository (for example `~/.secrets/offer-trust/`), never in the project folder.
5. If the key was committed or pushed, treat it as public: step 1 is mandatory, and rewrite or delete the history. Check the Google Cloud audit logs for use you do not recognise.

## Reporting a vulnerability

This is a demonstration project with synthetic data. Open a private security advisory on the repository, or contact the maintainer directly.
