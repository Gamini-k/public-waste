import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import {
  getWorkerTaskDetail,
  listWorkerTasks,
  startWorkerTask,
  submitWorkerCompletion,
  type WorkerTaskDetail,
  type WorkerTaskRow,
} from '../../../services/complaintWorkflowService.ts'
import {
  getFriendlyAuthError,
  getFriendlyWorkflowError,
} from '../../../services/authErrors.ts'
import { subscribeToAuthorizedTable } from '../../../services/citizenService.ts'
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
import { ComplaintLocationMap } from '../../maps/LocationMaps.tsx'
import { LocalImagePreviews } from '../../common/LocalImagePreviews.tsx'
import { AssignmentHistory, StatusHistory } from '../workflow/WorkflowHistory.tsx'
import {
  formatComplaintStatus,
  formatDashboardDate,
  getComplaintStatusTone,
} from '../citizen/citizenUi.ts'

const pageSize = 20
const taskStatusSchema = z.enum([
  'all',
  'assigned',
  'in_progress',
  'completed',
  'cancelled',
])
const quantitySchema = z.coerce.number().positive().max(1_000_000_000)

function formatTaskStatus(status: WorkerTaskRow['task_status']): string {
  return status.replaceAll('_', ' ')
}

interface TaskListState {
  key: string
  tasks: WorkerTaskRow[]
  total: number
  error: string | null
}

interface TaskDetailState {
  key: string
  detail: WorkerTaskDetail | null
  error: string | null
}

type WorkerTaskStatus = 'assigned' | 'in_progress' | 'completed'
type WorkerOverview = Record<WorkerTaskStatus, number>

function EvidenceImages({
  images,
  title,
}: {
  images: WorkerTaskDetail['images']
  title: string
}) {
  return (
    <Card>
      <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
      {images.length ? (
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {images.map((image, index) =>
            image.url ? (
              <a
                className="border-line block overflow-hidden rounded-xl border"
                href={image.url}
                key={image.id}
                rel="noreferrer"
                target="_blank"
              >
                <img
                  alt={`${title} ${index + 1}`}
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
      ) : (
        <p className="text-muted mt-3 text-sm">No images are available.</p>
      )}
    </Card>
  )
}

function WorkerTaskDetailPanel({
  detail,
  userId,
  onChanged,
}: {
  detail: WorkerTaskDetail
  userId: string
  onChanged: () => void
}) {
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState<'kg' | 'tonne' | 'bag' | 'm3'>('kg')
  const [remarks, setRemarks] = useState('')
  const [beforeImage, setBeforeImage] = useState<File | null>(null)
  const [afterImage, setAfterImage] = useState<File | null>(null)
  const [fileInputRevision, setFileInputRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const { task } = detail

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

  const submitEvidence = () => {
    let parsedQuantity: number
    try {
      parsedQuantity = quantitySchema.parse(quantity)
      if (!afterImage) throw new Error('An after-collection photograph is required.')
    } catch (validationError) {
      setError(getFriendlyWorkflowError(validationError))
      return
    }

    void runAction(async () => {
      await submitWorkerCompletion(userId, {
        taskId: task.id,
        quantity: parsedQuantity,
        unit,
        remarks,
        beforeImage,
        afterImage,
      })
      setQuantity('')
      setRemarks('')
      setBeforeImage(null)
      setAfterImage(null)
      setFileInputRevision((value) => value + 1)
    }, 'Completion evidence submitted. The complaint is awaiting administrator verification.')
  }

  return (
    <div className="grid gap-5">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-neon text-xs font-semibold tracking-wide">
              {task.complaint_number}
            </p>
            <h2 className="font-display mt-2 text-2xl font-semibold tracking-tight text-white">
              {task.complaint_title}
            </h2>
            <p className="text-muted mt-2 text-xs">
              Task reference: <span className="font-mono">{task.id}</span>
            </p>
          </div>
          <StatusBadge tone={getComplaintStatusTone(task.complaint_status)}>
            {formatComplaintStatus(task.complaint_status)}
          </StatusBadge>
        </div>
        <div className="border-line mt-5 grid gap-3 border-t pt-5 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <TaskFact label="Task status" value={formatTaskStatus(task.task_status)} />
          <TaskFact label="Category" value={task.category_name} />
          <TaskFact label="Priority" value={task.priority} />
          <TaskFact label="Ward" value={`${task.ward_number} · ${task.ward_name}`} />
          <TaskFact label="Location" value={task.address ?? 'Not provided'} />
          <TaskFact label="Assigned" value={formatDashboardDate(task.assigned_at)} />
          {task.started_at && (
            <TaskFact label="Started" value={formatDashboardDate(task.started_at)} />
          )}
        </div>
      </Card>

      <Card>
        <h3 className="font-display text-lg font-semibold text-white">
          Collection location
        </h3>
        <p className="text-mist mt-3 text-sm leading-7 whitespace-pre-wrap">
          {detail.description}
        </p>
        {detail.latitude !== null && detail.longitude !== null && (
          <p className="text-muted mt-3 text-xs">
            Coordinates: {detail.latitude.toFixed(5)}, {detail.longitude.toFixed(5)}
          </p>
        )}
        {detail.latitude !== null && detail.longitude !== null && (
          <div className="mt-4">
            <ComplaintLocationMap
              points={[
                {
                  id: task.id,
                  latitude: detail.latitude,
                  longitude: detail.longitude,
                  title: task.complaint_number,
                  description: task.address ?? undefined,
                  status: task.task_status,
                  tone: 'worker',
                },
              ]}
            />
          </div>
        )}
      </Card>

      {task.task_status === 'assigned' && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Accept and start this task
          </h3>
          <p className="text-muted mt-2 text-sm leading-6">
            Starting records the task start time and updates the complaint status.
          </p>
          <Button
            className="mt-4"
            loading={busy}
            onClick={() =>
              void runAction(
                () => startWorkerTask(task.id),
                'Task started. The citizen has been notified.',
              )
            }
          >
            Start collection
          </Button>
        </Card>
      )}

      {task.task_status === 'in_progress' && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Submit collection evidence
          </h3>
          <p className="text-muted mt-2 text-sm leading-6">
            Upload an after-collection image. A before image is optional. The database
            verifies uploaded evidence and saves the collection record and task completion
            together.
          </p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <TextField
              label="Collected quantity"
              min="0.001"
              onChange={(event) => setQuantity(event.currentTarget.value)}
              required
              step="0.001"
              type="number"
              value={quantity}
            />
            <SelectField
              label="Quantity unit"
              onChange={(event) =>
                setUnit(
                  z.enum(['kg', 'tonne', 'bag', 'm3']).parse(event.currentTarget.value),
                )
              }
              options={[
                { label: 'Kilograms (kg)', value: 'kg' },
                { label: 'Tonnes', value: 'tonne' },
                { label: 'Bags', value: 'bag' },
                { label: 'Cubic metres (m³)', value: 'm3' },
              ]}
              value={unit}
            />
            <label className="grid gap-2">
              <span className="text-mist text-sm font-medium">
                Before image (optional)
              </span>
              <input
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="bg-abyss border-line text-mist min-h-11 w-full rounded-xl border px-3 py-2 text-sm"
                key={`before-${fileInputRevision}`}
                onChange={(event) =>
                  setBeforeImage(event.currentTarget.files?.[0] ?? null)
                }
                type="file"
              />
              <span className="text-muted text-xs">Maximum file size: 10 MiB.</span>
              {beforeImage && (
                <LocalImagePreviews
                  files={[beforeImage]}
                  label="Before collection preview"
                />
              )}
            </label>
            <label className="grid gap-2">
              <span className="text-mist text-sm font-medium">
                After image (required)
              </span>
              <input
                accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                className="bg-abyss border-line text-mist min-h-11 w-full rounded-xl border px-3 py-2 text-sm"
                key={`after-${fileInputRevision}`}
                onChange={(event) =>
                  setAfterImage(event.currentTarget.files?.[0] ?? null)
                }
                required
                type="file"
              />
              <span className="text-muted text-xs">Maximum file size: 10 MiB.</span>
              {afterImage && (
                <LocalImagePreviews
                  files={[afterImage]}
                  label="After collection preview"
                />
              )}
            </label>
            <label className="grid gap-2 sm:col-span-2">
              <span className="text-mist text-sm font-medium">Collection remarks</span>
              <textarea
                className="bg-abyss border-line focus:border-neon/60 min-h-24 rounded-xl border px-3.5 py-3 text-sm text-white outline-none"
                maxLength={2000}
                onChange={(event) => setRemarks(event.currentTarget.value)}
                value={remarks}
              />
            </label>
          </div>
          <Button
            className="mt-5"
            disabled={!quantity || !afterImage}
            loading={busy}
            onClick={submitEvidence}
          >
            Complete task and submit evidence
          </Button>
          <p className="text-muted mt-3 text-xs leading-5">
            Evidence uploads are private. If the database rejects a submission after
            upload, the files remain private and the error will be shown so you can retry
            safely.
          </p>
        </Card>
      )}

      {task.task_status === 'completed' && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            {task.complaint_status === 'resolved'
              ? 'Task verified and complaint resolved'
              : 'Submitted for administrator verification'}
          </h3>
          <p className="text-muted mt-2 text-sm leading-6">
            {task.complaint_status === 'resolved'
              ? 'The administrator verified the collection evidence.'
              : 'The task is complete. The complaint remains in progress until an administrator verifies the evidence.'}
          </p>
        </Card>
      )}

      {task.task_status === 'cancelled' && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Assignment cancelled
          </h3>
          <p className="text-muted mt-2 text-sm">
            This task is no longer active. Check with an administrator for reassignment.
          </p>
        </Card>
      )}

      {detail.images.length > 0 && (
        <EvidenceImages images={detail.images} title="Citizen report photographs" />
      )}
      {detail.collectionEvidence.length > 0 && (
        <Card>
          <h3 className="font-display text-lg font-semibold text-white">
            Submitted collection evidence
          </h3>
          <div className="mt-4 grid gap-4">
            {detail.collectionEvidence.map((record) => (
              <div className="border-line bg-abyss rounded-xl border p-4" key={record.id}>
                <p className="text-sm font-semibold text-white">
                  {record.waste_quantity} {record.quantity_unit}
                </p>
                {record.collection_remarks && (
                  <p className="text-mist mt-2 text-sm">{record.collection_remarks}</p>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <EvidencePreview label="Before" url={record.before_url} />
                  <EvidencePreview label="After" url={record.after_url} />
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

function TaskFact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-muted text-[0.65rem] font-semibold tracking-wide uppercase">
        {label}
      </p>
      <p className="text-mist mt-1 text-sm break-words">{value}</p>
    </div>
  )
}

function EvidencePreview({ label, url }: { label: string; url: string | null }) {
  return url ? (
    <a
      className="border-line block overflow-hidden rounded-xl border"
      href={url}
      rel="noreferrer"
      target="_blank"
    >
      <img
        alt={`${label} collection evidence`}
        className="h-36 w-full object-cover"
        src={url}
      />
    </a>
  ) : (
    <div className="border-line text-muted flex min-h-28 items-center justify-center rounded-xl border text-xs">
      {label} image unavailable
    </div>
  )
}

export function WorkerTaskManagement({ userId }: { userId: string }) {
  const [status, setStatus] = useState<
    'all' | 'assigned' | 'in_progress' | 'completed' | 'cancelled'
  >('all')
  const [page, setPage] = useState(0)
  const [revision, setRevision] = useState(0)
  const [listState, setListState] = useState<TaskListState | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detailRevision, setDetailRevision] = useState(0)
  const [detailState, setDetailState] = useState<TaskDetailState | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [overview, setOverview] = useState<WorkerOverview | null>(null)
  const [overviewError, setOverviewError] = useState<string | null>(null)
  const queryKey = JSON.stringify([userId, status, page, revision])

  useEffect(() => {
    let active = true
    const statuses: WorkerTaskStatus[] = ['assigned', 'in_progress', 'completed']
    void Promise.all(
      statuses.map((taskStatus) => listWorkerTasks(userId, taskStatus, 0, 1)),
    )
      .then((results) => {
        if (!active) return
        setOverview({
          assigned: results[0]?.total ?? 0,
          in_progress: results[1]?.total ?? 0,
          completed: results[2]?.total ?? 0,
        })
        setOverviewError(null)
      })
      .catch((error: unknown) => {
        if (active) setOverviewError(getFriendlyAuthError(error))
      })
    return () => {
      active = false
    }
  }, [revision, userId])

  useEffect(
    () =>
      subscribeToAuthorizedTable(`worker-tasks:${userId}`, 'collection_tasks', () =>
        setRevision((value) => value + 1),
      ),
    [userId],
  )

  useEffect(() => {
    let active = true
    void listWorkerTasks(userId, status, page * pageSize, pageSize)
      .then((result) => {
        if (active) {
          setListState({
            key: queryKey,
            tasks: result.tasks,
            total: result.total,
            error: null,
          })
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setListState({
            key: queryKey,
            tasks: [],
            total: 0,
            error: getFriendlyAuthError(error),
          })
        }
      })
    return () => {
      active = false
    }
  }, [page, queryKey, revision, status, userId])

  useEffect(() => {
    if (!selectedId) return
    let active = true
    const key = `${selectedId}:${detailRevision}`
    void getWorkerTaskDetail(userId, selectedId)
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
  }, [detailRevision, selectedId, userId])

  const refreshAfterAction = useCallback(() => {
    setRevision((value) => value + 1)
    setDetailRevision((value) => value + 1)
    setToastMessage('The task update was saved.')
  }, [])

  const columns = useMemo<DataTableColumn<WorkerTaskRow>[]>(
    () => [
      {
        key: 'complaint',
        header: 'Complaint',
        cell: (task) => (
          <button
            className="text-left"
            onClick={() => setSelectedId(task.id)}
            type="button"
          >
            <span className="text-neon block text-xs font-semibold">
              {task.complaint_number}
            </span>
            <span className="mt-1 block max-w-56 truncate font-medium text-white">
              {task.complaint_title}
            </span>
          </button>
        ),
      },
      { key: 'category', header: 'Category', cell: (task) => task.category_name },
      { key: 'priority', header: 'Priority', cell: (task) => task.priority },
      {
        key: 'ward',
        header: 'Ward',
        cell: (task) => `${task.ward_number} · ${task.ward_name}`,
      },
      {
        key: 'assigned',
        header: 'Assigned',
        cell: (task) => formatDashboardDate(task.assigned_at),
      },
      {
        key: 'status',
        header: 'Task status',
        cell: (task) => (
          <StatusBadge
            tone={
              task.task_status === 'completed'
                ? 'success'
                : task.task_status === 'cancelled'
                  ? 'danger'
                  : task.task_status === 'in_progress'
                    ? 'info'
                    : 'warning'
            }
          >
            {formatTaskStatus(task.task_status)}
          </StatusBadge>
        ),
      },
    ],
    [],
  )

  const currentList = listState?.key === queryKey ? listState : null
  const detailKey = selectedId ? `${selectedId}:${detailRevision}` : null
  const currentDetail = detailState?.key === detailKey ? detailState : null

  return (
    <div className="grid gap-7">
      <PageHeader
        description="Review your assigned collection work, record progress, and submit private completion evidence."
        eyebrow="Field team"
        title="My collection tasks"
      />

      {overviewError && <ErrorState description={overviewError} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <OverviewCard
          label="Pending tasks"
          onClick={() => {
            setStatus('assigned')
            setPage(0)
          }}
          value={overview?.assigned}
        />
        <OverviewCard
          label="In progress"
          onClick={() => {
            setStatus('in_progress')
            setPage(0)
          }}
          value={overview?.in_progress}
        />
        <OverviewCard
          label="Completed"
          onClick={() => {
            setStatus('completed')
            setPage(0)
          }}
          value={overview?.completed}
        />
      </div>

      <Card>
        <SelectField
          label="Task status"
          onChange={(event) => {
            setStatus(taskStatusSchema.parse(event.currentTarget.value))
            setPage(0)
          }}
          options={[
            { label: 'All tasks', value: 'all' },
            { label: 'Assigned', value: 'assigned' },
            { label: 'In progress', value: 'in_progress' },
            { label: 'Completed', value: 'completed' },
            { label: 'Cancelled', value: 'cancelled' },
          ]}
          value={status}
        />
      </Card>

      {!currentList ? (
        <Card aria-busy="true">
          <p className="text-mist py-10 text-center text-sm" role="status">
            Loading assigned tasks…
          </p>
        </Card>
      ) : currentList.error ? (
        <ErrorState
          description={currentList.error}
          onRetry={() => setRevision((v) => v + 1)}
        />
      ) : currentList.tasks.length ? (
        <Card className="p-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
            <p className="text-mist text-sm">
              Showing {currentList.tasks.length} of {currentList.total} tasks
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
            caption="Collection tasks assigned to you"
            columns={columns}
            getRowKey={(task) => task.id}
            rows={currentList.tasks}
          />
        </Card>
      ) : (
        <EmptyState
          description={
            status === 'all'
              ? 'An administrator will assign eligible collection work to your account.'
              : `No ${status.replaceAll('_', ' ')} tasks are available.`
          }
          title={status === 'all' ? 'No tasks assigned' : 'No matching tasks'}
        />
      )}

      {selectedId && (
        <section aria-label="Selected collection task" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold text-white">
              Task details
            </h2>
            <Button onClick={() => setSelectedId(null)} variant="ghost">
              Close details
            </Button>
          </div>
          {!currentDetail ? (
            <Card aria-busy="true">
              <p className="text-muted text-sm" role="status">
                Loading task details…
              </p>
            </Card>
          ) : currentDetail.error ? (
            <ErrorState
              description={currentDetail.error}
              onRetry={() => setDetailRevision((value) => value + 1)}
            />
          ) : !currentDetail.detail ? (
            <EmptyState
              description="This task is not assigned to your worker account."
              title="Task unavailable"
            />
          ) : (
            <WorkerTaskDetailPanel
              detail={currentDetail.detail}
              key={currentDetail.detail.task.id}
              onChanged={refreshAfterAction}
              userId={userId}
            />
          )}
        </section>
      )}

      <Notification
        message={toastMessage ?? ''}
        onDismiss={() => setToastMessage(null)}
        open={toastMessage !== null}
        title="Task updated"
      />
    </div>
  )
}

function OverviewCard({
  label,
  value,
  onClick,
}: {
  label: string
  value: number | undefined
  onClick: () => void
}) {
  return (
    <button
      className="glass-panel rounded-card group hover:border-neon/30 p-4 text-left transition hover:-translate-y-0.5"
      onClick={onClick}
      type="button"
    >
      <span className="text-muted text-[0.65rem] font-semibold tracking-[0.14em] uppercase">
        {label}
      </span>
      <span className="font-display text-neon mt-2 block text-3xl font-semibold">
        {value === undefined ? '—' : value}
      </span>
      <span className="text-muted group-hover:text-mist mt-1 block text-xs">
        View tasks
      </span>
    </button>
  )
}
