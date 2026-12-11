import { useCallback, useEffect, useMemo, useState } from 'react'
import { z } from 'zod'
import { AdminComplaintManagement } from './AdminComplaintManagement.tsx'
import { AdminAnalytics } from './AdminAnalytics.tsx'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import {
  getAdminStats,
  listAdminActivityLogs,
  listAdminCategories,
  listAdminProfiles,
  listAdminSchedules,
  listAdminSettings,
  listAdminWards,
  listAdminWorkers,
  saveAdminCategory,
  saveAdminSchedule,
  saveAdminSetting,
  saveAdminWard,
  setAdminProfileAccess,
  updateAdminProfileDetails,
  type AdminActivityLog,
  type AdminCategory,
  type AdminProfile,
  type AdminSchedule,
  type AdminWard,
  type AdminWorker,
} from '../../../services/adminService.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { DataTable, type DataTableColumn } from '../../ui/DataTable.tsx'
import { EmptyState } from '../../ui/EmptyState.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { PageHeader } from '../../ui/PageHeader.tsx'
import { SelectField } from '../../ui/SelectField.tsx'
import { StatusBadge } from '../../ui/StatusBadge.tsx'
import { TextField } from '../../ui/TextField.tsx'

type Section =
  | 'overview'
  | 'analytics'
  | 'users'
  | 'complaints'
  | 'workers'
  | 'wards'
  | 'categories'
  | 'collection'
  | 'activity'
  | 'settings'
const sectionItems: Array<{ id: Section; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'analytics', label: 'Analytics & reports' },
  { id: 'users', label: 'Users' },
  { id: 'complaints', label: 'Complaints' },
  { id: 'workers', label: 'Workers' },
  { id: 'wards', label: 'Wards' },
  { id: 'categories', label: 'Categories' },
  { id: 'collection', label: 'Collection' },
  { id: 'activity', label: 'Activity logs' },
  { id: 'settings', label: 'Settings' },
]

function useAdminData<T>(loader: () => Promise<T>, revision: number) {
  const [state, setState] = useState<{ data: T | null; error: string | null }>({
    data: null,
    error: null,
  })
  useEffect(() => {
    let active = true
    void loader()
      .then((data) => {
        if (active) setState({ data, error: null })
      })
      .catch((error: unknown) => {
        if (active) setState({ data: null, error: getFriendlyAuthError(error) })
      })
    return () => {
      active = false
    }
  }, [loader, revision])
  return state
}

function Stat({
  label,
  value,
  tone = 'text-white',
}: {
  label: string
  value: number | string
  tone?: string
}) {
  return (
    <Card className="p-4">
      <p className="text-muted text-xs">{label}</p>
      <p className={`font-display mt-2 text-2xl font-semibold ${tone}`}>{value}</p>
    </Card>
  )
}

function ConfirmButton({
  label,
  onConfirm,
  disabled,
}: {
  label: string
  onConfirm: () => void
  disabled?: boolean
}) {
  return (
    <Button
      disabled={disabled}
      onClick={() => {
        if (window.confirm(`Confirm: ${label}?`)) onConfirm()
      }}
      size="sm"
      variant="secondary"
    >
      {label}
    </Button>
  )
}

function UsersModule({
  revision,
  onChanged,
}: {
  revision: number
  onChanged: () => void
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [busyId, setBusyId] = useState<string | null>(null)
  const loadProfiles = useCallback(
    () => listAdminProfiles(search, page * 20, 20),
    [page, search],
  )
  const state = useAdminData(loadProfiles, revision)
  const rows = state.data?.profiles ?? []
  async function update(profile: AdminProfile, status: 'active' | 'suspended') {
    setBusyId(profile.id)
    try {
      await setAdminProfileAccess(
        profile.id,
        profile.role === 'worker' ? 'worker' : 'citizen',
        status,
      )
      onChanged()
    } catch (error) {
      window.alert(getFriendlyAuthError(error))
    } finally {
      setBusyId(null)
    }
  }
  async function editDetails(profile: AdminProfile) {
    const fullName = window.prompt('Full name', profile.full_name ?? '')
    if (fullName === null) return
    const phone = window.prompt('Phone', profile.phone ?? '')
    if (phone === null) return
    const address = window.prompt('Address', profile.address ?? '')
    if (address === null || !window.confirm('Save these permitted profile details?'))
      return
    setBusyId(profile.id)
    try {
      await updateAdminProfileDetails({ profileId: profile.id, fullName, phone, address })
      onChanged()
    } catch (error) {
      window.alert(getFriendlyAuthError(error))
    } finally {
      setBusyId(null)
    }
  }
  const columns: DataTableColumn<AdminProfile>[] = [
    {
      key: 'person',
      header: 'User',
      cell: (row) => (
        <div>
          <p className="font-medium text-white">{row.full_name ?? 'Unnamed account'}</p>
          <p className="text-muted text-xs">{row.email}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (row) => row.role },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => (
        <StatusBadge tone={row.account_status === 'active' ? 'success' : 'warning'}>
          {row.account_status}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={busyId === row.id}
            onClick={() => void editDetails(row)}
            size="sm"
            variant="secondary"
          >
            Edit details
          </Button>
          {row.account_status === 'active' ? (
            <ConfirmButton
              disabled={busyId === row.id}
              label="Suspend"
              onConfirm={() => void update(row, 'suspended')}
            />
          ) : (
            <ConfirmButton
              disabled={busyId === row.id}
              label="Activate"
              onConfirm={() => void update(row, 'active')}
            />
          )}
        </div>
      ),
    },
  ]
  return (
    <div className="grid gap-5">
      <Card>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <TextField
            label="Search citizens and workers"
            onChange={(event) => {
              setSearch(event.currentTarget.value)
              setPage(0)
            }}
            placeholder="Name or email"
            type="search"
            value={search}
          />
          <p className="text-muted self-end text-sm">
            {state.data?.total ?? '—'} accounts
          </p>
        </div>
      </Card>
      {state.error ? (
        <ErrorState description={state.error} />
      ) : !state.data ? (
        <LoadingCard label="Loading user accounts…" />
      ) : rows.length ? (
        <TableCard
          caption="Citizen and worker accounts"
          columns={columns}
          rows={rows}
          getRowKey={(row) => row.id}
          pagination={{
            page,
            total: state.data.total,
            onPrevious: () => setPage(Math.max(0, page - 1)),
            onNext: () => setPage(page + 1),
          }}
        />
      ) : (
        <EmptyState title="No users found" description="Try another search term." />
      )}
    </div>
  )
}

function WorkersModule({
  state,
}: {
  state: { data: AdminWorker[] | null; error: string | null }
}) {
  const columns: DataTableColumn<AdminWorker>[] = [
    {
      key: 'worker',
      header: 'Worker',
      cell: (row) => (
        <div>
          <p className="font-medium text-white">
            {row.profile.full_name ?? 'Unnamed worker'}
          </p>
          <p className="text-muted text-xs">{row.profile.email}</p>
        </div>
      ),
    },
    { key: 'employee', header: 'Employee number', cell: (row) => row.employee_number },
    {
      key: 'availability',
      header: 'Availability',
      cell: (row) => (
        <StatusBadge
          tone={row.availability_status === 'available' ? 'success' : 'warning'}
        >
          {row.availability_status}
        </StatusBadge>
      ),
    },
    { key: 'account', header: 'Account', cell: (row) => row.profile.account_status },
    { key: 'active', header: 'Active tasks', cell: (row) => row.active_tasks },
    { key: 'completed', header: 'Completed', cell: (row) => row.completed_tasks },
  ]
  return state.error ? (
    <ErrorState description={state.error} />
  ) : !state.data ? (
    <LoadingCard label="Loading worker records…" />
  ) : state.data.length ? (
    <TableCard
      caption="Worker records"
      columns={columns}
      rows={state.data}
      getRowKey={(row) => row.id}
    />
  ) : (
    <EmptyState
      title="No workers provisioned"
      description="Use the complaint workspace to securely provision a worker account."
    />
  )
}

function WardsModule({
  onChanged,
  wards,
}: {
  onChanged: () => void
  wards: AdminWard[] | null
}) {
  const [editing, setEditing] = useState<AdminWard | null>(null)
  const [number, setNumber] = useState('')
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  function edit(ward: AdminWard) {
    setEditing(ward)
    setNumber(String(ward.ward_number))
    setName(ward.ward_name)
    setDescription(ward.description ?? '')
  }
  async function save() {
    setError(null)
    try {
      await saveAdminWard({
        id: editing?.id,
        wardNumber: z.coerce.number().int().positive().parse(number),
        name,
        description,
      })
      setEditing(null)
      setNumber('')
      setName('')
      setDescription('')
      onChanged()
    } catch (e) {
      setError(getFriendlyAuthError(e))
    }
  }
  const columns: DataTableColumn<AdminWard>[] = [
    { key: 'number', header: 'Ward', cell: (row) => row.ward_number },
    { key: 'name', header: 'Name', cell: (row) => row.ward_name },
    { key: 'description', header: 'Description', cell: (row) => row.description ?? '—' },
    { key: 'complaints', header: 'Complaints', cell: (row) => row.complaint_count },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <Button onClick={() => edit(row)} size="sm" variant="secondary">
          Edit
        </Button>
      ),
    },
  ]
  return (
    <div className="grid gap-5">
      <Card>
        <h2 className="font-display text-lg font-semibold text-white">
          {editing ? 'Edit ward' : 'Add ward'}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <TextField
            label="Ward number"
            onChange={(e) => setNumber(e.currentTarget.value)}
            type="number"
            value={number}
          />
          <TextField
            label="Ward name"
            onChange={(e) => setName(e.currentTarget.value)}
            value={name}
          />
          <TextField
            label="Description"
            onChange={(e) => setDescription(e.currentTarget.value)}
            value={description}
          />
        </div>
        {error && <p className="text-danger mt-3 text-sm">{error}</p>}
        <div className="mt-4 flex gap-2">
          <Button onClick={() => void save()}>
            {editing ? 'Save ward' : 'Add ward'}
          </Button>
          {editing && (
            <Button onClick={() => setEditing(null)} variant="ghost">
              Cancel
            </Button>
          )}
        </div>
      </Card>
      {wards?.length ? (
        <TableCard
          caption="Ward records"
          columns={columns}
          rows={wards}
          getRowKey={(row) => row.id}
        />
      ) : (
        <EmptyState
          title="No wards configured"
          description="Add a ward to route complaints and schedules."
        />
      )}
    </div>
  )
}

function CategoriesModule({
  categories,
  onChanged,
}: {
  categories: AdminCategory[] | null
  onChanged: () => void
}) {
  const [editing, setEditing] = useState<AdminCategory | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [active, setActive] = useState(true)
  const [error, setError] = useState<string | null>(null)
  function edit(category: AdminCategory) {
    setEditing(category)
    setName(category.name)
    setDescription(category.description ?? '')
    setActive(category.active)
  }
  async function save() {
    setError(null)
    try {
      await saveAdminCategory({ id: editing?.id, name, description, active })
      setEditing(null)
      setName('')
      setDescription('')
      setActive(true)
      onChanged()
    } catch (e) {
      setError(getFriendlyAuthError(e))
    }
  }
  const columns: DataTableColumn<AdminCategory>[] = [
    { key: 'name', header: 'Category', cell: (row) => row.name },
    { key: 'description', header: 'Description', cell: (row) => row.description ?? '—' },
    {
      key: 'active',
      header: 'Status',
      cell: (row) => (
        <StatusBadge tone={row.active ? 'success' : 'warning'}>
          {row.active ? 'active' : 'inactive'}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (row) => (
        <Button onClick={() => edit(row)} size="sm" variant="secondary">
          Edit
        </Button>
      ),
    },
  ]
  return (
    <div className="grid gap-5">
      <Card>
        <h2 className="font-display text-lg font-semibold text-white">
          {editing ? 'Edit category' : 'Add waste category'}
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <TextField
            label="Name"
            onChange={(e) => setName(e.currentTarget.value)}
            value={name}
          />
          <TextField
            label="Description"
            onChange={(e) => setDescription(e.currentTarget.value)}
            value={description}
          />
          <SelectField
            label="Status"
            onChange={(e) => setActive(e.currentTarget.value === 'active')}
            options={[
              { label: 'Active', value: 'active' },
              { label: 'Inactive', value: 'inactive' },
            ]}
            value={active ? 'active' : 'inactive'}
          />
        </div>
        {error && <p className="text-danger mt-3 text-sm">{error}</p>}
        <div className="mt-4 flex gap-2">
          <Button onClick={() => void save()}>
            {editing ? 'Save category' : 'Add category'}
          </Button>
          {editing && (
            <Button onClick={() => setEditing(null)} variant="ghost">
              Cancel
            </Button>
          )}
        </div>
      </Card>
      {categories?.length ? (
        <TableCard
          caption="Waste categories"
          columns={columns}
          rows={categories}
          getRowKey={(row) => row.id}
        />
      ) : (
        <EmptyState
          title="No categories configured"
          description="Add a category before citizens submit complaints."
        />
      )}
    </div>
  )
}

function CollectionModule({
  wards,
  categories,
  schedules,
  onChanged,
}: {
  wards: AdminWard[] | null
  categories: AdminCategory[] | null
  schedules: AdminSchedule[] | null
  onChanged: () => void
}) {
  const [wardId, setWardId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState('')
  const [time, setTime] = useState('08:00')
  const [error, setError] = useState<string | null>(null)
  async function save() {
    setError(null)
    try {
      await saveAdminSchedule({ wardId, categoryId, date, time })
      setWardId('')
      setCategoryId('')
      setDate('')
      onChanged()
    } catch (e) {
      setError(getFriendlyAuthError(e))
    }
  }
  const wardNames = new Map(
    (wards ?? []).map((ward) => [ward.id, `${ward.ward_number} · ${ward.ward_name}`]),
  )
  const categoryNames = new Map(
    (categories ?? []).map((category) => [category.id, category.name]),
  )
  const columns: DataTableColumn<AdminSchedule>[] = [
    { key: 'date', header: 'Date', cell: (row) => row.scheduled_date },
    { key: 'time', header: 'Time', cell: (row) => row.scheduled_time },
    {
      key: 'ward',
      header: 'Ward',
      cell: (row) => wardNames.get(row.ward_id) ?? 'Unavailable',
    },
    {
      key: 'category',
      header: 'Category',
      cell: (row) => categoryNames.get(row.category_id) ?? 'Unavailable',
    },
    { key: 'status', header: 'Status', cell: (row) => row.schedule_status },
  ]
  return (
    <div className="grid gap-5">
      <Card>
        <h2 className="font-display text-lg font-semibold text-white">
          Create collection schedule
        </h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SelectField
            label="Ward"
            onChange={(e) => setWardId(e.currentTarget.value)}
            options={[
              { label: 'Choose ward', value: '' },
              ...(wards ?? []).map((ward) => ({
                label: `${ward.ward_number} · ${ward.ward_name}`,
                value: ward.id,
              })),
            ]}
            value={wardId}
          />
          <SelectField
            label="Category"
            onChange={(e) => setCategoryId(e.currentTarget.value)}
            options={[
              { label: 'Choose category', value: '' },
              ...(categories ?? []).map((category) => ({
                label: category.name,
                value: category.id,
              })),
            ]}
            value={categoryId}
          />
          <TextField
            label="Date"
            onChange={(e) => setDate(e.currentTarget.value)}
            type="date"
            value={date}
          />
          <TextField
            label="Time"
            onChange={(e) => setTime(e.currentTarget.value)}
            type="time"
            value={time}
          />
        </div>
        {error && <p className="text-danger mt-3 text-sm">{error}</p>}
        <Button
          className="mt-4"
          disabled={!wardId || !categoryId || !date}
          onClick={() => void save()}
        >
          Create schedule
        </Button>
      </Card>
      {schedules?.length ? (
        <TableCard
          caption="Collection schedules"
          columns={columns}
          rows={schedules}
          getRowKey={(row) => row.id}
        />
      ) : (
        <EmptyState
          title="No schedules"
          description="Create a schedule for a ward and category."
        />
      )}
    </div>
  )
}

function ActivityModule({ logs }: { logs: AdminActivityLog[] | null }) {
  const columns: DataTableColumn<AdminActivityLog>[] = [
    {
      key: 'date',
      header: 'Timestamp',
      cell: (row) => new Date(row.created_at).toLocaleString(),
    },
    { key: 'action', header: 'Action', cell: (row) => row.action },
    {
      key: 'entity',
      header: 'Entity',
      cell: (row) => `${row.entity_type} · ${row.entity_id.slice(0, 8)}`,
    },
    {
      key: 'actor',
      header: 'Actor',
      cell: (row) => row.actor_id?.slice(0, 8) ?? 'System',
    },
  ]
  return logs?.length ? (
    <TableCard
      caption="Administrative activity log"
      columns={columns}
      rows={logs}
      getRowKey={(row) => row.id}
    />
  ) : (
    <EmptyState
      title="No activity records"
      description="Administrative workflow actions will appear here."
    />
  )
}

function SettingsEditor({
  settings,
  onChanged,
}: {
  settings: Array<{ key: string; value: string; description: string | null }>
  onChanged: () => void
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(settings.map((setting) => [setting.key, setting.value])),
  )
  async function save(key: string) {
    try {
      await saveAdminSetting(key, values[key] ?? '')
      onChanged()
    } catch (e) {
      window.alert(getFriendlyAuthError(e))
    }
  }
  return (
    <div className="grid gap-4">
      {settings.map((setting) => (
        <Card
          className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"
          key={setting.key}
        >
          <div>
            <p className="font-medium text-white">{setting.key.replaceAll('_', ' ')}</p>
            <p className="text-muted mt-1 text-xs">{setting.description}</p>
          </div>
          <div className="flex gap-2">
            <TextField
              aria-label={setting.key}
              label="Value"
              onChange={(e) =>
                setValues((current) => ({
                  ...current,
                  [setting.key]: e.currentTarget.value,
                }))
              }
              value={values[setting.key] ?? ''}
            />
            <Button onClick={() => void save(setting.key)} size="sm">
              Save
            </Button>
          </div>
        </Card>
      ))}
    </div>
  )
}

function SettingsModule({
  revision,
  onChanged,
}: {
  revision: number
  onChanged: () => void
}) {
  const state = useAdminData(listAdminSettings, revision)
  if (state.error) return <ErrorState description={state.error} />
  if (!state.data) return <LoadingCard label="Loading system settings…" />
  return <SettingsEditor key={revision} onChanged={onChanged} settings={state.data} />
}

function LoadingCard({ label }: { label: string }) {
  return (
    <Card aria-busy="true">
      <p className="text-muted py-8 text-center text-sm" role="status">
        {label}
      </p>
    </Card>
  )
}
function TableCard<T>({
  caption,
  columns,
  rows,
  getRowKey,
  pagination,
}: {
  caption: string
  columns: DataTableColumn<T>[]
  rows: T[]
  getRowKey: (row: T) => string
  pagination?: { page: number; total: number; onPrevious: () => void; onNext: () => void }
}) {
  return (
    <Card className="overflow-hidden p-0">
      <DataTable caption={caption} columns={columns} getRowKey={getRowKey} rows={rows} />
      {pagination && (
        <div className="flex justify-end gap-2 px-5 py-4">
          <Button
            disabled={pagination.page === 0}
            onClick={pagination.onPrevious}
            size="sm"
            variant="secondary"
          >
            Previous
          </Button>
          <Button
            disabled={(pagination.page + 1) * 20 >= pagination.total}
            onClick={pagination.onNext}
            size="sm"
            variant="secondary"
          >
            Next
          </Button>
        </div>
      )}
    </Card>
  )
}

export function AdminControlPanel() {
  const [section, setSection] = useState<Section>('overview')
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision((value) => value + 1)
  const stats = useAdminData(getAdminStats, revision)
  const workers = useAdminData(listAdminWorkers, revision)
  const wards = useAdminData(listAdminWards, revision)
  const categories = useAdminData(listAdminCategories, revision)
  const schedules = useAdminData(listAdminSchedules, revision)
  const logs = useAdminData(listAdminActivityLogs, revision)
  const title = sectionItems.find((item) => item.id === section)?.label ?? 'Overview'
  const content = useMemo(() => {
    switch (section) {
      case 'complaints':
        return <AdminComplaintManagement />
      case 'analytics':
        return (
          <AdminAnalytics
            categories={categories.data}
            wards={wards.data}
            workers={workers.data}
          />
        )
      case 'users':
        return <UsersModule onChanged={refresh} revision={revision} />
      case 'workers':
        return <WorkersModule state={workers} />
      case 'wards':
        return <WardsModule onChanged={refresh} wards={wards.data} />
      case 'categories':
        return <CategoriesModule categories={categories.data} onChanged={refresh} />
      case 'collection':
        return (
          <CollectionModule
            categories={categories.data}
            onChanged={refresh}
            schedules={schedules.data}
            wards={wards.data}
          />
        )
      case 'activity':
        return <ActivityModule logs={logs.data} />
      case 'settings':
        return <SettingsModule onChanged={refresh} revision={revision} />
      default:
        return stats.error ? (
          <ErrorState description={stats.error} />
        ) : !stats.data ? (
          <LoadingCard label="Loading operations overview…" />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Stat label="Total citizens" value={stats.data.citizens} tone="text-neon" />
            <Stat label="Total workers" value={stats.data.workers} />
            <Stat label="Total complaints" value={stats.data.complaints} />
            <Stat
              label="Pending complaints"
              value={stats.data.pendingComplaints}
              tone="text-warning"
            />
            <Stat
              label="Resolved complaints"
              value={stats.data.resolvedComplaints}
              tone="text-neon"
            />
            <Stat label="Active tasks" value={stats.data.activeTasks} />
            <Stat label="Completed collections" value={stats.data.collectedRecords} />
            <Stat
              label="Collected quantities"
              value={`${stats.data.collectedQuantities.kg} kg · ${stats.data.collectedQuantities.tonne} t`}
            />
          </div>
        )
    }
  }, [
    categories.data,
    logs.data,
    revision,
    schedules.data,
    section,
    stats.data,
    stats.error,
    wards.data,
    workers,
  ])
  return (
    <div className="grid gap-7">
      <PageHeader
        description="Manage citizens, collection operations, service configuration, and administrative workflows."
        eyebrow="Administrator control panel"
        title={title}
      />
      <div className="border-line bg-panel-soft/50 flex gap-2 overflow-x-auto rounded-2xl border p-2">
        {sectionItems.map((item) => (
          <button
            className={`shrink-0 rounded-xl px-3 py-2 text-sm transition ${section === item.id ? 'bg-neon/[0.1] text-neon' : 'text-mist hover:text-white'}`}
            key={item.id}
            onClick={() => setSection(item.id)}
            type="button"
          >
            {item.label}
          </button>
        ))}
      </div>
      {content}
    </div>
  )
}
