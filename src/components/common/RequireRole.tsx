import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { UserRole } from '../../types/waste.ts'
import { useAuth } from '../../context/useAuth.ts'
import { getDashboardPath } from '../../services/authService.ts'
import { Button } from '../ui/Button.tsx'
import { ButtonLink } from '../ui/ButtonLink.tsx'
import { LoadingState } from '../ui/Spinner.tsx'

interface RequireRoleProps {
  roles: UserRole[]
  children: ReactNode
}

export function RequireRole({ roles, children }: RequireRoleProps) {
  const location = useLocation()
  const {
    session,
    profile,
    sessionLoading,
    profileLoading,
    sessionError,
    profileError,
    refreshProfile,
  } = useAuth()

  if (sessionLoading) return <LoadingState label="Restoring your secure session" />

  if (sessionError) {
    return (
      <section className="mx-auto grid min-h-[50vh] max-w-xl content-center text-center">
        <h1 className="font-display text-2xl font-semibold text-white">
          Authentication is unavailable
        </h1>
        <p className="text-mist mt-3 text-sm leading-6">{sessionError}</p>
        <ButtonLink className="mx-auto mt-6" to="/login">
          Go to sign in
        </ButtonLink>
      </section>
    )
  }

  if (!session) {
    return <Navigate replace state={{ from: location }} to="/login" />
  }

  if (profileLoading) return <LoadingState label="Checking your account access" />

  if (profileError) {
    return (
      <section className="mx-auto grid min-h-[50vh] max-w-xl content-center text-center">
        <h1 className="font-display text-2xl font-semibold text-white">
          We could not verify your account
        </h1>
        <p className="text-mist mt-3 text-sm leading-6">{profileError}</p>
        <Button className="mx-auto mt-6" onClick={refreshProfile} variant="secondary">
          Try again
        </Button>
      </section>
    )
  }

  if (!profile) {
    return <Navigate replace to="/login" />
  }

  if (profile.account_status !== 'active') {
    return (
      <section className="mx-auto grid min-h-[50vh] max-w-xl content-center text-center">
        <h1 className="font-display text-2xl font-semibold text-white">
          Account access is paused
        </h1>
        <p className="text-mist mt-3 text-sm leading-6">
          Your account is not active. Contact a system administrator for help.
        </p>
        <ButtonLink className="mx-auto mt-6" to="/">
          Return home
        </ButtonLink>
      </section>
    )
  }

  if (!roles.includes(profile.role)) {
    return <Navigate replace to={getDashboardPath(profile.role)} />
  }

  return children
}
