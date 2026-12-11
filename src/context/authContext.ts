import { createContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { UserProfile } from '../services/authService.ts'

export interface AuthContextValue {
  session: Session | null
  profile: UserProfile | null
  sessionLoading: boolean
  profileLoading: boolean
  sessionError: string | null
  profileError: string | null
  refreshProfile: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)
