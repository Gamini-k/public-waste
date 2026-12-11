# CleanCity Public Waste Management

A React, Vite, and TypeScript public waste management system with Supabase
authentication, a citizen portal, and role-protected admin and worker complaint
workflows.

## Design system

The dark emerald visual tokens and global typography live in `src/index.css`.
Reusable accessible controls are exported from `src/components/ui/index.ts`;
the interactive catalog is available at `/system`. Use the shared `Button`,
`Card`, `TextField`, `SelectField`, `Modal`, `StatusBadge`, `DataTable`,
`Notification`, and feedback components rather than creating page-specific
variants.

Page transitions, scroll reveals, hover feedback, and the sample counter use
Framer Motion and honor reduced-motion preferences. The decorative Three.js
scene is code-split, only loaded near the hero on motion-enabled tablet/desktop
viewports, and has a non-WebGL fallback; smaller screens use the lightweight
static illustration.
Design-catalog values and rows are explicitly static previews.

## Requirements

- Node.js 24 or later
- npm

## Run locally

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Supabase environment values are optional for the public UI. To configure them:

1. In the Supabase Dashboard, open your project and go to **Project Settings >
   API** to copy its **Project URL**.
2. Go to **Project Settings > API Keys** and copy a **Publishable key** (it
   starts with `sb_publishable_`). Do not copy a secret or service-role key.
3. In the VS Code terminal at the project root, run `Copy-Item .env.example
.env`, then open `.env` and replace both example values.
4. Restart the Vite dev server after saving `.env`.

The required variable names are `VITE_SUPABASE_URL` and
`VITE_SUPABASE_PUBLISHABLE_KEY`.

Only the publishable key belongs in this browser app. Never add a service-role
or secret key to a `VITE_` variable. The database connectivity check is a
read-only `GET` of the Supabase REST API root; it creates no tables and reads no
application records. See `src/services/index.ts` for auth and database services.

## Supabase database migrations

Migrations are forward-only and preserve existing complaint data. The workflow
migration replaces status check constraints to add the `verified` state; it
does not drop tables or rows. Apply each migration once, in filename order, to
the intended Supabase project:

1. In the Supabase Dashboard, open **SQL Editor > New query**.
2. Open each `.sql` file under `supabase/migrations/`, paste its full contents
   into a separate query, and run them in order:
   `20261211180000_core_identity.sql`,
   `20261211180100_complaint_collection.sql`,
   `20261211180200_schedules_feedback_audit.sql`,
   `20261211180300_rls_storage_hardening.sql`,
   `20261211180400_auth_profile_metadata.sql`,
   `20261211180500_citizen_dashboard_read_rpc.sql`,
   `20261211191600_complaint_workflow.sql`.
3. Confirm each query succeeds before running the next. Do not rerun an already
   applied migration; these are forward-only migrations, not reset scripts.

Applying with SQL Editor does not mark the files as applied in Supabase CLI
migration history. Baseline the schema before a later CLI `db push`; do not
blindly push these already-applied files.

The first account created through Supabase Auth receives the `citizen` role.
After that account has a profile, a project owner can promote that specific
account to the initial admin in SQL Editor by replacing the email below:

```sql
UPDATE public.profiles
SET role = 'admin'
WHERE email = lower('your-admin-email@example.com');
```

Verify that exactly one row was updated. Role and account-status changes are not available as direct table updates.
After Phase 7, active admins can use the database-verified
`pwm_admin_set_profile_access` function to assign citizen/worker access;
administrator assignment remains a project-owner operation. Phase 7 creates a
private evidence bucket with scoped object policies.

## Authentication setup

1. Apply `20261211180400_auth_profile_metadata.sql` after the Phase 7 migration.
   The Auth trigger creates each profile from validated signup metadata and
   always uses the database default `citizen` role. It ignores any submitted
   role or account-status metadata.
2. In **Authentication > URL Configuration**, set the Site URL to the local
   origin (`http://localhost:5173`) during development. Add
   `http://localhost:5173/login` and
   `http://localhost:5173/reset-password` to the allowed redirect URLs. Add the
   equivalent exact URLs for the deployed Vercel origin.
3. In **Authentication > Providers > Email**, enable email/password sign-in and
   configure email confirmation as required by the project. Registration
   requests confirmation; the app supports both confirmation-required and
   immediate-session configurations.
4. Put only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in the
   ignored local `.env` file, then run `npm run dev`. Password recovery sends a
   link to `/reset-password`; users can request another link at
   `/forgot-password`.

Public registration has no role selector. An active admin can search active
citizen accounts and provision a worker from the Admin dashboard. That
database-verified operation changes the role and creates the employee record
atomically; the user should sign in again to refresh their role. Provision the
initial admin through a trusted project-owner operation in the Supabase SQL Editor; there is no
service-role key or admin bootstrap credential in the browser app. Route role
checks improve navigation only; PostgreSQL RLS remains the authorization
boundary. The citizen dashboard uses the scoped
`pwm_get_citizen_collection_records` RPC to retrieve resolution evidence only
for an active citizen's own resolved complaint; it does not expose worker
assignment identity.

The complaint workflow is database-driven:

1. Citizen submission creates a database-generated unique complaint number and
   starts the complaint in `submitted`.
2. An active admin verifies or rejects the report. Rejection requires a reason.
3. An active admin assigns a verified complaint to an available worker. A
   complaint can have only one active task; assignment and cancellation are
   recorded in history.
4. The assigned worker starts the task, records collected quantity, and uploads
   private completion evidence. The collection record and task completion are
   written atomically in PostgreSQL.
5. An active admin verifies the stored after-image and resolution note before
   moving the complaint to `resolved`.

Authenticated clients cannot directly edit complaint priority/status/rejection
fields, create collection tasks, or write collection records. The database
validates state transitions and every privileged workflow RPC checks the
active profile role independently of frontend route state. Admin complaint
filters include search, category, ward, priority, status, and submitted-date
range.

## Database permission matrix

| Principal                       | Allowed access                                                                                                                                                                                                                                                                   |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public/anonymous                | Read wards, active waste categories, and scheduled collection dates. No profile, complaint, task, notification, feedback, audit-log, or evidence access.                                                                                                                         |
| Citizen                         | Read their profile and complaints; update only their name, phone, and address; create complaints as themselves; read their notifications and mark them read; submit one rating for their own resolved complaint; upload/read evidence only for their own eligible complaint.     |
| Worker                          | Read only assigned tasks and necessary complaint evidence; start assigned tasks and submit private completion evidence through database-verified functions. Workers cannot assign tasks or directly change task/complaint status.                                                |
| Admin                           | Read/manage complaints, workers, assignments, wards, categories, and schedules; read authorized analytics and activity logs; view evidence for authorized complaints/tasks. Review, assignment, priority, cancellation, and resolution functions verify an active admin profile. |
| Trusted server (`service_role`) | Bypasses RLS for trusted server-side workflows only. Never use its key in the browser or a `VITE_` variable.                                                                                                                                                                     |

Evidence upload paths must follow
`citizens/<auth-user-id>/<complaint-id>/<filename>` or
`workers/<auth-user-id>/<task-id>/<filename>`. Workers may upload only to an
assigned in-progress task. Uploads are append-only for browser roles; use
`upsert: false`. Completion is accepted only when the after-image object exists
in the private bucket. Status and assignment history are append-only, and
complaint status changes notify the citizen in the same database transaction.
Keep `pwm_private` out of the PostgREST exposed schemas list.

## Checks

```powershell
npm run lint
npm run format:check
npm run build
```

## Supabase Edge Functions (Phase 13)

The backend functions under `supabase/functions/` authenticate the incoming Supabase
access token, verify the active profile role, validate JSON input with Zod, and then
delegate transactional workflow changes to the existing PostgreSQL RPCs. The service
role key is used only inside trusted Edge Function execution and must never be added
to a `VITE_` variable or committed to the repository.

Install and authenticate the Supabase CLI, link the intended project, then configure
the server-only secrets:

```powershell
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase secrets set SUPABASE_URL="https://<project-ref>.supabase.co" SUPABASE_ANON_KEY="<publishable-or-anon-key>" SUPABASE_SERVICE_ROLE_KEY="<service-role-key>"
```

Deploy each function after applying the database migrations:

```powershell
$functions = @(
  'create-complaint', 'verify-complaint', 'assign-worker',
  'update-complaint-status', 'start-collection', 'complete-collection',
  'create-notification', 'get-dashboard-analytics', 'manage-worker',
  'generate-report'
)
foreach ($function in $functions) { npx supabase functions deploy $function }
```

The browser calls functions through the authenticated Supabase client. For local
function development, run `npx supabase functions serve <function-name>` only after
setting the equivalent local secrets in a protected environment. Never paste a
service-role key into frontend code, `.env.example`, browser storage, or a public log.

## Maps and private evidence storage (Phase 14)

Apply `20261211191800_phase14_storage.sql` after the existing migrations. It creates
the private `complaint-images`, `collection-before-images`, and
`collection-after-images` buckets with MIME, size, ownership, signed-read, and
authorized-delete policies. The existing `pwm-complaint-evidence` bucket remains in
place for previously stored workflow evidence.

Maps use Leaflet with OpenStreetMap tiles and visible attribution. Location capture is
opt-in through the browser permission prompt; map clicks are also explicit. The app
does not use `watchPosition`, background tracking, fabricated ward boundaries, or
invented ward coordinates. Ward markers appear only when real coordinates are added
to the database in a future schema change.

## Realtime notifications (Phase 15)

Apply `20261211191900_phase15_realtime.sql` after the prior migrations. It adds the
`notifications`, `complaints`, and `collection_tasks` tables to the
`supabase_realtime` publication and creates admin alerts for new complaints and
submitted collection completions. Realtime delivery remains subject to the existing
RLS policies; client subscriptions are filtered to the authenticated user's rows
where a user ownership column exists, and channels are removed when components
unmount.

The project does not currently claim web push support. Browser push would require a
configured push provider, service worker, VAPID credentials, and an explicit browser
permission flow.

## Project structure

```text
src/
  assets/                 Images and other imported assets
  components/
    common/               Shared UI foundations, including error handling
    dashboard/            Citizen, admin, and worker dashboard modules
    forms/                Shared form components
    layout/               Public and application navigation shells
    ui/                   Reusable controls and feedback patterns
    visuals/              Lazy-loaded environmental scene
  context/                React context providers
  hooks/                  Reusable React hooks
  layouts/                Page-level layout foundations
  lib/                    Third-party client setup
  pages/
    admin/                Admin route
    citizen/              Citizen route
    public/               Landing page and account/policy placeholders
    system/               Interactive design-system catalog
    worker/               Worker route
  services/               Backend and external service integrations
  styles/                 Additional global styles
  types/                  Shared TypeScript domain types
  utils/                  Pure utility functions
supabase/
  functions/              Supabase Edge Functions
  migrations/             Database migrations
```

## Important files

- `src/App.tsx` — React Router route definitions.
- `src/pages/public/HomePage.tsx` — responsive public landing page and sections.
- `src/components/layout/PublicSiteLayout.tsx` — public navigation and legal footer.
- `src/pages/public/LoginPage.tsx` and `src/pages/public/RegisterPage.tsx` — validated Supabase authentication forms.
- `src/context/AuthContext.tsx` — persistent session state and database-loaded profile.
- `src/components/common/RequireRole.tsx` — authenticated role-based route gate; RLS remains authoritative.
- `src/services/authService.ts` — Supabase sign-in, signup, reset, profile, and logout operations.
- `supabase/migrations/20261211180400_auth_profile_metadata.sql` — secure Auth-trigger profile creation for registration fields.
- `src/pages/citizen/CitizenPage.tsx` — citizen-only responsive dashboard and module navigation.
- `src/services/citizenService.ts` — RLS-scoped citizen complaint, schedule, feedback, notification, and profile operations.
- `supabase/migrations/20261211180500_citizen_dashboard_read_rpc.sql` — citizen-owned resolved-complaint completion details.
- `src/components/dashboard/admin/AdminComplaintManagement.tsx` — searchable admin complaint queue, workflow actions, evidence review, and audit history.
- `src/components/dashboard/worker/WorkerTaskManagement.tsx` — assigned-task lifecycle, private evidence uploads, and completion submission.
- `src/services/complaintWorkflowService.ts` — role-scoped workflow queries and database RPC calls.
- `supabase/migrations/20261211191600_complaint_workflow.sql` — verified state, assignment history, transactional workflow functions, notifications, and transition guards.
- `src/components/visuals/LazyEnvironmentVisual.tsx` — responsive 3D scene loader and fallback.
- `src/components/layout/AppLayout.tsx` — shared navigation and page shell.
- `src/components/common/ErrorBoundary.tsx` — visible fallback for render errors.
- `src/lib/supabase.ts` — lazily initializes the Supabase client and reports missing configuration.
- `src/types/waste.ts` — reusable waste-report and role types.
- `vite.config.ts` — Vite, React, and Tailwind CSS Vite integration.
- `eslint.config.js` and `.prettierrc.json` — linting and formatting configuration.
- `.env.example` — names and placeholders for local Supabase environment variables.
