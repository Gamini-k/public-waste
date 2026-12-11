import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AuthMessage } from '../../components/auth/AuthMessage.tsx'
import { AuthPageShell } from '../../components/auth/AuthPageShell.tsx'
import { Button } from '../../components/ui/Button.tsx'
import { TextField } from '../../components/ui/TextField.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import {
  getDashboardPath,
  getOwnProfile,
  signInWithPassword,
  signOut,
} from '../../services/authService.ts'
import type { UserRole } from '../../types/waste.ts'

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(320),
  password: z.string().min(1, 'Enter your password.'),
})

type LoginValues = z.infer<typeof loginSchema>

interface LoginRouteState {
  from?: { pathname?: string }
}

function getPostLoginPath(pathname: string | undefined, role: UserRole): string {
  if (pathname?.startsWith(`/${role}/`)) return pathname
  return getDashboardPath(role)
}

export function LoginPage() {
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [requestError, setRequestError] = useState<string | null>(null)
  const location = useLocation()
  const navigate = useNavigate()
  const { session, profile, sessionLoading, profileLoading } = useAuth()
  const routeState = location.state as LoginRouteState | null
  const returnPath = routeState?.from?.pathname

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  useEffect(() => {
    if (session && profile && !profileLoading && profile.account_status === 'active') {
      navigate(getPostLoginPath(returnPath, profile.role), { replace: true })
    }
  }, [navigate, profile, profileLoading, returnPath, session])

  const onSubmit = handleSubmit(async (values) => {
    setRequestError(null)
    try {
      const user = await signInWithPassword(
        values.email.trim().toLowerCase(),
        values.password,
      )
      const userProfile = await getOwnProfile(user.id)
      if (userProfile.account_status !== 'active') {
        await signOut()
        setRequestError(
          'Your account is not active. Contact a system administrator for help.',
        )
        return
      }

      navigate(getPostLoginPath(returnPath, userProfile.role), { replace: true })
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    }
  })

  return (
    <AuthPageShell
      description="Sign in to continue to your secure Public Waste Management workspace."
      eyebrow="WELCOME BACK"
      title="Sign in"
    >
      <form className="grid gap-5" noValidate onSubmit={onSubmit}>
        {returnPath && (
          <AuthMessage tone="info">
            Sign in to continue to the requested page. Your previous session may have
            expired.
          </AuthMessage>
        )}
        {requestError && <AuthMessage>{requestError}</AuthMessage>}
        <TextField
          autoComplete="email"
          error={errors.email?.message}
          label="Email"
          placeholder="you@example.com"
          required
          type="email"
          {...register('email')}
        />
        <div className="grid gap-2">
          <div className="relative">
            <TextField
              autoComplete="current-password"
              className="pr-12"
              error={errors.password?.message}
              label="Password"
              placeholder="Enter your password"
              required
              type={passwordVisible ? 'text' : 'password'}
              {...register('password')}
            />
            <button
              aria-label={passwordVisible ? 'Hide password' : 'Show password'}
              className="text-muted absolute top-9 right-3 flex size-7 items-center justify-center hover:text-white"
              onClick={() => setPasswordVisible((visible) => !visible)}
              type="button"
            >
              {passwordVisible ? (
                <EyeOff aria-hidden="true" size={17} />
              ) : (
                <Eye aria-hidden="true" size={17} />
              )}
            </button>
          </div>
          <Link
            className="text-neon w-fit text-xs font-medium hover:text-white"
            to="/forgot-password"
          >
            Forgot password?
          </Link>
        </div>
        <Button className="w-full" loading={isSubmitting} type="submit">
          Sign in
        </Button>
        <p className="text-muted text-center text-xs leading-5">
          Your authenticated session is securely persisted on this device.
        </p>
        <p className="text-mist text-center text-sm">
          New to CleanCity?{' '}
          <Link className="text-neon font-medium hover:text-white" to="/register">
            Create a citizen account
          </Link>
        </p>
      </form>
      {sessionLoading || profileLoading ? (
        <span className="sr-only">Checking your current session</span>
      ) : null}
    </AuthPageShell>
  )
}
