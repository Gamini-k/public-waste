import { authenticate, serviceClient } from '../_shared/auth.ts'
import { errorResponse, json, preflight } from '../_shared/http.ts'
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    await authenticate(req, ['admin'])
    const client = serviceClient()
    const [profiles, complaints, tasks, records] = await Promise.all([
      client.from('profiles').select('role, account_status'),
      client.from('complaints').select('status, ward_id, created_at'),
      client.from('collection_tasks').select('task_status, worker_id'),
      client.from('collection_records').select('waste_quantity, quantity_unit'),
    ])
    for (const result of [profiles, complaints, tasks, records])
      if (result.error) throw result.error
    const roleCounts = { citizen: 0, worker: 0, admin: 0 }
    for (const row of profiles.data ?? [])
      if (row.role in roleCounts) roleCounts[row.role as keyof typeof roleCounts] += 1
    const statusCounts: Record<string, number> = {}
    for (const row of complaints.data ?? [])
      statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1
    const taskCounts: Record<string, number> = {}
    for (const row of tasks.data ?? [])
      taskCounts[row.task_status] = (taskCounts[row.task_status] ?? 0) + 1
    return json({
      generatedAt: new Date().toISOString(),
      users: roleCounts,
      complaints: statusCounts,
      tasks: taskCounts,
      collectionRecords: records.data?.length ?? 0,
      collectionQuantities: records.data ?? [],
    })
  } catch (error) {
    return errorResponse(error)
  }
})
