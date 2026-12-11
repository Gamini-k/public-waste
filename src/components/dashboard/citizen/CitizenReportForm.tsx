import { zodResolver } from '@hookform/resolvers/zod'
import { LocateFixed, MapPin, Paperclip } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { z } from 'zod'
import type { UserProfile } from '../../../services/authService.ts'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import {
  createCitizenComplaint,
  getActiveWasteCategories,
  getCitizenWard,
  MAX_EVIDENCE_IMAGE_BYTES,
  MAX_EVIDENCE_IMAGES,
  type ComplaintRecord,
  type WasteCategory,
} from '../../../services/citizenService.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { EmptyState } from '../../ui/EmptyState.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { SelectField } from '../../ui/SelectField.tsx'
import { TextField } from '../../ui/TextField.tsx'
import { LocationPickerMap } from '../../maps/LocationMaps.tsx'
import { LocalImagePreviews } from '../../common/LocalImagePreviews.tsx'

const allowedImageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
])

const imageSchema = z
  .instanceof(File)
  .refine(
    (file) => file.size <= MAX_EVIDENCE_IMAGE_BYTES,
    'Each image must be 10 MiB or smaller.',
  )
  .refine(
    (file) => allowedImageTypes.has(file.type),
    'Use a JPEG, PNG, WebP, HEIC, or HEIF image.',
  )

const reportSchema = z
  .object({
    title: z.string().trim().min(3, 'Enter at least 3 characters.').max(160),
    categoryId: z.string().uuid('Choose a waste category.'),
    description: z
      .string()
      .trim()
      .min(10, 'Add at least 10 characters of detail.')
      .max(5000),
    address: z.string().trim().min(3, 'Enter the incident location.').max(500),
    latitude: z.number().min(-90).max(90).nullable(),
    longitude: z.number().min(-180).max(180).nullable(),
    images: z
      .array(imageSchema)
      .max(MAX_EVIDENCE_IMAGES, `Choose up to ${MAX_EVIDENCE_IMAGES} images.`),
  })
  .refine((values) => (values.latitude === null) === (values.longitude === null), {
    message: 'Capture both location coordinates together.',
    path: ['latitude'],
  })

type ReportValues = z.infer<typeof reportSchema>

interface CitizenReportFormProps {
  userId: string
  profile: UserProfile
  onSubmitted: (complaint: ComplaintRecord, imageWarnings: string[]) => void
  onEditProfile: () => void
}

export function CitizenReportForm({
  userId,
  profile,
  onSubmitted,
  onEditProfile,
}: CitizenReportFormProps) {
  const [categories, setCategories] = useState<WasteCategory[]>([])
  const [categoryLoading, setCategoryLoading] = useState(true)
  const [categoryError, setCategoryError] = useState<string | null>(null)
  const [categoryRevision, setCategoryRevision] = useState(0)
  const [wardResult, setWardResult] = useState<{
    wardId: string
    ward: { ward_number: number; ward_name: string } | null
    error: string | null
  } | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [locationMessage, setLocationMessage] = useState<string | null>(null)
  const [locationLoading, setLocationLoading] = useState(false)
  const [selectedImages, setSelectedImages] = useState<File[]>([])
  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ReportValues>({
    resolver: zodResolver(reportSchema),
    defaultValues: {
      title: '',
      categoryId: '',
      description: '',
      address: profile.address ?? '',
      latitude: null,
      longitude: null,
      images: [],
    },
  })
  const selectedLatitude = useWatch({ control, name: 'latitude' })
  const selectedLongitude = useWatch({ control, name: 'longitude' })
  const ward = wardResult?.wardId === profile.ward_id ? wardResult.ward : null
  const wardError = !profile.ward_id
    ? 'Your profile has no registered ward. Update your account details or contact an administrator.'
    : wardResult?.wardId === profile.ward_id
      ? wardResult.error
      : null
  const wardLoading = Boolean(profile.ward_id) && wardResult?.wardId !== profile.ward_id
  useEffect(() => {
    let active = true
    void getActiveWasteCategories()
      .then((availableCategories) => {
        if (active) setCategories(availableCategories)
      })
      .catch((error: unknown) => {
        if (active) setCategoryError(getFriendlyAuthError(error))
      })
      .finally(() => {
        if (active) setCategoryLoading(false)
      })
    return () => {
      active = false
    }
  }, [categoryRevision])

  useEffect(() => {
    const wardId = profile.ward_id
    if (!wardId) return
    let active = true
    void getCitizenWard(wardId)
      .then((registeredWard) => {
        if (active) {
          setWardResult({
            wardId,
            ward: registeredWard,
            error: null,
          })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setWardResult({
            wardId,
            ward: null,
            error: getFriendlyAuthError(error),
          })
        }
      })
    return () => {
      active = false
    }
  }, [profile.ward_id])

  function captureLocation() {
    setLocationMessage(null)
    if (!navigator.geolocation) {
      setLocationMessage(
        'Location capture is not available in this browser. Enter the address manually.',
      )
      return
    }

    setLocationLoading(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setValue('latitude', coords.latitude, { shouldValidate: true })
        setValue('longitude', coords.longitude, { shouldValidate: true })
        setLocationMessage('Current coordinates added to this report.')
        setLocationLoading(false)
      },
      () => {
        setLocationMessage(
          'Location permission was unavailable. You can still enter the address manually.',
        )
        setLocationLoading(false)
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 },
    )
  }

  const onSubmit = handleSubmit(async (values) => {
    setRequestError(null)
    if (!ward || !profile.ward_id) {
      setRequestError(
        'Your registered ward could not be verified. Update your profile or contact an administrator.',
      )
      return
    }
    if (!profile.phone) {
      setRequestError(
        'Add a contact phone number to your profile before submitting a report.',
      )
      return
    }

    try {
      const { complaint, imageWarnings } = await createCitizenComplaint({
        citizenId: userId,
        categoryId: values.categoryId,
        wardId: profile.ward_id,
        title: values.title.trim(),
        description: values.description.trim(),
        address: values.address.trim(),
        latitude: values.latitude,
        longitude: values.longitude,
        images: values.images,
      })
      onSubmitted(complaint, imageWarnings)
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    }
  })

  if (categoryError) {
    return (
      <ErrorState
        description={categoryError}
        onRetry={() => {
          setCategoryError(null)
          setCategoryLoading(true)
          setCategoryRevision((revision) => revision + 1)
        }}
      />
    )
  }

  return (
    <form className="grid gap-5" noValidate onSubmit={onSubmit}>
      {requestError && (
        <p
          className="border-danger/25 bg-danger/[0.06] text-danger rounded-xl border px-4 py-3 text-sm"
          role="alert"
        >
          {requestError}
        </p>
      )}
      <Card className="grid gap-5">
        <div>
          <p className="text-neon text-[0.63rem] font-semibold tracking-[0.16em] uppercase">
            REPORT DETAILS
          </p>
          <h3 className="font-display mt-2 text-lg font-semibold text-white">
            Tell us what needs attention
          </h3>
        </div>
        <TextField
          error={errors.title?.message}
          label="Complaint title"
          maxLength={160}
          placeholder="For example, overflowing public bin"
          required
          {...register('title')}
        />
        <SelectField
          error={errors.categoryId?.message}
          label="Waste category"
          options={categories.map(({ id, name }) => ({ label: name, value: id }))}
          placeholder={categoryLoading ? 'Loading categories…' : 'Choose a category'}
          required
          {...register('categoryId')}
          disabled={categoryLoading || categories.length === 0}
        />
        {!categoryLoading && categories.length === 0 && (
          <p className="text-muted -mt-3 text-xs">
            No active waste categories are available right now.
          </p>
        )}
        <div className="grid gap-2">
          <label
            className="text-mist text-sm font-medium"
            htmlFor="complaint-description"
          >
            Description{' '}
            <span aria-hidden="true" className="text-neon ml-1">
              *
            </span>
          </label>
          <textarea
            aria-describedby={
              errors.description ? 'complaint-description-error' : undefined
            }
            aria-invalid={Boolean(errors.description)}
            className={`bg-abyss placeholder:text-muted focus:border-neon/60 focus:ring-neon/8 min-h-32 w-full resize-y rounded-xl border px-3.5 py-3 text-sm leading-6 text-white transition outline-none focus:ring-4 ${
              errors.description ? 'border-danger/60' : 'border-line'
            }`}
            id="complaint-description"
            maxLength={5000}
            placeholder="Describe the waste, how long it has been there, and any details that may help the collection team."
            {...register('description')}
          />
          {errors.description?.message && (
            <p className="text-danger text-xs" id="complaint-description-error">
              {errors.description.message}
            </p>
          )}
        </div>
      </Card>

      <Card className="grid gap-5">
        <div>
          <p className="text-neon text-[0.63rem] font-semibold tracking-[0.16em] uppercase">
            LOCATION & CONTACT
          </p>
          <h3 className="font-display mt-2 text-lg font-semibold text-white">
            Where should the team go?
          </h3>
        </div>
        <TextField
          autoComplete="street-address"
          error={errors.address?.message}
          label="Incident address"
          maxLength={500}
          placeholder="Street, landmark, and locality"
          required
          {...register('address')}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button
            leadingIcon={<LocateFixed aria-hidden="true" size={16} />}
            loading={locationLoading}
            onClick={captureLocation}
            size="sm"
            type="button"
            variant="secondary"
          >
            Use current location
          </Button>
          {locationMessage && (
            <span className="text-muted text-xs" role="status">
              {locationMessage}
            </span>
          )}
        </div>
        {errors.latitude?.message && (
          <p className="text-danger -mt-3 text-xs">{errors.latitude.message}</p>
        )}
        <LocationPickerMap
          latitude={selectedLatitude}
          longitude={selectedLongitude}
          onPick={(latitude, longitude) => {
            setValue('latitude', latitude, { shouldValidate: true })
            setValue('longitude', longitude, { shouldValidate: true })
            setLocationMessage('Map location selected for this report.')
          }}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Registered ward"
            readOnly
            value={
              wardLoading
                ? 'Checking ward…'
                : ward
                  ? `${ward.ward_number} · ${ward.ward_name}`
                  : 'Unavailable'
            }
          />
          <TextField
            autoComplete="tel"
            label="Contact phone"
            readOnly
            value={profile.phone ?? 'Not provided'}
          />
          <TextField label="Contact email" readOnly value={profile.email} />
        </div>
        {wardError && (
          <p className="text-danger text-sm" role="alert">
            {wardError}
          </p>
        )}
        {!profile.phone && (
          <div className="border-warning/20 bg-warning/[0.05] rounded-xl border px-4 py-3 text-sm">
            <p className="text-warning">
              Add a phone number before submitting a complaint.
            </p>
            <Button className="mt-2" onClick={onEditProfile} size="sm" variant="ghost">
              Edit profile
            </Button>
          </div>
        )}
        {ward && (
          <p className="text-muted flex items-center gap-2 text-xs">
            <MapPin aria-hidden="true" size={14} />
            This complaint will be routed to your registered ward.
          </p>
        )}
      </Card>

      <Card className="grid gap-4">
        <div className="flex items-start gap-3">
          <span className="border-line bg-abyss text-neon flex size-10 shrink-0 items-center justify-center rounded-xl border">
            <Paperclip aria-hidden="true" size={17} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-white">Add photographs</h3>
            <p className="text-muted mt-1 text-xs leading-5">
              Optional. Up to {MAX_EVIDENCE_IMAGES} JPEG, PNG, WebP, HEIC, or HEIF images;
              10 MiB each.
            </p>
          </div>
        </div>
        <input
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          aria-describedby={errors.images ? 'complaint-images-error' : undefined}
          aria-invalid={Boolean(errors.images)}
          className="text-mist file:border-line file:bg-panel-raised file:text-mist file:hover:border-neon/30 w-full text-sm file:mr-3 file:min-h-10 file:rounded-xl file:border file:px-3 file:font-medium file:transition"
          id="complaint-images"
          multiple
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            setSelectedImages(files)
            setValue('images', files, {
              shouldValidate: true,
              shouldDirty: true,
            })
            event.currentTarget.value = ''
          }}
          type="file"
        />
        {errors.images?.message && (
          <p className="text-danger text-xs" id="complaint-images-error">
            {errors.images.message}
          </p>
        )}
        {selectedImages.length > 0 && (
          <LocalImagePreviews files={selectedImages} label="Selected complaint image" />
        )}
        {selectedImages.length > 0 && (
          <ul className="grid gap-2">
            {selectedImages.map((image, index) => (
              <li
                className="border-line bg-abyss flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs"
                key={`${image.name}-${image.lastModified}`}
              >
                <span className="text-mist truncate">{image.name}</span>
                <Button
                  onClick={() => {
                    const nextImages = selectedImages.filter(
                      (_, imageIndex) => imageIndex !== index,
                    )
                    setSelectedImages(nextImages)
                    setValue('images', nextImages, {
                      shouldValidate: true,
                      shouldDirty: true,
                    })
                  }}
                  size="sm"
                  variant="ghost"
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!categoryLoading && categories.length === 0 && (
        <EmptyState
          description="An administrator must add an active category before reports can be submitted."
          title="Reporting is temporarily unavailable"
        />
      )}
      <Button
        className="w-full sm:w-fit"
        disabled={
          categoryLoading ||
          categories.length === 0 ||
          wardLoading ||
          !ward ||
          !profile.phone
        }
        loading={isSubmitting}
        type="submit"
      >
        Submit complaint
      </Button>
    </form>
  )
}
