import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const read = (file) => readFileSync(join(process.cwd(), file), 'utf8')

test('staff provisioning remains server-side and validates password confirmation in the UI', () => {
  const card = read('src/components/dashboard/admin/CreateStaffAccountCard.tsx')
  const functionSource = read('supabase/functions/create-staff-account/index.ts')

  assert.match(card, /confirmPassword/)
  assert.match(card, /password !== confirmPassword/)
  assert.match(card, /Show password/)
  assert.match(functionSource, /authenticate\(req/)
  assert.match(functionSource, /service\.auth\.admin\.createUser/)
  assert.match(functionSource, /SUPABASE_SERVICE_ROLE_KEY|serviceClient\(\)/)
  assert.match(functionSource, /deleteUser/)
  assert.match(functionSource, /assignedWardIds\.includes\(input\.wardId\)/)
})

test('Super Admin has a dedicated sign-in route and an email allowlist at every trusted boundary', () => {
  const app = read('src/App.tsx')
  const page = read('src/pages/public/SuperAdminLoginPage.tsx')
  const authService = read('src/services/authService.ts')
  const edgeAuth = read('supabase/functions/_shared/auth.ts')
  const migration = read(
    'supabase/migrations/20261218110000_super_admin_email_allowlist.sql',
  )

  assert.match(app, /path="login\/super-admin"/)
  assert.match(page, /SUPER_ADMIN_LOGIN_EMAIL/)
  assert.match(page, /signInWithPassword/)
  assert.match(page, /profile\.role === 'super_admin'/)
  assert.match(authService, /not authorized for Super Admin access/)
  assert.match(edgeAuth, /AUTHORIZED_SUPER_ADMIN_EMAIL/)
  assert.match(migration, /JOIN auth\.users AS u ON u\.id = p\.id/)
  assert.match(migration, /admin\.demo@example\.com/)
  assert.match(migration, /pwm_profiles_super_admin_email_guard/)
  assert.doesNotMatch(page, /12122007/)
})

test('Super Admin email update changes trusted allowlists without creating an account or storing a password', () => {
  const rbac = read('src/utils/rbac.ts')
  const edgeAuth = read('supabase/functions/_shared/auth.ts')
  const authService = read('src/services/authService.ts')
  const migration = read('supabase/migrations/20261230100000_demo_super_admin_email_allowlist.sql')
  const updater = read('scripts/update-super-admin-credentials.mjs')

  for (const source of [rbac, edgeAuth, migration]) {
    assert.match(source, /admin@cleancity\.com/)
    assert.doesNotMatch(source, /admini123@gmail\.com/)
  }
  assert.match(migration, /pwm_is_super_admin/)
  assert.match(migration, /pwm_guard_super_admin_email/)
  assert.match(updater, /auth\.admin\.updateUserById/)
  assert.match(updater, /askSecret\('New Super Admin password \(input hidden\)'\)/)
  assert.match(updater, /signInWithPassword/)
  assert.doesNotMatch(updater, /auth\.admin\.createUser/)
  assert.match(authService, /assignedWardIds\.length === 0/)
})

test('demo account provisioning is server-side, refuses existing identities, and verifies each login', () => {
  const script = read('scripts/provision-demo-accounts.mjs')
  const readme = read('README.md')

  for (const email of [
    'admin@cleancity.com',
    'rahul@gmail.com',
    'priya@gmail.com',
    'arjun@gmail.com',
    'ramesh@cleancity.com',
    'suresh@cleancity.com',
  ]) assert.match(script, new RegExp(email.replaceAll('.', '\\.')))
  assert.match(script, /auth\.admin\.createUser/)
  assert.match(script, /SUPABASE service-role key|service-role key/i)
  assert.match(script, /auth\.signInWithPassword/)
  assert.match(script, /No changes made/)
  assert.doesNotMatch(script, /Qwerty123/)
  assert.doesNotMatch(read('src/utils/rbac.ts'), /service.role.key/i)
  assert.match(readme, /does not seed complaints, evidence photographs, feedback, or status history/)
})

test('Ward Admin lifecycle changes are role-checked, self-protected, and audited in SQL', () => {
  const migration = read(
    'supabase/migrations/20261218100000_ward_admin_account_status.sql',
  )
  const adminUi = read('src/components/dashboard/admin/AdminControlPanel.tsx')

  assert.match(migration, /pwm_is_super_admin\(\)/)
  assert.match(migration, /target_profile_id = auth\.uid\(\)/)
  assert.match(migration, /role = 'ward_admin'/)
  assert.match(migration, /ward_admin_account_status_updated/)
  assert.match(migration, /ward_admin_profile_updated/)
  assert.match(migration, /REVOKE ALL ON FUNCTION/)
  assert.match(adminUi, /setSuperAdminWardAdminStatus/)
  assert.match(adminUi, /updateSuperAdminWardAdminDetails/)
  assert.match(adminUi, /Send password reset/)
})

test('Citizen login and registration source files are unchanged by the Admin/Worker work', () => {
  const citizenLogin = read('src/pages/public/LoginPage.tsx')
  const citizenRegistration = read('src/pages/public/RegisterPage.tsx')
  const authService = read('src/services/authService.ts')

  assert.match(citizenLogin, /fixedPortal/)
  assert.match(citizenRegistration, /signUpWithPassword/)
  assert.match(authService, /emailRedirectTo: getEmailRedirectUrl\('\/login\/citizen'\)/)
  assert.match(authService, /signInWithPassword/)
})
