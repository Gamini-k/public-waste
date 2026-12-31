import { z } from 'zod'

export const STANDARD_WASTE_CATEGORIES = [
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
] as const

export const complaintPriorityValues = ['low', 'normal', 'high', 'urgent'] as const
export type ComplaintPriorityValue = (typeof complaintPriorityValues)[number]

export const COMPLAINT_PRIORITY_OPTIONS: Array<{
  value: ComplaintPriorityValue
  label: string
}> = [
  { value: 'low', label: 'Low — Routine cleanup' },
  { value: 'normal', label: 'Normal — Standard municipal SLA' },
  { value: 'high', label: 'High — Rapid response needed' },
  { value: 'urgent', label: 'Urgent — Public health / hazard' },
]

export const MAX_COMPLAINT_IMAGE_COUNT = 5
export const MAX_COMPLAINT_IMAGE_BYTES = 10 * 1024 * 1024

export const ALLOWED_COMPLAINT_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

export const ALLOWED_COMPLAINT_DOCUMENT_TYPES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
])

const complaintImageMimeByExtension: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  // JFIF is a common extension used by downloaded JPEG photos.
  jfif: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
}

/**
 * Browsers normally provide a MIME type for selected files, but files picked
 * from some mobile galleries and synced folders may have an empty or legacy
 * `image/jpg` type. Use the filename as a safe fallback so those photos can
 * still be selected and uploaded.
 */
export function getComplaintImageMimeType(file: FileLike): string | null {
  const mime = file.type.toLowerCase()
  if (ALLOWED_COMPLAINT_IMAGE_TYPES.has(mime)) return mime
  if (mime === 'image/jpg') return 'image/jpeg'
  // Windows and some synced folders report image files as octet-stream. The
  // extension is still safe to use because the storage bucket enforces the
  // final content type and the upload code sends the inferred MIME.
  if (mime && mime !== 'application/octet-stream' && mime !== 'binary/octet-stream') {
    return null
  }
  const extension = file.name.toLowerCase().split('.').pop() ?? ''
  return complaintImageMimeByExtension[extension] ?? null
}

export function getComplaintEvidenceMimeType(file: FileLike): string | null {
  const imageMime = getComplaintImageMimeType(file)
  if (imageMime) return imageMime
  const mime = file.type.toLowerCase()
  if (ALLOWED_COMPLAINT_DOCUMENT_TYPES.has(mime)) return mime
  if (mime) return null
  const extension = file.name.toLowerCase().split('.').pop() ?? ''
  const inferred = complaintImageMimeByExtension[extension] ?? null
  return inferred && ALLOWED_COMPLAINT_DOCUMENT_TYPES.has(inferred) ? inferred : null
}

export const complaintFormFieldsSchema = z
  .object({
    title: z.string().trim().min(3, 'Enter at least 3 characters.').max(160),
    categoryId: z.string().uuid('Choose a waste category.'),
    wardId: z.string().uuid('Select the complaint ward.'),
    priority: z.enum(complaintPriorityValues),
    incidentAt: z.string().min(1, 'Select the incident date and time.'),
    description: z
      .string()
      .trim()
      .min(10, 'Add at least 10 characters of detail.')
      .max(5000),
    address: z.string().trim().min(3, 'Enter the incident location.').max(500),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
  })
  .refine((values) => (values.latitude === null) === (values.longitude === null), {
    message: 'Capture both location coordinates together.',
    path: ['latitude'],
  })

export interface FileLike {
  name: string
  size: number
  type: string
  lastModified: number
}

export function mergeSelectedComplaintImages<T extends FileLike>(
  existing: readonly T[],
  incoming: readonly T[],
  maxCount = MAX_COMPLAINT_IMAGE_COUNT,
): { files: T[]; rejectedReason: string | null } {
  const validIncoming: T[] = []
  let rejectedReason: string | null = null

  for (const file of incoming) {
    if (!getComplaintImageMimeType(file)) {
      rejectedReason = 'Use a JPG, PNG, or WebP photo.'
      continue
    }
    if (file.size === 0 || file.size > MAX_COMPLAINT_IMAGE_BYTES) {
      rejectedReason = 'Each image must be larger than 0 bytes and 10 MiB or smaller.'
      continue
    }
    validIncoming.push(file)
  }

  const seen = new Set(existing.map((f) => `${f.name}:${f.size}:${f.lastModified}`))
  const combined = [...existing]

  for (const file of validIncoming) {
    const key = `${file.name}:${file.size}:${file.lastModified}`
    if (seen.has(key)) continue
    if (combined.length >= maxCount) {
      rejectedReason = `Maximum ${maxCount} photographs per complaint reached.`
      break
    }
    seen.add(key)
    combined.push(file)
  }

  return { files: combined, rejectedReason }
}

export interface TrackingStep {
  key:
    | 'submitted'
    | 'under_review'
    | 'verified'
    | 'assigned'
    | 'in_progress'
    | 'resolved'
    | 'reopened'
    | 'rejected'
  label: string
  state: 'completed' | 'current' | 'upcoming' | 'rejected'
  timestamp: string | null
}

const orderedPipeline: Array<{
  key: 'submitted' | 'under_review' | 'verified' | 'assigned' | 'in_progress' | 'resolved'
  label: string
}> = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'verified', label: 'Verified' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'in_progress', label: 'In Progress' },
  { key: 'resolved', label: 'Resolved' },
]

export function buildComplaintTrackingSteps(
  currentStatus: string,
  timeline: ReadonlyArray<{ new_status: string; changed_at: string }>,
): TrackingStep[] {
  const timeByStatus = new Map<string, string>()
  for (const entry of timeline) {
    timeByStatus.set(entry.new_status, entry.changed_at)
  }

  if (currentStatus === 'rejected' || currentStatus === 'cancelled') {
    const steps: TrackingStep[] = orderedPipeline
      .filter((step) => timeByStatus.has(step.key) || step.key === 'submitted')
      .map((step) => ({
        key: step.key,
        label: step.label,
        state: 'completed',
        timestamp: timeByStatus.get(step.key) ?? null,
      }))
    steps.push({
      key: 'rejected',
      label: currentStatus === 'cancelled' ? 'Cancelled' : 'Rejected',
      state: 'rejected',
      timestamp: timeByStatus.get(currentStatus) ?? null,
    })
    return steps
  }

  if (currentStatus === 'reopened') {
    const steps: TrackingStep[] = orderedPipeline
      .filter((step) => timeByStatus.has(step.key) || step.key === 'submitted')
      .map((step) => ({
        key: step.key,
        label: step.label,
        state: 'completed',
        timestamp: timeByStatus.get(step.key) ?? null,
      }))
    steps.push({
      key: 'reopened',
      label: 'Reopened',
      state: 'current',
      timestamp: timeByStatus.get('reopened') ?? null,
    })
    return steps
  }

  const currentIdx = Math.max(
    0,
    orderedPipeline.findIndex((step) => step.key === currentStatus),
  )

  return orderedPipeline.map((step, index) => ({
    key: step.key,
    label: step.label,
    state:
      index < currentIdx
        ? 'completed'
        : index === currentIdx
          ? currentStatus === 'resolved'
            ? 'completed'
            : 'current'
          : 'upcoming',
    timestamp: timeByStatus.get(step.key) ?? null,
  }))
}

export function canCitizenEditOrDeleteComplaint(): false {
  // Citizens cannot mutate or delete submitted complaints or other citizens' records;
  // workflow transitions belong exclusively to authorized municipal staff.
  return false
}
