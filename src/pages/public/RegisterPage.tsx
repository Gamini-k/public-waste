import { zodResolver } from '@hookform/resolvers/zod'
import { Eye, EyeOff } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { AuthMessage } from '../../components/auth/AuthMessage.tsx'
import { AuthPageShell } from '../../components/auth/AuthPageShell.tsx'
import { Button } from '../../components/ui/Button.tsx'
import { SelectField } from '../../components/ui/SelectField.tsx'
import { TextField } from '../../components/ui/TextField.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import {
  getDashboardPath,
  getOwnProfile,
  getRegistrationWards,
  signUpWithPassword,
  type RegistrationWard,
} from '../../services/authService.ts'

const registrationSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name.').max(160),
    email: z.string().trim().email('Enter a valid email address.').max(320),
    phone: z
      .string()
      .trim()
      .min(7, 'Enter a valid phone number.')
      .max(32, 'Phone number must be 32 characters or fewer.')
      .regex(/^\+?[0-9\s().-]+$/, 'Use digits and standard phone punctuation only.'),
    address: z.string().trim().min(3, 'Enter your address.').max(500),
    wardId: z.string().uuid('Choose your ward.'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters.')
      .max(72, 'Password must be 72 characters or fewer.'),
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })

type RegistrationValues = z.infer<typeof registrationSchema>

export function RegisterPage() {
  const [wards, setWards] = useState<RegistrationWard[]>([])
  const [wardsLoading, setWardsLoading] = useState(true)
  const [wardsError, setWardsError] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [successMessage, setSuccessMessage] = useState<string | null>(null)
  const [passwordVisible, setPasswordVisible] = useState(false)
  const navigate = useNavigate()
  const { session, profile, profileLoading } = useAuth()

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      address: '',
      wardId: '',
      password: '',
      confirmPassword: '',
    },
  })

  useEffect(() => {
    let active = true
    void getRegistrationWards()
      .then((availableWards) => {
        if (active) setWards(availableWards)
      })
      .catch((error: unknown) => {
        if (active) setWardsError(getFriendlyAuthError(error))
      })
      .finally(() => {
        if (active) setWardsLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (session && profile && !profileLoading && profile.account_status === 'active') {
      navigate(getDashboardPath(profile.role), { replace: true })
    }
  }, [navigate, profile, profileLoading, session])

  const onSubmit = handleSubmit(async (values) => {
    setRequestError(null)
    setSuccessMessage(null)
    try {
      const result = await signUpWithPassword({
        fullName: values.fullName.trim(),
        email: values.email.trim().toLowerCase(),
        phone: values.phone.trim(),
        password: values.password,
        address: values.address.trim(),
        wardId: values.wardId,
      })

      if (!result.session || !result.user) {
        setSuccessMessage(
          'Account details received. Check your email for a verification link before signing in.',
        )
        return
      }

      const userProfile = await getOwnProfile(result.user.id)
      if (userProfile.role !== 'citizen') {
        throw new Error('Your new account could not be verified as a citizen account.')
      }
      navigate(getDashboardPath('citizen'), { replace: true })
    } catch (error) {
      setRequestError(getFriendlyAuthError(error, 'register'))
    }
  })

  return (
    <AuthPageShell
      description="Create an account to participate in a cleaner, more responsive community."
      eyebrow="JOIN THE COMMUNITY"
      title="Create your account"
    >
      <form className="grid gap-5" noValidate onSubmit={onSubmit}>
        {requestError && <AuthMessage>{requestError}</AuthMessage>}
        {successMessage && <AuthMessage tone="success">{successMessage}</AuthMessage>}
        {wardsError && <AuthMessage>{wardsError}</AuthMessage>}
        <TextField
          autoComplete="name"
          error={errors.fullName?.message}
          label="Full name"
          maxLength={160}
          placeholder="Your full name"
          required
          {...register('fullName')}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            autoComplete="email"
            error={errors.email?.message}
            label="Email"
            maxLength={320}
            placeholder="you@example.com"
            required
            type="email"
            {...register('email')}
          />
          <TextField
            autoComplete="tel"
            error={errors.phone?.message}
            label="Phone"
            maxLength={32}
            placeholder="+1 555 010 1234"
            required
            type="tel"
            {...register('phone')}
          />
        </div>
        <TextField
          autoComplete="street-address"
          error={errors.address?.message}
          label="Address"
          maxLength={500}
          placeholder="Street address and locality"
          required
          {...register('address')}
        />
        <SelectField
          error={errors.wardId?.message}
          label="Ward"
          options={wards.map((ward) => ({
            label: `${ward.ward_number} · ${ward.ward_name}`,
            value: ward.id,
          }))}
          placeholder={wardsLoading ? 'Loading wards…' : 'Choose your ward'}
          required
          {...register('wardId')}
          disabled={wardsLoading || wards.length === 0 || Boolean(wardsError)}
        />
        {!wardsLoading && !wardsError && wards.length === 0 && (
          <p className="text-muted -mt-3 text-xs">
            No wards have been configured yet. Contact an administrator to continue.
          </p>
        )}
        <div className="relative">
          <TextField
            autoComplete="new-password"
            className="pr-12"
            error={errors.password?.message}
            label="Password"
            maxLength={72}
            placeholder="At least 8 characters"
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
        <TextField
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          label="Confirm password"
          placeholder="Enter your password again"
          required
          type={passwordVisible ? 'text' : 'password'}
          {...register('confirmPassword')}
        />
        <AuthMessage tone="info">
          New registrations are always Citizen accounts. Worker access is granted only by
          an authorized administrator.
        </AuthMessage>
        <Button
          className="w-full"
          disabled={wardsLoading || wards.length === 0 || Boolean(wardsError)}
          loading={isSubmitting}
          type="submit"
        >
          Create citizen account
        </Button>
        <p className="text-mist text-center text-sm">
          Already registered?{' '}
          <Link className="text-neon font-medium hover:text-white" to="/login">
            Sign in
          </Link>
        </p>
      </form>
    </AuthPageShell>
  )
}
