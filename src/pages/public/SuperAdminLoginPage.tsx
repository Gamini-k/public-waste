import { zodResolver } from '@hookform/resolvers/zod'
import { ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AuthMessage } from '../../components/auth/AuthMessage.tsx'
import { AuthPageShell } from '../../components/auth/AuthPageShell.tsx'
import { Button } from '../../components/ui/Button.tsx'
import { TextField } from '../../components/ui/TextField.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import { getOwnProfile, signInWithPassword, signOut } from '../../services/authService.ts'
import { SUPER_ADMIN_LOGIN_EMAIL } from '../../utils/rbac.ts'

const schema = z.object({
  password: z.string().min(1, 'Enter your password.'),
})

type Values = z.infer<typeof schema>

export function SuperAdminLoginPage() {
  const [requestError, setRequestError] = useState<string | null>(null)
  const navigate = useNavigate()
  const { session, profile, sessionLoading, profileLoading } = useAuth()
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { password: '' },
  })

  useEffect(() => {
    if (
      session &&
      profile &&
      !profileLoading &&
      profile.account_status === 'active' &&
      profile.email.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL &&
      (profile.role === 'super_admin' || profile.role === 'admin')
    ) {
      navigate('/admin/dashboard', { replace: true })
    }
  }, [navigate, profile, profileLoading, session])

  const onSubmit = handleSubmit(async ({ password }) => {
    setRequestError(null)
    let authenticated = false
    try {
      const user = await signInWithPassword(SUPER_ADMIN_LOGIN_EMAIL, password)
      authenticated = true
      const userProfile = await getOwnProfile(user.id)
      const authorized =
        user.email?.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL &&
        userProfile.email.toLowerCase() === SUPER_ADMIN_LOGIN_EMAIL &&
        (userProfile.role === 'super_admin' || userProfile.role === 'admin') &&
        userProfile.account_status === 'active'

      if (!authorized) {
        await signOut()
        setRequestError(
          'This account is not provisioned for the authorized Super Admin portal.',
        )
        return
      }

      navigate('/admin/dashboard', { replace: true })
    } catch (error) {
      if (authenticated) await signOut().catch(() => null)
      setRequestError(getFriendlyAuthError(error))
    }
  })

  return (
    <AuthPageShell
      description="Restricted municipal control access. Supabase verifies the account role and the authorized email before opening the Super Admin dashboard."
      eyebrow="AUTHORIZED MUNICIPAL ACCESS"
      title="Super Admin Login"
    >
      <form className="grid gap-5" noValidate onSubmit={onSubmit}>
        <AuthMessage tone="info">
          This portal is restricted to the authorized Super Admin account.
        </AuthMessage>
        <div className="border-line bg-abyss rounded-xl border px-4 py-3">
          <span className="text-muted block text-xs font-semibold tracking-wide uppercase">
            Authorized account
          </span>
          <span className="text-ink mt-1 block text-sm">{SUPER_ADMIN_LOGIN_EMAIL}</span>
        </div>
        {requestError && <AuthMessage>{requestError}</AuthMessage>}
        <TextField
          autoComplete="current-password"
          error={errors.password?.message}
          label="Password"
          placeholder="Enter your password"
          required
          type="password"
          {...register('password')}
        />
        <Link
          className="text-neon hover:text-ink w-fit text-xs font-medium"
          to="/forgot-password"
        >
          Forgot password?
        </Link>
        <Button className="w-full" loading={isSubmitting} type="submit">
          <ShieldCheck aria-hidden="true" size={17} />
          Sign in to Super Admin
        </Button>
        <p className="text-muted text-center text-xs leading-5">
          Access is checked against the active Supabase profile and the server-side
          authorized account rule.
        </p>
        <Link className="text-muted hover:text-ink text-center text-xs" to="/login/admin">
          Ward Admin login
        </Link>
      </form>
      {sessionLoading || profileLoading ? (
        <span className="sr-only">Checking your current session</span>
      ) : null}
    </AuthPageShell>
  )
}
