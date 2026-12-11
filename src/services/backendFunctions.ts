import { getSupabaseClient } from '../lib/supabase.ts'

interface FunctionEnvelope<T> {
  ok: boolean
  data?: T
}

export async function invokeBackendFunction<T>(
  name: string,
  body: Record<string, unknown>,
): Promise<T> {
  const { data, error } = await getSupabaseClient().functions.invoke(name, { body })
  if (error) throw error
  const envelope = data as FunctionEnvelope<T>
  if (!envelope?.ok) {
    throw new Error('The backend operation was rejected.')
  }
  return envelope.data as T
}
