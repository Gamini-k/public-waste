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
