import { z } from 'npm:zod@4.6.7'
import { authenticate } from '../_shared/auth.ts'
import { errorResponse, json, preflight, readJson } from '../_shared/http.ts'
const schema = z
  .object({
    categoryId: z.string().uuid(),
    wardId: z.string().uuid(),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(5000),
    address: z.string().trim().min(3).max(500),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
  })
  .refine(
    (v) => (v.latitude === null) === (v.longitude === null),
    'Both coordinates must be supplied together.',
  )
Deno.serve(async (req) => {
  const cors = preflight(req)
  if (cors) return cors
  try {
    const ctx = await authenticate(req, ['citizen'])
    const input = await readJson(req, schema)
    const { data, error } = await ctx.client
      .from('complaints')
      .insert({
        citizen_id: ctx.profileId,
        category_id: input.categoryId,
        ward_id: input.wardId,
        title: input.title,
        description: input.description,
        address: input.address,
        latitude: input.latitude,
        longitude: input.longitude,
      })
      .select('id, complaint_number, status, created_at')
      .single()
    if (error) throw error
    return json(data, 201)
  } catch (error) {
    return errorResponse(error)
  }
})
