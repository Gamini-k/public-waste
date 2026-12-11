import {
  getSupabaseConfig,
  SupabaseConfigurationError,
  type SupabaseConfig,
} from '../lib/supabase.ts'

export interface DatabaseConnectionCheck {
  restApiReachable: true
  statusCode: number
}

export class SupabaseConnectionError extends Error {
  readonly statusCode?: number

  constructor(message: string, options?: { cause?: unknown; statusCode?: number }) {
    super(message, { cause: options?.cause })
    this.name = 'SupabaseConnectionError'
    this.statusCode = options?.statusCode
  }
}

export async function testDatabaseConnection(
  signal?: AbortSignal,
): Promise<DatabaseConnectionCheck> {
  let config: SupabaseConfig
  try {
    config = getSupabaseConfig()
  } catch (error) {
    if (error instanceof SupabaseConfigurationError) throw error
    throw new SupabaseConnectionError('Supabase configuration could not be read.', {
      cause: error,
    })
  }

  let response: Response
  try {
    response = await fetch(`${config.url}/rest/v1/`, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Authorization: `Bearer ${config.publishableKey}`,
        Accept: 'application/openapi+json',
      },
      signal,
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new SupabaseConnectionError(
      'Could not reach the Supabase REST API. Check the project URL and network connection.',
      { cause: error },
    )
  }

  if (!response.ok) {
    throw new SupabaseConnectionError(
      `Supabase REST API responded with HTTP ${response.status}. Verify the project URL and publishable key.`,
      { statusCode: response.status },
    )
  }

  return {
    restApiReachable: true,
    statusCode: response.status,
  }
}
