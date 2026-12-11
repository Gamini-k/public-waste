import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('provision'),
    profileId: z.string().uuid(),
    employeeNumber: z.string().trim().min(1).max(64),
  }),
  z.object({
    action: z.literal('availability'),
    workerId: z.string().uuid(),
    status: z.enum(['available', 'unavailable', 'on_leave']),
  }),
])
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['admin'])
    const input = await readJson(req, schema)
    if (input.action === 'provision') {
      const { data, error } = await ctx.client.rpc('pwm_admin_provision_worker', {
        target_profile_id: input.profileId,
        target_employee_number: input.employeeNumber,
      })
      if (error) throw error
      return json({ workerId: data }, 201)
    }
    const { data, error } = await ctx.client
      .from('workers')
      .update({ availability_status: input.status })
      .eq('id', input.workerId)
      .select('id, availability_status')
      .single()
    if (error) throw error
    return json(data)
  } catch (error) {
    return errorResponse(error)
  }
})
