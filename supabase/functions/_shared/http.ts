import { z } from 'npm:zod@4.6.7'

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json',
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ ok: status < 400, data }), {
    status,
    headers: corsHeaders,
  })
}

export function errorResponse(error: unknown): Response {
  const message = error instanceof Error ? error.message : 'Request failed.'
  const status =
    error instanceof z.ZodError
      ? 400
      : /authentication is required/i.test(message)
        ? 401
        : /permission|authorized|forbidden|role/i.test(message)
          ? 403
          : /not found/i.test(message)
            ? 404
            : /duplicate|unique|already exists/i.test(message)
              ? 409
              : 400
  console.error(JSON.stringify({ event: 'edge_function_error', status, message }))
  return json(
    {
      code:
        status === 400
          ? 'invalid_request'
          : status === 401
            ? 'unauthorized'
            : status === 403
              ? 'forbidden'
              : 'operation_failed',
      message:
        status === 400 ? message : 'The requested operation could not be completed.',
    },
    status,
  )
}

export async function readJson<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  return schema.parse(await req.json())
}

export function preflight(req: Request): Response | null {
  return req.method === 'OPTIONS' ? new Response('ok', { headers: corsHeaders }) : null
}
