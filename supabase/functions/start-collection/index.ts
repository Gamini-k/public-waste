import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z.object({ taskId: z.string().uuid() })
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['worker'])
    const { taskId } = await readJson(req, schema)
    const { error } = await ctx.client.rpc('pwm_worker_start_task', {
      target_task_id: taskId,
    })
    if (error) throw error
    return json({ taskId, status: 'in_progress' })
  } catch (error) {
    return errorResponse(error)
  }
})
