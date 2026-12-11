import {
  createClient,
  type SupabaseClient,
  type User,
} from 'npm:@supabase/supabase-js@2.120.0'

export type AppRole = 'citizen' | 'worker' | 'admin'
export interface AuthContext {
  user: User
  role: AppRole
  profileId: string
  client: SupabaseClient
}

function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Missing server configuration: ${name}`)
  return value
}

export async function authenticate(
  req: Request,
  roles?: AppRole[],
): Promise<AuthContext> {
  const header = req.headers.get('Authorization')
  if (!header?.startsWith('Bearer ')) throw new Error('Authentication is required.')
  const token = header.slice(7).trim()
  if (!token) throw new Error('Authentication is required.')
  const client = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
  const { data: userResult, error: userError } = await client.auth.getUser(token)
  if (userError || !userResult.user) throw new Error('Authentication is required.')
  const { data: profile, error } = await client
    .from('profiles')
    .select('id, role, account_status')
    .eq('id', userResult.user.id)
    .maybeSingle()
  if (error || !profile || profile.account_status !== 'active')
    throw new Error('Active account access is required.')
  const role = profile.role as AppRole
  if (!['citizen', 'worker', 'admin'].includes(role) || (roles && !roles.includes(role)))
    throw new Error('This role is not authorized for the operation.')
  return { user: userResult.user, role, profileId: profile.id, client }
}

export function serviceClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
