import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = process.cwd()
const read = (relativePath) => readFileSync(join(root, relativePath), 'utf8')

test('browser environment exposes only publishable Supabase configuration', () => {
  const env = read('.env.example')
  const source = read('src/lib/supabase.ts')
  assert.match(env, /VITE_SUPABASE_URL=/)
  assert.match(env, /VITE_SUPABASE_PUBLISHABLE_KEY=/)
  assert.doesNotMatch(env, /SERVICE_ROLE|service_role/i)
  assert.doesNotMatch(source, /SERVICE_ROLE|service_role/i)
})

test('role boundaries remain wired into protected application routes', () => {
  const app = read('src/App.tsx')
  assert.match(app, /RequireRole roles=\{\['citizen'\]\}/)
  assert.match(app, /RequireRole roles=\{\['worker'\]\}/)
  assert.match(app, /RequireRole roles=\{\['admin'\]\}/)
})

test('required backend functions have authentication and HTTP entry points', () => {
  const names = [
    'create-complaint',
    'verify-complaint',
    'assign-worker',
    'update-complaint-status',
    'start-collection',
    'complete-collection',
    'create-notification',
    'get-dashboard-analytics',
    'manage-worker',
    'generate-report',
  ]
  for (const name of names) {
    const source = read(`supabase/functions/${name}/index.ts`)
    assert.match(source, /Deno\.serve/)
    assert.match(source, /authenticate/)
  }
  assert.match(read('supabase/functions/_shared/http.ts'), /\bjson\(/)
})

test('private storage buckets and realtime tables are declared', () => {
  const storage = read('supabase/migrations/20261211191800_phase14_storage.sql')
  const realtime = read('supabase/migrations/20261211191900_phase15_realtime.sql')
  for (const bucket of [
    'complaint-images',
    'collection-before-images',
    'collection-after-images',
  ]) {
    assert.match(storage, new RegExp(bucket))
  }
  assert.match(storage, /public = false/)
  assert.match(realtime, /supabase_realtime/)
  for (const table of ['notifications', 'complaints', 'collection_tasks']) {
    assert.match(realtime, new RegExp(table))
  }
})

test('client code avoids continuous GPS tracking and unsafe HTML injection', () => {
  const sourceFiles = [
    'src/App.tsx',
    'src/services/citizenService.ts',
    'src/components/maps/LocationMaps.tsx',
  ]
    .map(read)
    .join('\n')
  assert.doesNotMatch(sourceFiles, /watchPosition/)
  assert.doesNotMatch(sourceFiles, /dangerouslySetInnerHTML/)
})

test('upload validation and RLS migration controls remain present', () => {
  const citizen = read('src/services/citizenService.ts')
  const workflow = read('src/services/complaintWorkflowService.ts')
  const rls = read('supabase/migrations/20261211180000_core_identity.sql')
  assert.match(citizen, /MAX_IMAGE_SIZE|size/i)
  assert.match(citizen, /image\//)
  assert.match(workflow, /validateEvidenceFile/)
  assert.match(rls, /ENABLE ROW LEVEL SECURITY/)
  assert.match(rls, /CREATE POLICY/)
})

test('all expected edge function entry files exist', () => {
  const names = [
    'create-complaint',
    'verify-complaint',
    'assign-worker',
    'update-complaint-status',
    'start-collection',
    'complete-collection',
    'create-notification',
    'get-dashboard-analytics',
    'manage-worker',
    'generate-report',
  ]
  for (const name of names)
    assert.equal(existsSync(join(root, 'supabase', 'functions', name, 'index.ts')), true)
})
