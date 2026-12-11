import { useEffect, useState } from 'react'
import { ArrowLeft, ImageOff, MapPin } from 'lucide-react'
import { format } from 'date-fns'
import {
  getCitizenComplaintDetail,
  type ComplaintDetail,
} from '../../../services/citizenService.ts'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { EmptyState } from '../../ui/EmptyState.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { ComplaintLocationMap } from '../../maps/LocationMaps.tsx'
import { LoadingState } from '../../ui/Spinner.tsx'
import { StatusBadge } from '../../ui/StatusBadge.tsx'
import {
  formatComplaintStatus,
  formatDashboardDate,
  getComplaintStatusTone,
} from './citizenUi.ts'

interface CitizenComplaintDetailsProps {
  userId: string
  complaintId: string
  onBack: () => void
  onGiveFeedback: () => void
}

interface DetailLoadState {
  key: string
  detail: ComplaintDetail | null
  error: string | null
}

export function CitizenComplaintDetails({
  userId,
  complaintId,
  onBack,
  onGiveFeedback,
}: CitizenComplaintDetailsProps) {
  const [revision, setRevision] = useState(0)
  const [loadState, setLoadState] = useState<DetailLoadState | null>(null)
  const requestKey = `${userId}:${complaintId}:${revision}`

  useEffect(() => {
    let active = true
    void getCitizenComplaintDetail(userId, complaintId)
      .then((detail) => {
        if (active) setLoadState({ key: requestKey, detail, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadState({
            key: requestKey,
            detail: null,
            error: getFriendlyAuthError(error),
          })
        }
      })
    return () => {
      active = false
    }
  }, [complaintId, requestKey, userId])

  const current = loadState?.key === requestKey ? loadState : null
  if (!current) return <LoadingState label="Loading complaint details" />
  if (current.error) {
    return (
      <ErrorState
        description={current.error}
        onRetry={() => setRevision((value) => value + 1)}
      />
    )
  }
  if (!current.detail) {
    return (
      <div className="grid gap-4">
        <Button
          className="w-fit"
          leadingIcon={<ArrowLeft size={15} />}
          onClick={onBack}
          variant="ghost"
        >
          Back to my complaints
        </Button>
        <EmptyState
          description="This complaint is unavailable or you do not have permission to view it."
          title="Complaint not found"
        />
      </div>
    )
  }

  return (
    <ComplaintDetailContent
      detail={current.detail}
      onBack={onBack}
      onGiveFeedback={onGiveFeedback}
    />
  )
}

function ComplaintDetailContent({
  detail,
  onBack,
  onGiveFeedback,
}: {
  detail: ComplaintDetail
  onBack: () => void
  onGiveFeedback: () => void
}) {
  const { complaint } = detail
  return (
    <div className="grid gap-5">
      <Button
        className="w-fit"
        leadingIcon={<ArrowLeft aria-hidden="true" size={15} />}
        onClick={onBack}
        variant="ghost"
      >
        Back to my complaints
      </Button>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-neon text-xs font-semibold tracking-wide">
              {complaint.complaint_number}
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              {complaint.title}
            </h2>
            <p className="text-muted mt-2 text-xs">
              Complaint reference: <span className="font-mono">{complaint.id}</span>
            </p>
          </div>
          <StatusBadge tone={getComplaintStatusTone(complaint.status)}>
            {formatComplaintStatus(complaint.status)}
          </StatusBadge>
        </div>
        <div className="border-line mt-5 grid gap-3 border-t pt-5 text-sm sm:grid-cols-3">
          <DetailFact label="Category" value={detail.categoryName} />
          <DetailFact
            label="Ward"
            value={`${detail.wardNumber ? `${detail.wardNumber} · ` : ''}${detail.wardName}`}
          />
          <DetailFact
            label="Submitted"
            value={formatDashboardDate(complaint.created_at)}
          />
          <DetailFact label="Priority" value={complaint.priority} />
          <DetailFact label="Location" value={complaint.address ?? 'Not provided'} />
          {complaint.latitude !== null && complaint.longitude !== null && (
            <DetailFact
              label="Coordinates"
              value={`${complaint.latitude.toFixed(5)}, ${complaint.longitude.toFixed(5)}`}
            />
          )}
        </div>
      </Card>

      {complaint.latitude !== null && complaint.longitude !== null && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Complaint location
          </h3>
          <div className="mt-4">
            <ComplaintLocationMap
              points={[
                {
                  id: complaint.id,
                  latitude: complaint.latitude,
                  longitude: complaint.longitude,
                  title: complaint.complaint_number,
                  description: complaint.address ?? undefined,
                  status: complaint.status,
                  tone: 'citizen',
                },
              ]}
            />
          </div>
        </Card>
      )}

      <Card>
        <h3 className="font-display text-lg font-semibold text-white">
          Report description
        </h3>
        <p className="text-mist mt-3 text-sm leading-7 whitespace-pre-wrap">
          {complaint.description}
        </p>
        {complaint.rejection_reason && (
          <div className="border-danger/20 bg-danger/[0.05] mt-5 rounded-xl border p-4">
            <p className="text-danger text-xs font-semibold uppercase">
              Administrator update
            </p>
            <p className="text-mist mt-2 text-sm leading-6">
              {complaint.rejection_reason}
            </p>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-white">Photographs</h3>
            <p className="text-muted mt-1 text-xs">
              Evidence attached to this complaint.
            </p>
          </div>
          <span className="text-muted text-xs">{detail.images.length} files</span>
        </div>
        {detail.evidenceWarnings > 0 && (
          <p className="text-warning mt-4 text-xs" role="status">
            {detail.evidenceWarnings} evidence file(s) could not be opened. Refresh to try
            again.
          </p>
        )}
        {detail.images.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              description="No complaint photographs were attached."
              title="No photographs"
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {detail.images.map((image, index) =>
              image.url ? (
                <a
                  className="border-line bg-abyss block overflow-hidden rounded-xl border"
                  href={image.url}
                  key={image.id}
                  rel="noreferrer"
                  target="_blank"
                >
                  <img
                    alt={`Evidence ${index + 1} for complaint ${complaint.complaint_number}`}
                    className="h-52 w-full object-cover"
                    loading="lazy"
                    src={image.url}
                  />
                  <span className="text-muted block px-3 py-2 text-xs">
                    Added {formatDashboardDate(image.created_at)}
                  </span>
                </a>
              ) : (
                <div
                  className="border-line bg-abyss text-muted flex min-h-40 flex-col items-center justify-center gap-2 rounded-xl border text-xs"
                  key={image.id}
                >
                  <ImageOff aria-hidden="true" size={20} />
                  Evidence unavailable
                </div>
              ),
            )}
          </div>
        )}
      </Card>

      <Card>
        <h3 className="font-display text-lg font-semibold text-white">Status timeline</h3>
        {detail.timeline.length === 0 ? (
          <p className="text-muted mt-4 text-sm">No status updates are available yet.</p>
        ) : (
          <ol className="mt-5 grid gap-0">
            {detail.timeline.map((event, index) => (
              <li className="relative flex gap-4 pb-6 last:pb-0" key={event.id}>
                {index < detail.timeline.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="bg-line-bright absolute top-7 left-[0.7rem] h-full w-px"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={`relative z-10 mt-1 size-6 shrink-0 rounded-full border ${
                    event.new_status === 'resolved'
                      ? 'border-neon/40 bg-neon/15'
                      : 'border-line-bright bg-panel-raised'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <StatusBadge tone={getComplaintStatusTone(event.new_status)}>
                      {formatComplaintStatus(event.new_status)}
                    </StatusBadge>
                    <time className="text-muted text-xs" dateTime={event.changed_at}>
                      {format(new Date(event.changed_at), 'MMM d, yyyy · h:mm a')}
                    </time>
                  </div>
                  {event.change_reason && (
                    <p className="text-mist mt-2 text-sm leading-6">
                      {event.change_reason}
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <h3 className="font-display text-lg font-semibold text-white">
          Collection & resolution
        </h3>
        {detail.collectionRecords.length === 0 ? (
          <p className="text-mist mt-3 text-sm leading-6">
            Collection notes and evidence will appear here when the complaint is resolved.
          </p>
        ) : (
          <div className="mt-4 grid gap-4">
            {detail.collectionRecords.map((record) => (
              <div className="border-line bg-abyss rounded-xl border p-4" key={record.id}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-white">
                    {record.waste_quantity.toLocaleString()} {record.quantity_unit}{' '}
                    collected
                  </p>
                  {record.completed_at && (
                    <time className="text-muted text-xs" dateTime={record.completed_at}>
                      Completed {formatDashboardDate(record.completed_at)}
                    </time>
                  )}
                </div>
                {record.collection_remarks && (
                  <p className="text-mist mt-3 text-sm leading-6">
                    {record.collection_remarks}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-3">
                  {record.beforeUrl && (
                    <a
                      className="text-neon text-xs underline hover:text-white"
                      href={record.beforeUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      View before photo
                    </a>
                  )}
                  {record.afterUrl && (
                    <a
                      className="text-neon text-xs underline hover:text-white"
                      href={record.afterUrl}
                      rel="noreferrer"
                      target="_blank"
                    >
                      View after photo
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-muted mt-4 flex items-start gap-2 text-xs leading-5">
          <MapPin aria-hidden="true" className="mt-0.5 shrink-0" size={14} />
          Worker identity and private assignment details are available only to authorized
          operations staff.
        </p>
      </Card>

      {complaint.status === 'resolved' && (
        <Card className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-white">
              How did we do?
            </h3>
            {detail.feedback ? (
              <p className="text-mist mt-1 text-sm">
                You rated this resolution {detail.feedback.rating} out of 5.
              </p>
            ) : (
              <p className="text-mist mt-1 text-sm">
                Your feedback helps improve collection service.
              </p>
            )}
          </div>
          {!detail.feedback && (
            <Button onClick={onGiveFeedback} size="sm">
              Rate this resolution
            </Button>
          )}
        </Card>
      )}
    </div>
  )
}

function DetailFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="text-muted text-xs">{label}</p>
      <p className="text-mist mt-1 text-sm break-words capitalize">{value}</p>
    </div>
  )
}
