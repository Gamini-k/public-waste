import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { UserProfile } from '../../services/authService.ts'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import { updateCitizenProfile } from '../../services/citizenService.ts'
import { useAuth } from '../../context/useAuth.ts'
import { Button } from '../../components/ui/Button.tsx'
import { Card } from '../../components/ui/Card.tsx'
import { ErrorState } from '../../components/ui/ErrorState.tsx'
import { PageHeader } from '../../components/ui/PageHeader.tsx'
import { TextField } from '../../components/ui/TextField.tsx'
import { useState } from 'react'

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

export function WorkerProfilePage() {
  const { profile, session, refreshProfile } = useAuth()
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
      fullName: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      address: profile?.address ?? '',
    },
  })

  if (!profile || !session) return null

  const onSubmit = handleSubmit(async (values) => {
    setRequestError(null)
    setSaved(false)
    try {
      const updated = await updateCitizenProfile({ userId: session.user.id, ...values })
      reset({
        fullName: updated.full_name ?? '',
        phone: updated.phone ?? '',
        address: updated.address ?? '',
      })
      refreshProfile()
      setSaved(true)
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    }
  })

  return (
    <div className="grid gap-7">
      <PageHeader
        description="Update the contact details used for field operations."
        eyebrow="Worker account"
        title="My profile"
      />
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
              FIELD ACCOUNT
            </p>
            <p className="text-muted mt-2 text-xs leading-5">
              Email, role, ward, and worker assignment are managed by administrators.
            </p>
          </div>
          <TextField label="Email" readOnly value={profile.email} />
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
          <TextField label="Role" readOnly value="Collection worker" />
          <Button loading={isSubmitting} type="submit">
            Save profile
          </Button>
        </Card>
      </form>
    </div>
  )
}

export type WorkerProfile = UserProfile
