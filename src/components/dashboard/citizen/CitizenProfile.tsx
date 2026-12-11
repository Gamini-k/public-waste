import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { UserProfile } from '../../../services/authService.ts'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import { getCitizenWard, updateCitizenProfile } from '../../../services/citizenService.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { TextField } from '../../ui/TextField.tsx'
import { formatDashboardDate } from './citizenUi.ts'

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(160),
  phone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number.')
    .max(32)
    .regex(/^\+?[0-9\s().-]+$/, 'Use digits and standard phone punctuation only.'),
  address: z.string().trim().min(3, 'Enter your address.').max(500),
})

type ProfileValues = z.infer<typeof profileSchema>

interface CitizenProfileProps {
  userId: string
  profile: UserProfile
  refreshProfile: () => void
  onSaved: () => void
}

export function CitizenProfile({
  userId,
  profile,
  refreshProfile,
  onSaved,
}: CitizenProfileProps) {
  const [ward, setWard] = useState<{ ward_number: number; ward_name: string } | null>(
    null,
  )
  const [wardError, setWardError] = useState<string | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: profile.full_name ?? '',
      phone: profile.phone ?? '',
      address: profile.address ?? '',
    },
  })

  useEffect(() => {
    let active = true
    if (!profile.ward_id) return
    void getCitizenWard(profile.ward_id)
      .then((registeredWard) => {
        if (active) setWard(registeredWard)
      })
      .catch((error: unknown) => {
        if (active) setWardError(getFriendlyAuthError(error))
      })
    return () => {
      active = false
    }
  }, [profile.ward_id])

  const onSubmit = handleSubmit(async (values) => {
    setRequestError(null)
    setSaved(false)
    try {
      const updatedProfile = await updateCitizenProfile({
        userId,
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
        address: values.address.trim(),
      })
      reset({
        fullName: updatedProfile.full_name ?? '',
        phone: updatedProfile.phone ?? '',
        address: updatedProfile.address ?? '',
      })
      refreshProfile()
      setSaved(true)
      onSaved()
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    }
  })

  return (
    <form className="grid gap-5" noValidate onSubmit={onSubmit}>
      {requestError && <ErrorState description={requestError} />}
      {saved && (
        <p
          className="border-neon/20 bg-neon/[0.05] text-neon rounded-xl border px-4 py-3 text-sm"
          role="status"
        >
          Your profile was updated.
        </p>
      )}
      <Card className="grid gap-5">
        <div>
          <p className="text-neon text-[0.63rem] font-semibold tracking-[0.16em] uppercase">
            ACCOUNT DETAILS
          </p>
          <h3 className="font-display mt-2 text-lg font-semibold text-white">
            Keep your information current
          </h3>
          <p className="text-muted mt-2 text-xs leading-5">
            Email and ward assignment are managed by the account system and cannot be
            changed here.
          </p>
        </div>
        <TextField autoComplete="email" label="Email" readOnly value={profile.email} />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            autoComplete="name"
            error={errors.fullName?.message}
            label="Full name"
            maxLength={160}
            required
            {...register('fullName')}
          />
          <TextField
            autoComplete="tel"
            error={errors.phone?.message}
            label="Phone"
            maxLength={32}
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
          required
          {...register('address')}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Registered ward"
            readOnly
            value={
              profile.ward_id
                ? ward
                  ? `${ward.ward_number} · ${ward.ward_name}`
                  : wardError
                    ? 'Unavailable'
                    : 'Loading ward…'
                : 'No ward assigned'
            }
          />
          <TextField
            label="Member since"
            readOnly
            value={formatDashboardDate(profile.created_at ?? '')}
          />
        </div>
        {wardError && (
          <p className="text-danger text-xs" role="alert">
            {wardError}
          </p>
        )}
        <div>
          <Button loading={isSubmitting} type="submit">
            Save profile
          </Button>
        </div>
      </Card>
    </form>
  )
}
