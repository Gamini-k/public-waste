import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z
  .object({
    taskId: z.string().uuid(),
    quantity: z.number().positive().max(1000000000),
    unit: z.enum(['kg', 'tonne', 'bag', 'm3']),
    remarks: z.string().max(2000),
    beforeImagePath: z.string().max(1024).nullable(),
    afterImagePath: z.string().min(1).max(1024),
  })
  .refine(
    (v) => v.afterImagePath.startsWith('workers/'),
    'Completion evidence must use a worker storage path.',
  )
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['worker'])
    const input = await readJson(req, schema)
    const expectedPrefix = `workers/${ctx.profileId}/${input.taskId}/`
    if (
      !input.afterImagePath.startsWith(expectedPrefix) ||
      (input.beforeImagePath !== null &&
        !input.beforeImagePath.startsWith(expectedPrefix))
    )
      throw new Error('Evidence path is not authorized for this task.')
    const { error } = await ctx.client.rpc('pwm_worker_complete_task', {
      target_task_id: input.taskId,
      target_waste_quantity: input.quantity,
      target_quantity_unit: input.unit,
      target_collection_remarks: input.remarks.trim() || null,
      target_before_image_path: input.beforeImagePath,
      target_after_image_path: input.afterImagePath,
    })
    if (error) throw error
    return json({ taskId: input.taskId, status: 'completed' })
  } catch (error) {
    return errorResponse(error)
  }
})
