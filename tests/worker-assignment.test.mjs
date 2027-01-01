import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = process.cwd()
const read = (file) => readFileSync(join(root, file), 'utf8')

test('assignment lookups use scoped RPC and retain an RLS-protected compatibility fallback', () => {
  const service = read('src/services/complaintWorkflowService.ts')
  assert.match(service, /pwm_get_assignable_workers/)
  assert.match(service, /workersResult\.error\.code === 'PGRST202'/)
  assert.match(service, /\.from\('workers'\)/)
  assert.match(service, /\.eq\('role', 'worker'\)/)
  assert.match(service, /\.eq\('account_status', 'active'\)/)
  assert.match(service, /new Map<string, z\.infer<typeof assignableWorkerSchema>>\(\)/)
})

test('assignment and reassignment invoke the role-checked database RPCs directly', () => {
  const service = read('src/services/complaintWorkflowService.ts')
  assert.match(service, /rpc\('pwm_admin_assign_complaint'/)
  assert.match(service, /rpc\('pwm_admin_reassign_complaint'/)
  assert.match(service, /target_complaint_id: parsed\.complaintId/)
  assert.match(service, /target_worker_id: parsed\.workerId/)
})

test('Super Admin worker edit saves ward through the role-checked RPC and refreshes the worker row', () => {
  const workerUi = read('src/components/dashboard/admin/WorkerManagementModule.tsx')
  const service = read('src/services/complaintWorkflowService.ts')

  assert.match(workerUi, /label="Assigned ward"/)
  assert.match(workerUi, /Save ward assignment/)
  assert.match(workerUi, /isSuperAdmin && \(/)
  assert.match(workerUi, /await assignWorkerWard\(worker\.id, wardId \|\| null\)/)
  assert.match(workerUi, /setEditingWorker\(\(current\) =>[\s\S]*ward_id: wardId/)
  assert.match(service, /rpc\('pwm_admin_assign_worker_ward'/)
})

test('worker account search separates existing worker records from eligible unprovisioned accounts', () => {
  const service = read('src/services/complaintWorkflowService.ts')
  const complaintUi = read('src/components/dashboard/admin/AdminComplaintManagement.tsx')

  assert.match(service, /\.select\('profile_id, employee_number'\)/)
  assert.match(service, /eligibleAccounts: matchingProfiles/)
  assert.match(service, /existingWorkers: matchingProfiles\.flatMap/)
  assert.match(service, /employeeNumbersByProfile\.has\(profile\.id\)/)
  assert.match(complaintUi, /already has a worker record/)
  assert.match(complaintUi, /Do not provision it again/)
})

test('complaint assignment identifies the selected eligible worker and restricts Ward Admins to the complaint ward', () => {
  const service = read('src/services/complaintWorkflowService.ts')
  const complaintUi = read('src/components/dashboard/admin/AdminComplaintManagement.tsx')
  const assignmentMigration = read(
    'supabase/migrations/20261217120700_complaint_lifecycle_enhancements.sql',
  )

  assert.match(service, /email: worker\.email/)
  assert.match(complaintUi, /worker\.ward_id === complaint\.ward_id/)
  assert.match(complaintUi, /worker\.availability_status === 'available'/)
  assert.match(complaintUi, /worker\.employee_number/)
  assert.match(complaintUi, /workerWardLabel\(worker\.ward_id\)/)
  assert.match(complaintUi, /Selected: \{selectedWorker\.full_name\}/)
  assert.match(
    assignmentMigration,
    /NOT public\.pwm_is_super_admin\(\)[\s\S]*worker_ward_id IS DISTINCT FROM complaint_ward_id/,
  )
})

test('assignment migration restricts worker lookup and restores availability after terminal tasks', () => {
  const migration = read(
    'supabase/migrations/20261231120000_workflow_worker_assignment_hardening.sql',
  )
  assert.match(migration, /public\.pwm_is_active_admin\(\)/)
  assert.match(migration, /public\.pwm_can_manage_ward\(w\.ward_id\)/)
  assert.match(migration, /p\.role = 'worker'/)
  assert.match(migration, /p\.account_status = 'active'/)
  assert.match(migration, /CREATE TRIGGER pwm_restore_worker_availability/)
  assert.match(migration, /NEW\.task_status IN \('completed', 'cancelled'\)/)
  assert.match(migration, /active_task\.task_status IN \('assigned', 'in_progress'\)/)
})
