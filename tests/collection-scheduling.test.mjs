import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { getFriendlyWorkflowError } from '../src/utils/errors.ts'

const root = process.cwd()
const read = (file) => readFileSync(join(root, file), 'utf8')

test('Phase 15 persists mapped schedule metadata and prevents worker slot conflicts', () => {
  const migration = read(
    'supabase/migrations/20261217150000_phase15_collection_scheduling.sql',
  )
  for (const field of ['collection_area', 'task_deadline', 'latitude', 'longitude']) {
    assert.match(migration, new RegExp(field))
  }
  assert.match(migration, /pwm_prevent_worker_schedule_conflict/)
  assert.match(migration, /assigned_worker_id = NEW\.assigned_worker_id/)
  assert.match(migration, /23P01/)
  assert.match(migration, /pwm_admin_upsert_schedule\(/)
})

test('citizen schedules fall back to base schedule fields when optional metadata is missing', () => {
  const service = read('src/services/citizenService.ts')
  const citizen = read('src/components/dashboard/citizen/CitizenSchedules.tsx')
  const migration = read(
    'supabase/migrations/20261231130000_repair_collection_schedule_metadata.sql',
  )
  assert.match(service, /missingMetadataColumn/)
  assert.match(service, /schedule_status, vehicle_number, route_notes/)
  assert.match(service, /detailsUnavailable/)
  assert.match(citizen, /Apply the latest collection-scheduling\s+migration in Supabase/)
  for (const field of ['collection_area', 'task_deadline', 'latitude', 'longitude']) {
    assert.match(migration, new RegExp(`ADD COLUMN IF NOT EXISTS ${field}`))
  }
  assert.match(migration, /NOTIFY pgrst, 'reload schema'/)
})

test('collection schedule errors explain worker time conflicts and missing Supabase RPCs', () => {
  assert.match(
    getFriendlyWorkflowError({
      code: '23505',
      message: 'duplicate key violates collection_schedules_slot_unique',
    }),
    /already exists for this ward and category/,
  )
  assert.match(
    getFriendlyWorkflowError({ code: '23P01', message: 'worker schedule conflict' }),
    /already has a collection scheduled at that date and time/,
  )
  assert.match(
    getFriendlyWorkflowError({
      code: 'PGRST202',
      message: 'pwm_admin_upsert_schedule function not found',
    }),
    /missing the current schedule save function/,
  )
})

test('Phase 15 clients expose calendar, daily, public, worker, and navigation views', () => {
  const admin = read('src/components/dashboard/admin/AdminControlPanel.tsx')
  const citizen = read('src/components/dashboard/citizen/CitizenSchedules.tsx')
  const worker = read('src/components/dashboard/worker/WorkerTaskManagement.tsx')
  for (const label of ['Calendar view', 'Daily task view', 'ROUTE PLANNING FRAMEWORK']) {
    assert.match(admin, new RegExp(label))
  }
  assert.match(citizen, /View mapped location/)
  assert.match(worker, /Navigate to collection area/)
  assert.match(admin, /w\.availability_status === 'available'/)
  assert.match(admin, /Collection schedule created and assigned to the selected worker\./)
  const service = read('src/services/adminService.ts')
  assert.match(service, /target_worker_id: parsed\.assignedWorkerId \?\? null/)
  assert.match(
    service,
    /target_collection_area: parsed\.collectionArea\?\.trim\(\) \|\| null/,
  )
  assert.match(service, /target_latitude: parsed\.latitude \?\? null/)
  assert.match(service, /target_longitude: parsed\.longitude \?\? null/)
})
