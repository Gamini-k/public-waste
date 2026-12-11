import { z } from 'npm:zod@4.6.7'
import { authenticate, serviceClient } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'

const schema = z.object({
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  type: z.enum(['complaints', 'collections', 'activity']).default('complaints'),
})

Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    await authenticate(req, ['admin'])
    const input = await readJson(req, schema)
    const client = serviceClient()
    let rows: unknown[] = []
    if (input.type === 'complaints') {
      let query = client
        .from('complaints')
        .select('complaint_number, title, status, priority, ward_id, created_at')
      if (input.from) query = query.gte('created_at', `${input.from}T00:00:00Z`)
      if (input.to) query = query.lte('created_at', `${input.to}T23:59:59Z`)
      const result = await query.order('created_at', { ascending: false })
      if (result.error) throw result.error
      rows = result.data ?? []
    } else if (input.type === 'collections') {
      const result = await client
        .from('collection_records')
        .select('task_id, waste_quantity, quantity_unit, created_at')
        .order('created_at', { ascending: false })
      if (result.error) throw result.error
      rows = result.data ?? []
    } else {
      const result = await client
        .from('activity_logs')
        .select('action, entity_type, entity_id, created_at, metadata')
        .order('created_at', { ascending: false })
        .limit(10000)
      if (result.error) throw result.error
      rows = result.data ?? []
    }
    return json({ type: input.type, generatedAt: new Date().toISOString(), rows })
  } catch (error) {
    return errorResponse(error)
  }
})
