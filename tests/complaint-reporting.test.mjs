import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { classifyWasteLocally } from '../src/services/aiClassificationService.ts'
import {
  buildComplaintTrackingSteps,
  canCitizenEditOrDeleteComplaint,
  complaintFormFieldsSchema,
  mergeSelectedComplaintImages,
  STANDARD_WASTE_CATEGORIES,
} from '../src/utils/complaintReportingRules.ts'

const root = process.cwd()
const read = (relativePath) => readFileSync(join(root, relativePath), 'utf8')

const CATEGORY_ID = '11111111-1111-4111-8111-111111111111'
const WARD_ID = '22222222-2222-4222-8222-222222222222'

test('all 11 municipal waste categories are defined and seeded in migration 17', () => {
  const expected = [
    'Household waste',
    'Plastic waste',
    'Construction waste',
    'Industrial waste',
    'Medical waste',
    'Electronic waste',
    'Organic waste',
    'Illegal dumping',
    'Overflowing garbage bins',
    'Drainage waste',
    'Other waste',
  ]
  assert.deepEqual([...STANDARD_WASTE_CATEGORIES], expected)

  const migration = read(
    'supabase/migrations/20261217120600_complaint_reporting_enhancements.sql',
  )
  for (const cat of expected) {
    assert.ok(migration.includes(cat), `Migration must seed category: ${cat}`)
  }
})

test('complaint form schema validates priority, date/time, coordinates, and text fields', () => {
  const valid = complaintFormFieldsSchema.safeParse({
    title: 'Overflowing community dustbin',
    categoryId: CATEGORY_ID,
    wardId: WARD_ID,
    priority: 'high',
    incidentAt: '2026-12-17T11:30',
    description: 'Large garbage bin overflowing onto sidewalk for two days.',
    address: '12 Main Market Road',
    latitude: 12.9716,
    longitude: 77.5946,
  })
  assert.equal(valid.success, true)

  const missingLon = complaintFormFieldsSchema.safeParse({
    title: 'Overflowing dustbin',
    categoryId: CATEGORY_ID,
    wardId: WARD_ID,
    priority: 'urgent',
    incidentAt: '2026-12-17T11:30',
    description: 'Detailed garbage report description.',
    address: '12 Main Market Road',
    latitude: 12.9716,
    longitude: null,
  })
  assert.equal(missingLon.success, false)

  const invalidPriority = complaintFormFieldsSchema.safeParse({
    title: 'Overflowing dustbin',
    categoryId: CATEGORY_ID,
    wardId: WARD_ID,
    priority: 'critical',
    incidentAt: '2026-12-17T11:30',
    description: 'Detailed garbage report description.',
    address: '12 Main Market Road',
    latitude: null,
    longitude: null,
  })
  assert.equal(invalidPriority.success, false)
})

test('complaint photo helper accepts supported formats, enforces size, and caps at 5', () => {
  const makeImg = (name, size = 1024, type = 'image/jpeg', lastModified = 100) => ({
    name,
    size,
    type,
    lastModified,
  })

  const first = mergeSelectedComplaintImages(
    [],
    [makeImg('a.jpg'), makeImg('b.png', 2048, 'image/png')],
  )
  assert.equal(first.files.length, 2)
  assert.equal(first.rejectedReason, null)

  const maxSize = mergeSelectedComplaintImages([], [
    makeImg('max.webp', 10 * 1024 * 1024, 'image/webp'),
  ])
  assert.equal(maxSize.files.length, 1)
  assert.equal(maxSize.rejectedReason, null)

  const jfif = mergeSelectedComplaintImages([], [makeImg('downloaded-photo.jfif', 1024, '')])
  assert.equal(jfif.files.length, 1)
  assert.equal(jfif.rejectedReason, null)

  const windowsPhoto = mergeSelectedComplaintImages([], [makeImg('camera-photo.jpg', 1024, 'application/octet-stream')])
  assert.equal(windowsPhoto.files.length, 1)
  assert.equal(windowsPhoto.rejectedReason, null)

  // Complaint uploads accept photos only and reject oversized files.
  const bad = mergeSelectedComplaintImages(first.files, [
    makeImg('doc.pdf', 1024, 'application/pdf'),
    makeImg('huge.jpg', 20 * 1024 * 1024, 'image/jpeg'),
  ])
  assert.equal(bad.files.length, 2)
  assert.ok(bad.rejectedReason !== null)
  assert.match(bad.rejectedReason ?? '', /10 MiB|JPG, PNG, or WebP/)

  // Cap at 5 files across multi-pick batches
  const overflow = mergeSelectedComplaintImages(first.files, [
    makeImg('c.jpg', 1024, 'image/jpeg', 1),
    makeImg('d.jpg', 1024, 'image/jpeg', 2),
    makeImg('e.jpg', 1024, 'image/jpeg', 3),
    makeImg('f.jpg', 1024, 'image/jpeg', 4),
  ])
  assert.equal(overflow.files.length, 5)
  assert.match(overflow.rejectedReason ?? '', /Maximum 5/)
})

test('new citizen complaints require a supported photo and save complaint plus path atomically', () => {
  const form = read('src/components/dashboard/citizen/CitizenReportForm.tsx')
  const service = read('src/services/citizenService.ts')
  const migration = read(
    'supabase/migrations/20261230120000_required_citizen_complaint_photos.sql',
  )

  assert.match(form, /\.min\(1, 'Select at least one garbage photograph/)
  assert.match(form, /accept="image\/jpeg,image\/png,image\/webp/)
  assert.match(form, /evidenceInputRef\.current\?\.click\(\)/)
  assert.match(form, /capture="environment"/)
  assert.match(form, /getUserMedia/)
  assert.match(form, /replaceEvidenceFile/)
  assert.match(service, /getComplaintImageMimeType\(file\)/)
  assert.match(service, /storage\s*\.from\(COMPLAINT_IMAGES_BUCKET\)\s*\.upload/)
  assert.match(service, /pwm_submit_citizen_complaint_with_images/)
  assert.match(service, /if \(error\)[\s\S]*?\.remove\(uploadedPaths\)/)
  assert.match(migration, /public\.complaint_images/)
  assert.match(migration, /object\.bucket_id = 'complaint-images'/)
  assert.match(migration, /pwm_private\.can_read_evidence\(name\)/)
  assert.match(migration, /can_delete_unlinked_citizen_evidence/)
})

test('AI waste classifier maps keywords accurately across Phase 9 categories', () => {
  const cats = [...STANDARD_WASTE_CATEGORIES]

  assert.equal(
    classifyWasteLocally('Medical waste near clinic', 'Used syringes and bandages', cats)
      .suggestedCategory,
    'Medical waste',
  )
  assert.equal(
    classifyWasteLocally('Broken monitor', 'Discarded e-waste and batteries', cats)
      .suggestedCategory,
    'Electronic waste',
  )
  assert.equal(
    classifyWasteLocally('Bin full', 'Overflowing dustbin spilling on street', cats)
      .suggestedCategory,
    'Overflowing garbage bins',
  )
  assert.equal(
    classifyWasteLocally('Clogged culvert', 'Stormwater drain blocked with silt', cats)
      .suggestedCategory,
    'Drainage waste',
  )
  assert.equal(
    classifyWasteLocally('Roadside heap', 'Illegal dumping on vacant plot', cats)
      .suggestedCategory,
    'Illegal dumping',
  )
})

test('complaint tracking stepper and cross-citizen immutability protections hold', () => {
  const activeSteps = buildComplaintTrackingSteps('in_progress', [
    { new_status: 'submitted', changed_at: '2026-12-17T08:00:00Z' },
    { new_status: 'verified', changed_at: '2026-12-17T09:00:00Z' },
    { new_status: 'assigned', changed_at: '2026-12-17T10:00:00Z' },
    { new_status: 'in_progress', changed_at: '2026-12-17T11:00:00Z' },
  ])
  assert.equal(activeSteps.length, 6)
  assert.equal(activeSteps[0].state, 'completed')
  assert.equal(activeSteps[4].state, 'current')
  assert.equal(activeSteps[5].state, 'upcoming')

  const rejectedSteps = buildComplaintTrackingSteps('rejected', [
    { new_status: 'submitted', changed_at: '2026-12-17T08:00:00Z' },
    { new_status: 'rejected', changed_at: '2026-12-17T09:00:00Z' },
  ])
  assert.equal(rejectedSteps[rejectedSteps.length - 1].state, 'rejected')

  assert.equal(canCitizenEditOrDeleteComplaint(), false)

  // Verify SQL prevents cross-citizen modifications and allows citizen priority & incident_at inserts
  const coreSql = read('supabase/migrations/20261211180100_complaint_collection.sql')
  assert.match(coreSql, /pwm_complaint_number_seq/)
  assert.match(coreSql, /CMP-\[0-9\]\{8\}/)

  const phase9Sql = read(
    'supabase/migrations/20261217120600_complaint_reporting_enhancements.sql',
  )
  assert.match(phase9Sql, /ADD COLUMN IF NOT EXISTS incident_at/)
  assert.match(phase9Sql, /GRANT INSERT \(priority, incident_at\) ON public\.complaints/)
  assert.match(phase9Sql, /citizen_id = auth\.uid\(\)/)
  assert.match(phase9Sql, /priority IN \('low', 'normal', 'high', 'urgent'\)/)

  const storageSql = read('supabase/migrations/20261211191800_phase14_storage.sql')
  assert.match(storageSql, /complaint-images/)
  assert.match(storageSql, /can_upload_citizen_evidence/)
})
