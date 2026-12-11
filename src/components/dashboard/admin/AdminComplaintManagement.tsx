import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import {
  assignAdminComplaint,
  cancelAdminAssignment,
  getAdminComplaintCounts,
  getAdminComplaintDetail,
  getAdminLookups,
  listAdminComplaints,
  provisionAdminWorker,
  resolveAdminComplaint,
  reviewAdminComplaint,
  searchAdminWorkerCandidates,
  setAdminComplaintPriority,
  workflowStatuses,
  type AdminComplaintDetail,
  type AdminComplaintFilters,
  type AdminComplaintRow,
  type AdminLookups,
  type ComplaintPriority,
  type WorkflowStatus,
} from '../../../services/complaintWorkflowService.ts'
import {
  getFriendlyAuthError,
  getFriendlyWorkflowError,
} from '../../../services/authErrors.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { DataTable, type DataTableColumn } from '../../ui/DataTable.tsx'
import { EmptyState } from '../../ui/EmptyState.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { Notification } from '../../ui/Notification.tsx'
import { PageHeader } from '../../ui/PageHeader.tsx'
import { SelectField } from '../../ui/SelectField.tsx'
import { StatusBadge } from '../../ui/StatusBadge.tsx'
import { TextField } from '../../ui/TextField.tsx'
import { LoadingState } from '../../ui/Spinner.tsx'
import { AssignmentHistory, StatusHistory } from '../workflow/WorkflowHistory.tsx'
import { ComplaintLocationMap } from '../../maps/LocationMaps.tsx'
import { subscribeToAuthorizedTable } from '../../../services/citizenService.ts'
import {
  formatComplaintStatus,
  formatDashboardDate,
  getComplaintStatusTone,
} from '../citizen/citizenUi.ts'

const pageSize = 20
const statusFilterSchema = z.enum(['all', ...workflowStatuses])
const priorityFilterSchema = z.enum(['all', 'low', 'normal', 'high', 'urgent'])
const complaintPrioritySchema = z.enum(['low', 'normal', 'high', 'urgent'])

interface ListState {
  key: string
  complaints: AdminComplaintRow[]
  total: number
  error: string | null
}

interface DetailState {
  key: string
  detail: AdminComplaintDetail | null
  error: string | null
}

interface WorkerCandidatesState {
  key: string
  candidates: Array<{ id: string; full_name: string; email: string }>
  error: string | null
}

function WorkerProvisioningPanel({ onProvisioned }: { onProvisioned: () => void }) {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [candidateId, setCandidateId] = useState('')
  const [employeeNumber, setEmployeeNumber] = useState('')
  const [revision, setRevision] = useState(0)
  const [candidatesState, setCandidatesState] = useState<WorkerCandidatesState | null>(
    null,
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const queryKey = JSON.stringify([debouncedSearch, revision])
  useEffect(() => {
    let active = true
    if (debouncedSearch.trim().length < 2) {
      void Promise.resolve().then(() => {
        if (active) setCandidatesState({ key: queryKey, candidates: [], error: null })
      })
      return () => {
        active = false
      }
    }

    void searchAdminWorkerCandidates(debouncedSearch)
      .then((candidates) => {
        if (active) setCandidatesState({ key: queryKey, candidates, error: null })
      })
      .catch((candidateError: unknown) => {
        if (active) {
          setCandidatesState({
            key: queryKey,
            candidates: [],
            error: getFriendlyWorkflowError(candidateError),
          })
        }
      })
    return () => {
      active = false
    }
  }, [debouncedSearch, queryKey, revision])

  const searchSettled = search.trim() === debouncedSearch.trim()
  const candidates =
    searchSettled && candidatesState?.key === queryKey ? candidatesState.candidates : []
  const candidateError =
    searchSettled && candidatesState?.key === queryKey ? candidatesState.error : null
  const searching =
    search.trim().length >= 2 && (!searchSettled || candidatesState?.key !== queryKey)

  const provision = async () => {
    setBusy(true)
    setError(null)
    try {
      await provisionAdminWorker(candidateId, employeeNumber)
      setCandidateId('')
      setEmployeeNumber('')
      setSearch('')
      setDebouncedSearch('')
      setRevision((value) => value + 1)
      onProvisioned()
    } catch (provisionError) {
      setError(getFriendlyWorkflowError(provisionError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card>
      <div>
        <h2 className="font-display text-lg font-semibold text-white">
          Provision a field worker
        </h2>
        <p className="text-muted mt-1 text-sm leading-6">
          Search active accounts without a worker record. Provisioning authorizes the
          worker role and creates the employee record in one database transaction.
        </p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <TextField
          autoComplete="off"
          label="Find an account"
          onChange={(event) => {
            setSearch(event.currentTarget.value)
            setCandidateId('')
          }}
          placeholder="Search name or email"
          value={search}
        />
        <SelectField
          label="Account"
          onChange={(event) => setCandidateId(event.currentTarget.value)}
          options={[
            { label: 'Choose an account', value: '' },
            ...candidates.map((candidate) => ({
              label: `${candidate.full_name} · ${candidate.email}`,
              value: candidate.id,
            })),
          ]}
          value={candidateId}
        />
        <TextField
          autoComplete="off"
          label="Employee number"
          maxLength={64}
          onChange={(event) => setEmployeeNumber(event.currentTarget.value)}
          placeholder="e.g. W-104"
          value={employeeNumber}
        />
      </div>
      {candidateError && (
        <p className="text-danger mt-3 text-sm" role="alert">
          {candidateError}
        </p>
      )}
      {searching && (
        <p className="text-muted mt-3 text-sm" role="status">
          Searching active accounts…
        </p>
      )}
      {!candidateError &&
        searchSettled &&
        debouncedSearch.trim().length >= 2 &&
        candidatesState?.key === queryKey &&
        candidates.length === 0 && (
          <p className="text-muted mt-3 text-sm" role="status">
            No active unprovisioned account matched that search.
          </p>
        )}
      {error && (
        <p className="text-danger mt-3 text-sm" role="alert">
          {error}
        </p>
      )}
      <Button
        className="mt-4"
        disabled={!candidateId || !employeeNumber.trim()}
        loading={busy}
        onClick={() => void provision()}
      >
        Authorize and provision worker
      </Button>
    </Card>
  )
}

function AdminComplaintDetailPanel({
  detail,
  lookups,
  onChanged,
}: {
  detail: AdminComplaintDetail
  lookups: AdminLookups
  onChanged: () => void
}) {
  const [reviewReason, setReviewReason] = useState('')
  const [assignmentReason, setAssignmentReason] = useState('')
  const [cancellationReason, setCancellationReason] = useState('')
  const [resolutionReason, setResolutionReason] = useState('')
  const [workerId, setWorkerId] = useState('')
  const [priority, setPriority] = useState<ComplaintPriority>(detail.complaint.priority)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { complaint } = detail

  const latestAssignmentEvent = detail.assignmentHistory.at(-1)
  const activeAssignment =
    latestAssignmentEvent?.action === 'assigned' ||
    latestAssignmentEvent?.action === 'started'
      ? latestAssignmentEvent
      : null
  const availableWorkers = lookups.workers.filter(
    (worker) => worker.availability_status === 'available',
  )

  const runAction = useCallback(
    async (action: () => Promise<void>, successMessage: string) => {
      setBusy(true)
      setError(null)
      setMessage(null)
      try {
        await action()
        setMessage(successMessage)
        onChanged()
      } catch (actionError) {
        setError(getFriendlyWorkflowError(actionError))
      } finally {
        setBusy(false)
      }
    },
    [onChanged],
  )

  return (
    <div className="grid gap-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-neon text-xs font-semibold tracking-wide">
              {complaint.complaint_number}
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white">
              {complaint.title}
            </h2>
            <p className="text-muted mt-2 text-xs">
              Reference: <span className="font-mono">{complaint.id}</span>
            </p>
          </div>
          <StatusBadge tone={getComplaintStatusTone(complaint.status)}>
            {formatComplaintStatus(complaint.status)}
          </StatusBadge>
        </div>
        <div className="border-line mt-5 grid gap-3 border-t pt-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <DetailFact label="Citizen" value={complaint.citizen_name} />
          <DetailFact label="Email" value={complaint.citizen_email} />
          <DetailFact label="Phone" value={detail.citizenPhone ?? 'Not provided'} />
          <DetailFact label="Category" value={complaint.category_name} />
          <DetailFact
            label="Ward"
            value={`${complaint.ward_number} · ${complaint.ward_name}`}
          />
          <DetailFact
            label="Submitted"
            value={formatDashboardDate(complaint.created_at)}
          />
          <DetailFact label="Location" value={complaint.address ?? 'Not provided'} />
          <DetailFact label="Priority" value={complaint.priority} />
          {complaint.latitude !== null && complaint.longitude !== null && (
            <DetailFact
              label="Coordinates"
              value={`${complaint.latitude.toFixed(5)}, ${complaint.longitude.toFixed(5)}`}
            />
          )}
        </div>
      </Card>

      <Card>
        <h3 className="font-display text-lg font-semibold text-white">Report details</h3>
        <p className="text-mist mt-3 text-sm leading-7 whitespace-pre-wrap">
          {complaint.description}
        </p>
        {complaint.rejection_reason && (
          <div className="border-danger/20 bg-danger/[0.05] mt-4 rounded-xl border p-4">
            <p className="text-danger text-xs font-semibold uppercase">
              Rejection reason
            </p>
            <p className="text-mist mt-2 text-sm leading-6">
              {complaint.rejection_reason}
            </p>
          </div>
        )}
      </Card>

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-white">
              Priority management
            </h3>
            <p className="text-muted mt-1 text-xs">
              Priority changes are recorded in the administrator activity log.
            </p>
          </div>
          <StatusBadge
            tone={
              complaint.priority === 'urgent' || complaint.priority === 'high'
                ? 'danger'
                : complaint.priority === 'low'
                  ? 'neutral'
                  : 'warning'
            }
          >
            {complaint.priority}
          </StatusBadge>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <SelectField
            label="Set priority"
            onChange={(event) =>
              setPriority(complaintPrioritySchema.parse(event.currentTarget.value))
            }
            options={['low', 'normal', 'high', 'urgent'].map((value) => ({
              label: value,
              value,
            }))}
            value={priority}
          />
          <Button
            disabled={priority === complaint.priority}
            loading={busy}
            onClick={() =>
              void runAction(
                () => setAdminComplaintPriority(complaint.id, priority),
                'Complaint priority updated.',
              )
            }
            variant="secondary"
          >
            Save priority
          </Button>
        </div>
      </Card>

      {(complaint.status === 'submitted' || complaint.status === 'verified') && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            {complaint.status === 'submitted'
              ? 'Review complaint'
              : 'Assign collection worker'}
          </h3>
          {complaint.status === 'submitted' ? (
            <div className="mt-4 grid gap-4">
              <label className="grid gap-2">
                <span className="text-mist text-sm font-medium">
                  Review note or rejection reason
                </span>
                <textarea
                  className="bg-abyss border-line focus:border-neon/60 min-h-24 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                  maxLength={1000}
                  onChange={(event) => setReviewReason(event.currentTarget.value)}
                  placeholder="A reason is required when rejecting."
                  value={reviewReason}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <Button
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        reviewAdminComplaint({
                          complaintId: complaint.id,
                          approve: true,
                          reason: reviewReason,
                        }),
                      'Complaint verified and submitted to the assignment queue.',
                    )
                  }
                >
                  Verify complaint
                </Button>
                <Button
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        reviewAdminComplaint({
                          complaintId: complaint.id,
                          approve: false,
                          reason: reviewReason,
                        }),
                      'Complaint rejected and the citizen has been notified.',
                    )
                  }
                  variant="danger"
                >
                  Reject complaint
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid gap-4">
              {availableWorkers.length ? (
                <SelectField
                  label="Available worker"
                  onChange={(event) => setWorkerId(event.currentTarget.value)}
                  options={[
                    { label: 'Choose a worker', value: '' },
                    ...availableWorkers.map((worker) => ({
                      label: `${worker.employee_number} · ${worker.full_name}`,
                      value: worker.id,
                    })),
                  ]}
                  value={workerId}
                />
              ) : (
                <p className="text-warning text-sm">
                  No active available workers can be assigned at this time.
                </p>
              )}
              <label className="grid gap-2">
                <span className="text-mist text-sm font-medium">Assignment note</span>
                <textarea
                  className="bg-abyss border-line focus:border-neon/60 min-h-20 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                  maxLength={1000}
                  onChange={(event) => setAssignmentReason(event.currentTarget.value)}
                  placeholder="Optional instructions for the assigned worker."
                  value={assignmentReason}
                />
              </label>
              <Button
                disabled={!workerId}
                loading={busy}
                onClick={() =>
                  void runAction(async () => {
                    await assignAdminComplaint({
                      complaintId: complaint.id,
                      workerId,
                      reason: assignmentReason,
                    })
                    setWorkerId('')
                  }, 'Worker assigned. The citizen and worker have been notified.')
                }
              >
                Assign worker
              </Button>
              <div className="border-line mt-2 border-t pt-4">
                <label className="grid gap-2">
                  <span className="text-mist text-sm font-medium">
                    Reject verified complaint
                  </span>
                  <textarea
                    className="bg-abyss border-line focus:border-neon/60 min-h-20 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                    maxLength={1000}
                    onChange={(event) => setReviewReason(event.currentTarget.value)}
                    placeholder="Explain why this verified complaint should be rejected."
                    value={reviewReason}
                  />
                </label>
                <Button
                  className="mt-3"
                  disabled={!reviewReason.trim()}
                  loading={busy}
                  onClick={() =>
                    void runAction(
                      () =>
                        reviewAdminComplaint({
                          complaintId: complaint.id,
                          approve: false,
                          reason: reviewReason,
                        }),
                      'Complaint rejected and the citizen has been notified.',
                    )
                  }
                  variant="danger"
                >
                  Reject complaint
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {(complaint.status === 'assigned' || complaint.status === 'in_progress') && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Active assignment
          </h3>
          {latestAssignmentEvent ? (
            <p className="text-mist mt-2 text-sm">
              {latestAssignmentEvent.worker_name} ·{' '}
              {latestAssignmentEvent.employee_number} · {latestAssignmentEvent.action}
            </p>
          ) : (
            <p className="text-muted mt-2 text-sm">
              Assignment details are not available.
            </p>
          )}
          {activeAssignment && (
            <label className="mt-4 grid gap-2">
              <span className="text-mist text-sm font-medium">
                Reason for reassigning this task
              </span>
              <textarea
                className="bg-abyss border-line focus:border-neon/60 min-h-20 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                maxLength={1000}
                onChange={(event) => setCancellationReason(event.currentTarget.value)}
                value={cancellationReason}
              />
              <span className="text-muted text-xs">
                Cancelling returns the complaint to verified so it can be reassigned.
              </span>
            </label>
          )}
          {activeAssignment && (
            <Button
              className="mt-4"
              loading={busy}
              onClick={() =>
                void runAction(
                  () =>
                    cancelAdminAssignment(activeAssignment.task_id, cancellationReason),
                  'Assignment cancelled. The complaint is ready for reassignment.',
                )
              }
              variant="danger"
            >
              Cancel assignment
            </Button>
          )}
        </Card>
      )}

      {complaint.status === 'in_progress' &&
        latestAssignmentEvent?.action === 'completed' &&
        detail.collectionEvidence.some(
          (record) => record.after_image_path && record.after_url,
        ) && (
          <Card>
            <h3 className="font-display text-lg font-semibold text-white">
              Verify collection completion
            </h3>
            <p className="text-muted mt-1 text-sm">
              Resolve only after reviewing the worker’s submitted evidence.
            </p>
            <label className="mt-4 grid gap-2">
              <span className="text-mist text-sm font-medium">Resolution note</span>
              <textarea
                className="bg-abyss border-line focus:border-neon/60 min-h-20 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                maxLength={1000}
                onChange={(event) => setResolutionReason(event.currentTarget.value)}
                placeholder="Record what was verified."
                value={resolutionReason}
              />
            </label>
            <Button
              className="mt-4"
              disabled={!resolutionReason.trim()}
              loading={busy}
              onClick={() =>
                void runAction(
                  () => resolveAdminComplaint(complaint.id, resolutionReason),
                  'Completion verified. The citizen has been notified.',
                )
              }
            >
              Verify evidence and resolve
            </Button>
          </Card>
        )}

      <Card>
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-white">
              Citizen evidence
            </h3>
            <p className="text-muted mt-1 text-xs">
              Private evidence links expire after ten minutes.
            </p>
          </div>
          <span className="text-muted text-xs">{detail.images.length} files</span>
        </div>
        <EvidenceGallery images={detail.images} />
      </Card>

      {detail.collectionEvidence.length > 0 && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Collection and resolution evidence
          </h3>
          <div className="mt-4 grid gap-4">
            {detail.collectionEvidence.map((record) => (
              <div className="border-line bg-abyss rounded-xl border p-4" key={record.id}>
                <p className="text-sm font-semibold text-white">
                  {record.waste_quantity} {record.quantity_unit}
                </p>
                {record.collection_remarks && (
                  <p className="text-mist mt-2 text-sm leading-6">
                    {record.collection_remarks}
                  </p>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <EvidenceLink label="Before collection" url={record.before_url} />
                  <EvidenceLink label="After collection" url={record.after_url} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {detail.evidenceWarnings > 0 && (
        <p className="text-warning text-sm" role="status">
          {detail.evidenceWarnings} private evidence file(s) could not be opened.
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <StatusHistory events={detail.statusHistory} />
        <AssignmentHistory events={detail.assignmentHistory} />
      </div>

      {error && <ErrorState description={error} />}
      {message && (
        <p className="text-neon text-sm" role="status">
          {message}
        </p>
      )}
    </div>
  )
}

function DetailFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted text-[0.65rem] font-semibold tracking-wide uppercase">
        {label}
      </p>
      <p className="text-mist mt-1 text-sm break-words">{value}</p>
    </div>
  )
}

function EvidenceGallery({ images }: { images: AdminComplaintDetail['images'] }) {
  if (!images.length) {
    return (
      <p className="text-muted mt-4 text-sm">No citizen photographs were attached.</p>
    )
  }
  return (
    <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {images.map((image, index) =>
        image.url ? (
          <a
            className="border-line bg-abyss block overflow-hidden rounded-xl border"
            href={image.url}
            key={image.id}
            rel="noreferrer"
            target="_blank"
          >
            <img
              alt={`Citizen evidence ${index + 1}`}
              className="h-48 w-full object-cover"
              loading="lazy"
              src={image.url}
            />
          </a>
        ) : (
          <div
            className="border-line text-muted flex min-h-32 items-center justify-center rounded-xl border text-xs"
            key={image.id}
          >
            Evidence unavailable
          </div>
        ),
      )}
    </div>
  )
}

function EvidenceLink({ label, url }: { label: string; url: string | null }) {
  return url ? (
    <a
      className="border-line text-neon hover:border-neon/40 flex min-h-28 items-center justify-center overflow-hidden rounded-xl border text-sm"
      href={url}
      rel="noreferrer"
      target="_blank"
    >
      <img alt={label} className="h-36 w-full object-cover" loading="lazy" src={url} />
    </a>
  ) : (
    <div className="border-line text-muted flex min-h-28 items-center justify-center rounded-xl border text-xs">
      {label} unavailable
    </div>
  )
}

export function AdminComplaintManagement() {
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [status, setStatus] = useState<WorkflowStatus | 'all'>('all')
  const [categoryId, setCategoryId] = useState('')
  const [wardId, setWardId] = useState('')
  const [priority, setPriority] = useState<ComplaintPriority | 'all'>('all')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [lookupRevision, setLookupRevision] = useState(0)
  const [lookupsState, setLookupsState] = useState<{
    data: AdminLookups | null
    error: string | null
  }>({ data: null, error: null })
  const [countsState, setCountsState] = useState<{
    counts: Record<WorkflowStatus, number> | null
    error: string | null
  }>({ counts: null, error: null })
  const [listState, setListState] = useState<ListState | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailRevision, setDetailRevision] = useState(0)
  const [detailState, setDetailState] = useState<DetailState | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  useEffect(() => {
    let active = true
    void getAdminLookups()
      .then((data) => {
        if (active) setLookupsState({ data, error: null })
      })
      .catch((error: unknown) => {
        if (active) setLookupsState({ data: null, error: getFriendlyAuthError(error) })
      })
    return () => {
      active = false
    }
  }, [lookupRevision])

  useEffect(() => {
    let active = true
    void getAdminComplaintCounts()
      .then((counts) => {
        if (active) setCountsState({ counts, error: null })
      })
      .catch((error: unknown) => {
        if (active) setCountsState({ counts: null, error: getFriendlyAuthError(error) })
      })
    return () => {
      active = false
    }
  }, [revision])

  const queryKey = JSON.stringify([
    {
      search: debouncedSearch,
      status,
      categoryId,
      wardId,
      priority,
      dateFrom,
      dateTo,
      offset: page * pageSize,
      limit: pageSize,
    },
    revision,
  ])

  useEffect(
    () =>
      subscribeToAuthorizedTable('admin-complaints', 'complaints', () =>
        setRevision((value) => value + 1),
      ),
    [],
  )

  useEffect(() => {
    let active = true
    const filters: AdminComplaintFilters = {
      search: debouncedSearch,
      status,
      categoryId,
      wardId,
      priority,
      dateFrom,
      dateTo,
      offset: page * pageSize,
      limit: pageSize,
    }
    void listAdminComplaints(filters)
      .then((result) => {
        if (active) {
          setListState({
            key: queryKey,
            complaints: result.complaints,
            total: result.total,
            error: null,
          })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setListState({
            key: queryKey,
            complaints: [],
            total: 0,
            error: getFriendlyWorkflowError(error),
          })
        }
      })
    return () => {
      active = false
    }
  }, [
    categoryId,
    dateFrom,
    dateTo,
    debouncedSearch,
    page,
    priority,
    queryKey,
    revision,
    status,
    wardId,
  ])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    const key = `${selectedId}:${detailRevision}`
    void getAdminComplaintDetail(selectedId)
      .then((detail) => {
        if (active) setDetailState({ key, detail, error: null })
      })
      .catch((error: unknown) => {
        if (active)
          setDetailState({ key, detail: null, error: getFriendlyAuthError(error) })
      })
    return () => {
      active = false
    }
  }, [detailRevision, selectedId])

  const currentList = listState?.key === queryKey ? listState : null
  const detailKey = selectedId ? `${selectedId}:${detailRevision}` : null
  const currentDetail = detailState?.key === detailKey ? detailState : null
  const lookups = lookupsState.data

  const refreshAfterAction = useCallback(() => {
    setRevision((value) => value + 1)
    setDetailRevision((value) => value + 1)
    setLookupRevision((value) => value + 1)
    setToastMessage('The workflow update was saved.')
  }, [])

  const columns = useMemo<DataTableColumn<AdminComplaintRow>[]>(
    () => [
      {
        key: 'number',
        header: 'Complaint ID',
        cell: (complaint) => (
          <button
            className="text-neon text-left text-xs font-semibold hover:text-white"
            onClick={() => setSelectedId(complaint.id)}
            type="button"
          >
            {complaint.complaint_number}
          </button>
        ),
      },
      {
        key: 'title',
        header: 'Complaint',
        cell: (complaint) => (
          <button
            className="hover:text-neon text-left font-medium text-white"
            onClick={() => setSelectedId(complaint.id)}
            type="button"
          >
            <span className="block max-w-56 truncate">{complaint.title}</span>
            <span className="text-muted mt-1 block text-xs">
              {complaint.citizen_name}
            </span>
          </button>
        ),
      },
      { key: 'category', header: 'Category', cell: (row) => row.category_name },
      {
        key: 'ward',
        header: 'Ward',
        cell: (row) => `${row.ward_number} · ${row.ward_name}`,
      },
      {
        key: 'date',
        header: 'Date',
        cell: (row) => formatDashboardDate(row.created_at),
      },
      {
        key: 'priority',
        header: 'Priority',
        cell: (row) => row.priority,
      },
      {
        key: 'status',
        header: 'Status',
        cell: (row) => (
          <StatusBadge tone={getComplaintStatusTone(row.status)}>
            {formatComplaintStatus(row.status)}
          </StatusBadge>
        ),
      },
    ],
    [],
  )

  const updateFilter = (update: () => void) => {
    update()
    setPage(0)
  }

  return (
    <div className="grid gap-7">
      <PageHeader
        description="Review reports, manage priority and assignments, verify collection evidence, and keep citizens updated."
        eyebrow="City operations"
        title="Complaint management"
      />

      {countsState.error ? (
        <ErrorState
          description={countsState.error}
          onRetry={() => setRevision((value) => value + 1)}
        />
      ) : countsState.counts ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {(
            [
              ['Submitted', countsState.counts.submitted],
              ['Verified', countsState.counts.verified],
              ['Assigned', countsState.counts.assigned],
              ['In progress', countsState.counts.in_progress],
              ['Resolved', countsState.counts.resolved],
            ] as const
          ).map(([label, count]) => (
            <Card className="p-4" key={label}>
              <p className="text-muted text-xs">{label}</p>
              <p className="font-display mt-2 text-2xl font-semibold text-white">
                {count}
              </p>
            </Card>
          ))}
        </div>
      ) : (
        <Card aria-busy="true">
          <p className="text-muted text-sm" role="status">
            Loading complaint totals…
          </p>
        </Card>
      )}

      {lookupsState.error && (
        <ErrorState
          description={lookupsState.error}
          onRetry={() => setLookupRevision((value) => value + 1)}
        />
      )}
      <WorkerProvisioningPanel
        onProvisioned={() => {
          setLookupRevision((value) => value + 1)
          setToastMessage('Worker account authorized and provisioned.')
        }}
      />

      <Card>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <TextField
            autoComplete="off"
            label="Search"
            onChange={(event) => updateFilter(() => setSearch(event.currentTarget.value))}
            placeholder="Complaint number, title, or location"
            type="search"
            value={search}
          />
          <SelectField
            label="Status"
            onChange={(event) =>
              updateFilter(() =>
                setStatus(statusFilterSchema.parse(event.currentTarget.value)),
              )
            }
            options={[
              { label: 'All statuses', value: 'all' },
              ...workflowStatuses.map((value) => ({
                label: formatComplaintStatus(value),
                value,
              })),
            ]}
            value={status}
          />
          <SelectField
            label="Category"
            onChange={(event) =>
              updateFilter(() => setCategoryId(event.currentTarget.value))
            }
            options={[
              { label: 'All categories', value: '' },
              ...(lookups?.categories ?? []).map((category) => ({
                label: category.name,
                value: category.id,
              })),
            ]}
            value={categoryId}
          />
          <SelectField
            label="Ward"
            onChange={(event) => updateFilter(() => setWardId(event.currentTarget.value))}
            options={[
              { label: 'All wards', value: '' },
              ...(lookups?.wards ?? []).map((ward) => ({
                label: `${ward.ward_number} · ${ward.ward_name}`,
                value: ward.id,
              })),
            ]}
            value={wardId}
          />
          <SelectField
            label="Priority"
            onChange={(event) =>
              updateFilter(() =>
                setPriority(priorityFilterSchema.parse(event.currentTarget.value)),
              )
            }
            options={[
              { label: 'All priorities', value: 'all' },
              ...(['low', 'normal', 'high', 'urgent'] as const).map((value) => ({
                label: value,
                value,
              })),
            ]}
            value={priority}
          />
          <TextField
            label="From date"
            onChange={(event) =>
              updateFilter(() => setDateFrom(event.currentTarget.value))
            }
            type="date"
            value={dateFrom}
          />
          <TextField
            label="To date"
            onChange={(event) => updateFilter(() => setDateTo(event.currentTarget.value))}
            type="date"
            value={dateTo}
          />
          <div className="flex items-end">
            <Button
              className="w-full"
              onClick={() => {
                setSearch('')
                setDebouncedSearch('')
                setStatus('all')
                setCategoryId('')
                setWardId('')
                setPriority('all')
                setDateFrom('')
                setDateTo('')
                setPage(0)
              }}
              variant="secondary"
            >
              Clear filters
            </Button>
          </div>
        </div>
      </Card>

      {!currentList ? (
        <Card aria-busy="true">
          <p className="text-mist py-10 text-center text-sm" role="status">
            Loading complaints…
          </p>
        </Card>
      ) : currentList.error ? (
        <ErrorState
          description={currentList.error}
          onRetry={() => setRevision((value) => value + 1)}
        />
      ) : currentList.complaints.length ? (
        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <p className="text-mist text-sm">
              Showing {currentList.complaints.length} of {currentList.total} complaints
            </p>
            <div className="flex gap-2">
              <Button
                disabled={page === 0}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
                size="sm"
                variant="secondary"
              >
                Previous
              </Button>
              <Button
                disabled={(page + 1) * pageSize >= currentList.total}
                onClick={() => setPage((value) => value + 1)}
                size="sm"
                variant="secondary"
              >
                Next
              </Button>
            </div>
          </div>
          <DataTable
            caption="All waste complaints"
            columns={columns}
            getRowKey={(complaint) => complaint.id}
            rows={currentList.complaints}
          />
        </Card>
      ) : (
        <EmptyState
          description="Adjust the search text or filters to find another complaint."
          title="No complaints match these filters"
        />
      )}

      {currentList &&
        currentList.complaints.some(
          (complaint) => complaint.latitude !== null && complaint.longitude !== null,
        ) && (
          <Card>
            <h2 className="font-display text-lg font-semibold text-white">
              Authorized complaint map
            </h2>
            <p className="text-muted mt-1 text-sm">
              Showing coordinates returned by the current administrator filters.
            </p>
            <div className="mt-4">
              <ComplaintLocationMap
                points={currentList.complaints.flatMap((complaint) =>
                  complaint.latitude !== null && complaint.longitude !== null
                    ? [
                        {
                          id: complaint.id,
                          latitude: complaint.latitude,
                          longitude: complaint.longitude,
                          title: complaint.complaint_number,
                          description: complaint.address ?? undefined,
                          status: complaint.status,
                          tone: 'admin' as const,
                        },
                      ]
                    : [],
                )}
              />
            </div>
          </Card>
        )}

      {selectedId && (
        <section aria-label="Selected complaint" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-white">
              Selected complaint
            </h2>
            <Button onClick={() => setSelectedId(null)} variant="ghost">
              Close details
            </Button>
          </div>
          {!currentDetail ? (
            <Card aria-busy="true">
              <p className="text-muted text-sm" role="status">
                Loading complaint details…
              </p>
            </Card>
          ) : currentDetail.error ? (
            <ErrorState
              description={currentDetail.error}
              onRetry={() => setDetailRevision((value) => value + 1)}
            />
          ) : !currentDetail.detail ? (
            <EmptyState
              description="This complaint may have been removed or access has changed."
              title="Complaint unavailable"
            />
          ) : lookups ? (
            <AdminComplaintDetailPanel
              detail={currentDetail.detail}
              key={`${currentDetail.detail.complaint.id}:${detailRevision}`}
              lookups={lookups}
              onChanged={refreshAfterAction}
            />
          ) : (
            <LoadingState label="Loading management options" />
          )}
        </section>
      )}

      <Notification
        message={toastMessage ?? ''}
        onDismiss={() => setToastMessage(null)}
        open={toastMessage !== null}
        title="Workflow updated"
      />
    </div>
  )
}
