import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export interface SupabaseConfig {
  url: string
  publishableKey: string
}

export class SupabaseConfigurationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SupabaseConfigurationError'
  }
}

let client: SupabaseClient | undefined
let clientConfig: SupabaseConfig | undefined

export function getSupabaseConfig(): SupabaseConfig {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim()
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (!url || !publishableKey) {
    const missingVariables = [
      !url && 'VITE_SUPABASE_URL',
      !publishableKey && 'VITE_SUPABASE_PUBLISHABLE_KEY',
    ].filter((variable): variable is string => Boolean(variable))

    throw new SupabaseConfigurationError(
      `Missing ${missingVariables.join(' and ')}. Add these values to your local .env file.`,
    )
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(url)
  } catch (cause) {
    throw new SupabaseConfigurationError(
      `VITE_SUPABASE_URL must be a valid HTTPS URL. ${cause instanceof Error ? cause.message : ''}`.trim(),
    )
  }

  const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname)
  if (
    parsedUrl.protocol !== 'https:' &&
    !(parsedUrl.protocol === 'http:' && isLocalhost)
  ) {
    throw new SupabaseConfigurationError(
      'VITE_SUPABASE_URL must use HTTPS. HTTP is allowed only for a local Supabase instance.',
    )
  }

  return {
    url: parsedUrl.toString().replace(/\/+$/, ''),
    publishableKey,
  }
}

export function getSupabaseClient(): SupabaseClient {
  const config = getSupabaseConfig()

  if (
    !client ||
    clientConfig?.url !== config.url ||
    clientConfig?.publishableKey !== config.publishableKey
  ) {
    client = createClient(config.url, config.publishableKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
    clientConfig = config
  }

  return client
}
