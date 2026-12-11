# Phase 17 Test Report

Date: 2026-12-11 (Asia/Calcutta)

## Automated checks

| Check                               | Result        | Evidence                                               |
| ----------------------------------- | ------------- | ------------------------------------------------------ |
| ESLint                              | Passed        | `npm.cmd run lint`                                     |
| Prettier                            | Passed        | `npm.cmd run format:check`                             |
| TypeScript and production build     | Passed        | `npm.cmd run build`                                    |
| Static security/authorization tests | Added         | `npm.cmd test`                                         |
| Dependency vulnerability audit      | Not completed | npm audit registry endpoint failed in this environment |

The static tests cover browser secret exposure, protected role routes, required Edge Function entry points, private storage declarations, Realtime publication declarations, RLS migration presence, upload validation, unsafe HTML injection, and continuous GPS tracking.

## Fixed in Phase 17

- Added repeatable Node test coverage for the highest-risk repository security boundaries.
- Code-split the administrator route so Recharts and administrator modules are not loaded for public, citizen, or worker sessions.
- Confirmed no service-role credential is read from browser environment variables or source code.

## Live test status

The following require a configured Supabase project, browser automation/device matrix, and deployed Edge Functions, none of which are available in this workspace: citizen/worker/admin login flows, password reset, cross-user RLS attempts, storage-policy enforcement, session expiry, real image uploads, Realtime delivery, mobile/tablet/desktop rendering, map tile behavior, 3D rendering, CSV downloads, and end-to-end complaint/task completion.

These are reported as not executed, not passed. No production-readiness claim is made until they run against a configured deployment.

## Remaining limitations

- `npm audit` could not reach the npm advisory endpoint, so dependency risk remains unverified.
- Edge Functions are statically checked only; Deno/Supabase CLI are not installed locally for isolated function execution.
- Analytics intentionally caps client-side source rows for bounded requests; production-scale deployments should use the server analytics/report functions and database indexes.
- Vite may still report large third-party chunks (Three/Recharts) in the production build; route splitting reduces their initial loading scope but does not remove those features.
