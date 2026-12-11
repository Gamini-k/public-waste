import { z } from 'zod'
import { getSupabaseClient } from '../lib/supabase.ts'
import type { ComplaintPriority } from './complaintWorkflowService.ts'

const uuid = z.string().uuid()
const role = z.enum(['citizen', 'worker', 'admin'])
const accountStatus = z.enum(['active', 'suspended', 'disabled'])
const profileSchema = z.object({
  id: uuid,
  full_name: z.string().nullable(),
  email: z.string().email(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  ward_id: uuid.nullable(),
  role,
  account_status: accountStatus,
  created_at: z.string(),
})
const wardSchema = z.object({
  id: uuid,
  ward_number: z.number().int(),
  ward_name: z.string(),
  description: z.string().nullable(),
  complaint_count: z.number().int().nonnegative(),
})
const categorySchema = z.object({
  id: uuid,
  name: z.string(),
  description: z.string().nullable(),
  active: z.boolean(),
})
const workerSchema = z.object({
  id: uuid,
  profile_id: uuid,
  employee_number: z.string(),
  availability_status: z.enum(['available', 'unavailable', 'on_leave']),
  profile: profileSchema.pick({ full_name: true, email: true, account_status: true }),
  active_tasks: z.number().int().nonnegative(),
  completed_tasks: z.number().int().nonnegative(),
})
const scheduleSchema = z.object({
  id: uuid,
  ward_id: uuid,
  category_id: uuid,
  scheduled_date: z.string(),
  scheduled_time: z.string(),
  schedule_status: z.enum(['scheduled', 'completed', 'cancelled']),
})
const logSchema = z.object({
  id: uuid,
  actor_id: uuid.nullable(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: uuid,
  metadata: z.record(z.string(), z.unknown()),
  created_at: z.string(),
})

function assertError(error: { message: string } | null): void {
  if (error) throw error
}

export interface AdminProfile {
  id: string
  full_name: string | null
  email: string
  phone: string | null
  address: string | null
  ward_id: string | null
  role: z.infer<typeof role>
  account_status: z.infer<typeof accountStatus>
  created_at: string
}

export interface AdminWorker {
  id: string
  profile_id: string
  employee_number: string
  availability_status: 'available' | 'unavailable' | 'on_leave'
  profile: {
    full_name: string | null
    email: string
    account_status: z.infer<typeof accountStatus>
  }
  active_tasks: number
  completed_tasks: number
}

export interface AdminStats {
  citizens: number
  workers: number
  complaints: number
  pendingComplaints: number
  resolvedComplaints: number
  activeTasks: number
  collectedRecords: number
  collectedQuantities: Record<'kg' | 'tonne' | 'bag' | 'm3', number>
}

export async function getAdminStats(): Promise<AdminStats> {
  const client = getSupabaseClient()
  const [citizens, workers, complaints, pending, resolved, active, records] =
    await Promise.all([
      client
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'citizen'),
      client.from('workers').select('id', { count: 'exact', head: true }),
      client.from('complaints').select('id', { count: 'exact', head: true }),
      client
        .from('complaints')
        .select('id', { count: 'exact', head: true })
        .in('status', ['submitted', 'verified', 'assigned', 'in_progress']),
      client
        .from('complaints')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'resolved'),
      client
        .from('collection_tasks')
        .select('id', { count: 'exact', head: true })
        .in('task_status', ['assigned', 'in_progress']),
      client.from('collection_records').select('waste_quantity, quantity_unit'),
    ])
  for (const result of [
    citizens,
    workers,
    complaints,
    pending,
    resolved,
    active,
    records,
  ])
    assertError(result.error)
  const quantities = { kg: 0, tonne: 0, bag: 0, m3: 0 }
  for (const record of z
    .array(
      z.object({
        waste_quantity: z.number(),
        quantity_unit: z.enum(['kg', 'tonne', 'bag', 'm3']),
      }),
    )
    .parse(records.data))
    quantities[record.quantity_unit] += record.waste_quantity
  return {
    citizens: citizens.count ?? 0,
    workers: workers.count ?? 0,
    complaints: complaints.count ?? 0,
    pendingComplaints: pending.count ?? 0,
    resolvedComplaints: resolved.count ?? 0,
    activeTasks: active.count ?? 0,
    collectedRecords: records.data?.length ?? 0,
    collectedQuantities: quantities,
  }
}

export async function listAdminProfiles(
  search: string,
  offset: number,
  limit: number,
): Promise<{ profiles: AdminProfile[]; total: number }> {
  const query = getSupabaseClient()
    .from('profiles')
    .select(
      'id, full_name, email, phone, address, ward_id, role, account_status, created_at',
      { count: 'exact' },
    )
    .in('role', ['citizen', 'worker'])
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
  const filtered = search.trim()
    ? query.or(`full_name.ilike.%${search.trim()}%,email.ilike.%${search.trim()}%`)
    : query
  const { data, error, count } = await filtered
  assertError(error)
  return { profiles: z.array(profileSchema).parse(data), total: count ?? 0 }
}

export async function setAdminProfileAccess(
  profileId: string,
  targetRole: 'citizen' | 'worker',
  status: 'active' | 'suspended' | 'disabled',
): Promise<void> {
  const parsed = z
    .object({
      profileId: uuid,
      targetRole: z.enum(['citizen', 'worker']),
      status: accountStatus,
    })
    .parse({ profileId, targetRole, status })
  const { error } = await getSupabaseClient().rpc('pwm_admin_set_profile_access', {
    target_profile_id: parsed.profileId,
    target_role: parsed.targetRole,
    target_status: parsed.status,
  })
  assertError(error)
}

export async function updateAdminProfileDetails(input: {
  profileId: string
  fullName: string
  phone: string
  address: string
}): Promise<void> {
  const parsed = z
    .object({
      profileId: uuid,
      fullName: z.string().max(160),
      phone: z.string().max(32),
      address: z.string().max(500),
    })
    .parse(input)
  const { error } = await getSupabaseClient().rpc('pwm_admin_update_profile_details', {
    target_profile_id: parsed.profileId,
    target_full_name: parsed.fullName,
    target_phone: parsed.phone,
    target_address: parsed.address,
  })
  assertError(error)
}

export async function listAdminWorkers(): Promise<AdminWorker[]> {
  const { data, error } = await getSupabaseClient()
    .from('workers')
    .select(
      'id, profile_id, employee_number, availability_status, profile:profiles!workers_profile_id_fkey(full_name, email, account_status)',
    )
    .order('employee_number')
  assertError(error)
  const workers = z
    .array(workerSchema.omit({ active_tasks: true, completed_tasks: true }))
    .parse(data)
  const { data: taskData, error: taskError } = await getSupabaseClient()
    .from('collection_tasks')
    .select('worker_id, task_status')
  assertError(taskError)
  const counts = new Map<string, { active: number; completed: number }>()
  for (const task of z
    .array(z.object({ worker_id: uuid, task_status: z.string() }))
    .parse(taskData)) {
    const current = counts.get(task.worker_id) ?? { active: 0, completed: 0 }
    if (task.task_status === 'assigned' || task.task_status === 'in_progress')
      current.active += 1
    if (task.task_status === 'completed') current.completed += 1
    counts.set(task.worker_id, current)
  }
  return workers.map((worker) => ({
    ...worker,
    active_tasks: counts.get(worker.id)?.active ?? 0,
    completed_tasks: counts.get(worker.id)?.completed ?? 0,
  }))
}

export async function listAdminWards() {
  const client = getSupabaseClient()
  const { data, error } = await client
    .from('wards')
    .select('id, ward_number, ward_name, description')
    .order('ward_number')
  assertError(error)
  const wards = z.array(wardSchema.omit({ complaint_count: true })).parse(data)
  const { data: complaints, error: complaintError } = await client
    .from('complaints')
    .select('ward_id')
  assertError(complaintError)
  const counts = new Map<string, number>()
  for (const complaint of z.array(z.object({ ward_id: uuid })).parse(complaints))
    counts.set(complaint.ward_id, (counts.get(complaint.ward_id) ?? 0) + 1)
  return wards.map((ward) => ({ ...ward, complaint_count: counts.get(ward.id) ?? 0 }))
}
export async function saveAdminWard(input: {
  id?: string
  wardNumber: number
  name: string
  description: string
}): Promise<void> {
  const parsed = z
    .object({
      id: uuid.optional(),
      wardNumber: z.number().int().positive(),
      name: z.string().trim().min(1).max(120),
      description: z.string().max(2000),
    })
    .parse(input)
  const query = parsed.id
    ? getSupabaseClient()
        .from('wards')
        .update({
          ward_number: parsed.wardNumber,
          ward_name: parsed.name,
          description: parsed.description.trim() || null,
        })
        .eq('id', parsed.id)
    : getSupabaseClient()
        .from('wards')
        .insert({
          ward_number: parsed.wardNumber,
          ward_name: parsed.name,
          description: parsed.description.trim() || null,
        })
  const { error } = await query
  assertError(error)
}
export async function listAdminCategories() {
  const { data, error } = await getSupabaseClient()
    .from('waste_categories')
    .select('id, name, description, active')
    .order('name')
  assertError(error)
  return z.array(categorySchema).parse(data)
}
export async function saveAdminCategory(input: {
  id?: string
  name: string
  description: string
  active: boolean
}): Promise<void> {
  const parsed = z
    .object({
      id: uuid.optional(),
      name: z.string().trim().min(1).max(100),
      description: z.string().max(2000),
      active: z.boolean(),
    })
    .parse(input)
  const values = {
    name: parsed.name,
    description: parsed.description.trim() || null,
    active: parsed.active,
  }
  const query = parsed.id
    ? getSupabaseClient().from('waste_categories').update(values).eq('id', parsed.id)
    : getSupabaseClient().from('waste_categories').insert(values)
  const { error } = await query
  assertError(error)
}
export async function listAdminSchedules() {
  const { data, error } = await getSupabaseClient()
    .from('collection_schedules')
    .select('id, ward_id, category_id, scheduled_date, scheduled_time, schedule_status')
    .order('scheduled_date')
    .order('scheduled_time')
    .limit(100)
  assertError(error)
  return z.array(scheduleSchema).parse(data)
}
export async function saveAdminSchedule(input: {
  wardId: string
  categoryId: string
  date: string
  time: string
}): Promise<void> {
  const parsed = z
    .object({
      wardId: uuid,
      categoryId: uuid,
      date: z.string().date(),
      time: z.string().min(4),
    })
    .parse(input)
  const { error } = await getSupabaseClient().from('collection_schedules').insert({
    ward_id: parsed.wardId,
    category_id: parsed.categoryId,
    scheduled_date: parsed.date,
    scheduled_time: parsed.time,
  })
  assertError(error)
}
export async function listAdminActivityLogs() {
  const { data, error } = await getSupabaseClient()
    .from('activity_logs')
    .select('id, actor_id, action, entity_type, entity_id, metadata, created_at')
    .order('created_at', { ascending: false })
    .limit(100)
  assertError(error)
  return z.array(logSchema).parse(data)
}
export async function listAdminSettings() {
  const { data, error } = await getSupabaseClient()
    .from('system_settings')
    .select('key, value, description')
    .order('key')
  assertError(error)
  return z
    .array(
      z.object({
        key: z.string(),
        value: z.string(),
        description: z.string().nullable(),
      }),
    )
    .parse(data)
}
export async function saveAdminSetting(key: string, value: string): Promise<void> {
  const parsed = z
    .object({
      key: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/),
      value: z.string().max(5000),
    })
    .parse({ key, value })
  const { error } = await getSupabaseClient()
    .from('system_settings')
    .upsert({ key: parsed.key, value: parsed.value }, { onConflict: 'key' })
  assertError(error)
}

export type AdminWard = z.infer<typeof wardSchema>
export type AdminCategory = z.infer<typeof categorySchema>
export type AdminSchedule = z.infer<typeof scheduleSchema>
export type AdminActivityLog = z.infer<typeof logSchema>
export type { ComplaintPriority }
