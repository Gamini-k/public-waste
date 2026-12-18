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
