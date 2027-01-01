import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const root = new URL('../', import.meta.url)
const appLayout = fs.readFileSync(
  new URL('src/components/layout/AppLayout.tsx', root),
  'utf8',
)
const workerLayout = fs.readFileSync(
  new URL('src/components/layout/WorkerLayout.tsx', root),
  'utf8',
)
const adminPanel = fs.readFileSync(
  new URL('src/components/dashboard/admin/AdminControlPanel.tsx', root),
  'utf8',
)
const citizenPage = fs.readFileSync(
  new URL('src/pages/citizen/CitizenPage.tsx', root),
  'utf8',
)
const publicLayout = fs.readFileSync(
  new URL('src/components/layout/PublicSiteLayout.tsx', root),
  'utf8',
)

test('admin navigation uses the section query for one route-aware active item', () => {
  const navigationBlock = appLayout.match(
    /const administrationNavigation = \[([\s\S]*?)\n\]/,
  )?.[1]
  assert.ok(navigationBlock)
  assert.deepEqual(
    [...navigationBlock.matchAll(/\{ section: '([^']+)', label: '([^']+)'/g)].map(
      ([, section, label]) => [section, label],
    ),
    [
      ['overview', 'Overview'],
      ['qr_entry', 'QR Bin Entry'],
      ['complaints', 'Complaints'],
      ['wards', 'Ward Management'],
      ['users', 'Ward Admin Management'],
      ['workers', 'Workers'],
      ['live_map', 'GPS & Location Monitoring'],
      ['analytics', 'Analytics & Reports'],
      ['activity', 'Activity Logs'],
      ['settings', 'Settings'],
    ],
  )
  assert.match(appLayout, /currentSection === section/)
  assert.match(appLayout, /section !== 'settings' \|\| isSuperAdmin/)
  assert.match(
    adminPanel,
    /const \[searchParams, setSearchParams\] = useSearchParams\(\)/,
  )
  assert.match(adminPanel, /setSearchParams\(nextParams\)/)
  assert.match(adminPanel, /case 'qr_entry':/)
  assert.doesNotMatch(adminPanel, /useState<Section>/)
})

test('citizen navigation follows URL changes and preserves complaint detail links', () => {
  assert.match(citizenPage, /const requestedSection = searchParams\.get\('tab'\)/)
  assert.match(citizenPage, /function isCitizenSection\(/)
  assert.match(citizenPage, /setSearchParams\(nextParams\)/)
  assert.match(citizenPage, /nextParams\.set\('complaint', complaintId\)/)
  assert.match(citizenPage, /activeSection === id \? 'page' : undefined/)
})

test('worker links remain route-aware and section toggles expose their selected state', () => {
  assert.match(workerLayout, /<NavLink[\s\S]*?end/)
  assert.match(workerLayout, /isActive\s*\?\s*'bg-neon\/10 text-neon'/)
  assert.match(
    fs.readFileSync(
      new URL('src/components/dashboard/worker/WorkerTaskManagement.tsx', root),
      'utf8',
    ),
    /aria-pressed=\{viewMode === 'list'\}[\s\S]*?aria-pressed=\{viewMode === 'map'\}/,
  )
})

test('public in-page navigation exposes its URL-selected section', () => {
  assert.match(
    publicLayout,
    /const activeHref = hash \|\| \(pathname === '\/' \? '#home' : ''\)/,
  )
  assert.match(publicLayout, /aria-current=\{[\s\S]*?'location'/)
})
