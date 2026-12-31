import { getSupabaseClient } from '../lib/supabase.ts'

interface FunctionEnvelope<T> {
  ok: boolean
  data?: T
}

interface FunctionErrorEnvelope {
  ok?: boolean
  data?: {
    code?: unknown
    message?: unknown
  }
}

async function throwFunctionError(error: unknown): Promise<never> {
  const context =
    typeof error === 'object' && error !== null
      ? (error as { context?: unknown }).context
      : undefined

  if (context instanceof Response) {
    let payload: FunctionErrorEnvelope | undefined
    try {
      payload = (await context.clone().json()) as FunctionErrorEnvelope
    } catch {
      // Keep the original Supabase error when the response is not JSON.
    }
    if (payload) {
      const code = typeof payload.data?.code === 'string' ? payload.data.code : undefined
      const message =
        typeof payload.data?.message === 'string' ? payload.data.message : undefined
      if (message) {
        const parsedError = new Error(message)
        if (code) Object.assign(parsedError, { code })
        throw parsedError
      }
    }
  }

  throw error
}

export async function invokeBackendFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke(name, { body })
  if (error) {
    const rawMessage = error instanceof Error ? error.message.toLowerCase() : ''
    const errorName = error instanceof Error ? error.name : ''
    if (
      errorName === 'FunctionsFetchError' ||
      rawMessage.includes('failed to fetch') ||
      rawMessage.includes('network')
    ) {
      throw new Error(
        `The ${name} function is unavailable. Deploy it with Supabase CLI and try again.`,
      )
    }
    await throwFunctionError(error)
  }
  const envelope = data as FunctionEnvelope<T>
  if (!envelope?.ok) {
    throw new Error('The backend operation was rejected.')
  }
  return envelope.data as T
}
