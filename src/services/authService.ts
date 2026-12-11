import type { Session, User } from '@supabase/supabase-js'
import { z } from 'zod'
import { getSupabaseClient } from '../lib/supabase.ts'
import type { UserRole } from '../types/waste.ts'

export interface SignUpResult {
  user: User | null
  session: Session | null
}

export interface RegistrationDetails {
  fullName: string
  email: string
  phone: string
  password: string
  address: string
  wardId: string
}

export interface UserProfile {
  id: string
  full_name: string | null
  email: string
  phone: string | null
  address: string | null
  ward_id: string | null
  role: UserRole
  account_status: 'active' | 'suspended' | 'disabled'
  created_at: string
}

export interface RegistrationWard {
  id: string
  ward_number: number
  ward_name: string
}

export function getDashboardPath(role: UserRole): string {
  return `/${role}/dashboard`
}

const userProfileSchema = z.object({
  id: z.string().uuid(),
  full_name: z.string().nullable(),
  email: z.string().email(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  ward_id: z.string().uuid().nullable(),
  role: z.enum(['citizen', 'worker', 'admin']),
  account_status: z.enum(['active', 'suspended', 'disabled']),
  created_at: z.string(),
})

const registrationWardSchema = z.object({
  id: z.string().uuid(),
  ward_number: z.number().int().positive(),
  ward_name: z.string(),
})

function getEmailRedirectUrl(path: string): string {
  return new URL(path, window.location.origin).toString()
}

export async function signInWithPassword(email: string, password: string): Promise<User> {
  const { data, error } = await getSupabaseClient().auth.signInWithPassword({
    email,
    password,
  })

  if (error) throw error
  if (!data.user) {
    throw new Error('Supabase did not return an authenticated user.')
  }

  return data.user
}

export async function signUpWithPassword(
  details: RegistrationDetails,
): Promise<SignUpResult> {
  const { data, error } = await getSupabaseClient().auth.signUp({
    email: details.email,
    password: details.password,
    options: {
      emailRedirectTo: getEmailRedirectUrl('/login'),
      data: {
        full_name: details.fullName,
        phone: details.phone,
        address: details.address,
        ward_id: details.wardId,
      },
    },
  })

  if (error) throw error

  return {
    user: data.user,
    session: data.session,
  }
}

export async function getOwnProfile(userId: string): Promise<UserProfile> {
  const { data, error } = await getSupabaseClient()
    .from('profiles')
    .select(
      'id, full_name, email, phone, address, ward_id, role, account_status, created_at',
    )
    .eq('id', userId)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    throw new Error(
      'Your account profile is not available yet. If you just registered, verify your email and try signing in again.',
    )
  }

  return userProfileSchema.parse(data)
}

export async function getRegistrationWards(): Promise<RegistrationWard[]> {
  const { data, error } = await getSupabaseClient()
    .from('wards')
    .select('id, ward_number, ward_name')
    .order('ward_number', { ascending: true })

  if (error) throw error

  return z.array(registrationWardSchema).parse(data)
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
    redirectTo: getEmailRedirectUrl('/reset-password'),
  })

  if (error) throw error
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await getSupabaseClient().auth.updateUser({ password })
  if (error) throw error
}

export async function signOut(): Promise<void> {
  const { error } = await getSupabaseClient().auth.signOut({ scope: 'local' })
  if (error) throw error
}

export async function getCurrentSession(): Promise<Session | null> {
  const { data, error } = await getSupabaseClient().auth.getSession()
  if (error) throw error

  return data.session
}

export function subscribeToAuthChanges(
  callback: (session: Session | null) => void,
): () => void {
  const {
    data: { subscription },
  } = getSupabaseClient().auth.onAuthStateChange((_event, session) => {
    callback(session)
  })

  return () => subscription.unsubscribe()
}
