# Sample Data Report

## Status: live access restored; sample insertion pending

The Supabase dashboard's `JWT failed verification` error cleared after refreshing the expired GitHub dashboard session. A read-only query now succeeds against the requested live project, `xgdqakaopidpjknkhind`. The preloaded SQL migration query was canceled without execution; no migration or data change was made.

The live schema was inspected before any write. The project contains the app's `wards`, `profiles`, `workers`, `complaints`, `waste_categories`, `collection_tasks`, `collection_records`, `collection_schedules`, `ward_admins`, `complaint_status_history`, and `collection_assignment_history` tables. The live columns include `wards.ward_code`, complaint coordinates and timestamps, worker ward assignment, collection task assignment, and schedule worker/route fields.

The live database currently has 3 profiles, all with role `citizen`, and 0 wards, 0 workers, 0 complaints, and 0 collection tasks. The 11 waste categories already exist. No active app Super Admin profile is available to run the existing authenticated staff-account workflow. Creating worker or ward-admin accounts by inserting role/profile rows directly would bypass that workflow, so those accounts and dependent tasks were not fabricated.

## Created record counts

| Record type | Inserted |
| --- | ---: |
| Wards | 0 |
| Citizen Auth accounts / profiles | 0 |
| Worker Auth accounts / worker records | 0 |
| Complaints | 0 |
| Collection tasks / records / schedules | 0 |
| Total | 0 |

No existing data was deleted or overwritten. RLS was not disabled. No Auth records or passwords were created. The SQL Editor was used only for read-only schema and count inspection.

## Requested demo login credentials

The common password for all newly created demo accounts, including the Super Admin, Ward Admins, Workers, and Citizens, is `Qwerty123`. **No demo accounts have been provisioned yet, so none of the addresses below are currently confirmed as working demo logins.** Do not use these as proof that an Auth account exists. No password was applied to any existing citizen or other real account.

| Role / demo person | Intended email | Account status |
| --- | --- | --- |
| Super Admin | `admin.demo@example.com` | Not provisioned; Auth account/profile not inspected in the live project |
| Ward Admin (W01) | `wardadmin.w01@example.com` | Not provisioned |
| Ward Admin (W02) | `wardadmin.w02@example.com` | Not provisioned |
| Ward Admin (W03) | `wardadmin.w03@example.com` | Not provisioned |
| Ward Admin (W04) | `wardadmin.w04@example.com` | Not provisioned |
| Ward Admin (W05) | `wardadmin.w05@example.com` | Not provisioned |
| Worker demo login | `worker.demo@example.com` | Not provisioned |
| Worker (Ramesh, WK001) | `ramesh.worker@example.com` | Not provisioned |
| Worker (Suresh, WK002) | `suresh.worker@example.com` | Not provisioned |
| Worker (Mahesh, WK003) | `mahesh.worker@example.com` | Not provisioned |
| Worker (Ganesh, WK004) | `ganesh.worker@example.com` | Not provisioned |
| Worker (Dinesh, WK005) | `dinesh.worker@example.com` | Not provisioned |
| Citizen (Rahul Kumar) | `rahul@example.com` | Not provisioned |
| Citizen (Priya Shetty) | `priya@example.com` | Not provisioned |
| Citizen (Arjun Gowda) | `arjun@example.com` | Not provisioned |
| Citizen (Sneha Rao) | `sneha@example.com` | Not provisioned |
| Citizen (Kiran Das) | `kiran@example.com` | Not provisioned |

For every newly provisioned demo Auth user, the intended common password is `Qwerty123`; it has not been applied to any account. The proposed ward-admin and sample-worker email addresses above are unique demo aliases chosen for this report; their Auth accounts and role/ward links do not exist yet. The Auth status of the requested addresses has not been inspected, so provisioning must check for an existing user before creating or changing anything.

## Dashboard verification

Not performed: there are no inserted demo rows to view. Super Admin, Ward Admin, Citizen, and Worker visibility, charts, maps, and complaint details have not been verified against the running application.

## To resume

First inspect whether the requested Super Admin Auth account already exists and its current profile role. Do not change an existing Citizen account or password. The project's current staff account function requires an authenticated administrator, and no Supabase connector or server-side provisioning credential is connected in this workspace. Once secure provisioning is available, create only genuinely new demo Auth users, use the passwords stated above for their respective roles, link roles and wards through the trusted workflow, seed idempotently, and verify role-scoped dashboards. The citizen login and registration implementation and settings must remain untouched.
