import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z.object({
  complaintId: z.string().uuid(),
  approve: z.boolean(),
  reason: z.string().max(1000),
})
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['admin'])
    const input = await readJson(req, schema)
    if (!input.approve && !input.reason.trim())
      throw new Error('A rejection reason is required.')
    const { error } = await ctx.client.rpc('pwm_admin_review_complaint', {
      target_complaint_id: input.complaintId,
      approve: input.approve,
      review_reason: input.reason.trim() || null,
    })
    if (error) throw error
    return json({
      complaintId: input.complaintId,
      status: input.approve ? 'verified' : 'rejected',
    })
  } catch (error) {
    return errorResponse(error)
  }
})
