import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z.object({
  complaintId: z.string().uuid(),
  status: z.enum(['verified', 'rejected', 'resolved']),
  reason: z.string().max(1000),
})
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['admin'])
    const input = await readJson(req, schema)
    if (input.status === 'verified' || input.status === 'rejected') {
      if (input.status === 'rejected' && !input.reason.trim())
        throw new Error('A rejection reason is required.')
      const { error } = await ctx.client.rpc('pwm_admin_review_complaint', {
        target_complaint_id: input.complaintId,
        approve: input.status === 'verified',
        review_reason: input.reason.trim() || null,
      })
      if (error) throw error
    } else {
      const { error } = await ctx.client.rpc('pwm_admin_resolve_complaint', {
        target_complaint_id: input.complaintId,
        resolution_reason: input.reason.trim(),
      })
      if (error) throw error
    }
    return json({ complaintId: input.complaintId, status: input.status })
  } catch (error) {
    return errorResponse(error)
  }
})
