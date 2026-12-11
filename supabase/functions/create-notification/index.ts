import { z } from 'npm:zod@4.6.7'
import { authenticate, serviceClient } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z.object({
  userId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(2000),
  type: z.enum(['complaint_update', 'task_assignment', 'schedule_update', 'system']),
})
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    await authenticate(req, ['admin'])
    const input = await readJson(req, schema)
    const { data, error } = await serviceClient()
      .from('notifications')
      .insert({
        user_id: input.userId,
        title: input.title,
        message: input.message,
        notification_type: input.type,
      })
      .select('id, created_at')
      .single()
    if (error) throw error
    return json(data, 201)
  } catch (error) {
    return errorResponse(error)
  }
})
