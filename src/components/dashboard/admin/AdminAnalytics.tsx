import { useEffect, useMemo, useState } from 'react'
import Papa from 'papaparse'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  getAdminAnalytics,
  type AnalyticsData,
} from '../../../services/adminAnalyticsService.ts'
import type {
  AdminCategory,
  AdminWard,
  AdminWorker,
} from '../../../services/adminService.ts'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { SelectField } from '../../ui/SelectField.tsx'
import { TextField } from '../../ui/TextField.tsx'

const colors = ['#c4ff4d', '#78d9ff', '#ffd176', '#ff7770', '#b58cff', '#5de2b0']
type Period = 'today' | '7d' | '30d' | 'month' | 'year' | 'custom'
function isoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}
function periodDates(period: Period): { from: string; to: string } {
  const today = new Date()
  const to = isoDate(today)
  if (period === 'today') return { from: to, to }
  const days =
    period === '7d'
      ? 6
      : period === '30d'
        ? 29
        : period === 'month'
          ? today.getUTCDate() - 1
          : period === 'year'
            ? 364
            : 0
  const from = new Date(today)
  from.setUTCDate(from.getUTCDate() - days)
  return { from: isoDate(from), to }
}
function formatPercent(value: number | null): string {
  return value === null ? 'No data' : `${(value * 100).toFixed(1)}%`
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="p-4">
      <p className="text-muted text-xs">{label}</p>
      <p className="font-display text-neon mt-2 text-2xl font-semibold">{value}</p>
    </Card>
  )
}
function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card>
      <h3 className="font-display text-lg font-semibold text-white">{title}</h3>
      <div className="mt-4 h-72">{children}</div>
    </Card>
  )
}

export function AdminAnalytics({
  wards,
  categories,
  workers,
}: {
  wards: AdminWard[] | null
  categories: AdminCategory[] | null
  workers: AdminWorker[] | null
}) {
  const [period, setPeriod] = useState<Period>('30d')
  const dates = period === 'custom' ? null : periodDates(period)
  const [from, setFrom] = useState(dates?.from ?? '')
  const [to, setTo] = useState(dates?.to ?? '')
  const [wardId, setWardId] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [workerId, setWorkerId] = useState('')
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [reportPage, setReportPage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [loadedKey, setLoadedKey] = useState('')
  const requestKey = JSON.stringify({ from, to, wardId, categoryId, workerId })
  useEffect(() => {
    if (!from || !to) return
    let active = true
    void getAdminAnalytics({ from, to, wardId, categoryId, workerId })
      .then((result) => {
        if (active) {
          setData(result)
          setReportPage(0)
          setError(null)
          setLoadedKey(requestKey)
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(getFriendlyAuthError(requestError))
          setLoadedKey(requestKey)
        }
      })
    return () => {
      active = false
    }
  }, [from, to, wardId, categoryId, workerId, requestKey])
  const loading = Boolean(from && to) && loadedKey !== requestKey
  const reportRows = data?.complaintReport ?? []
  const reportPageSize = 50
  const visibleReportRows = reportRows.slice(
    reportPage * reportPageSize,
    (reportPage + 1) * reportPageSize,
  )
  const exportReport = (rows: unknown[], name: string) => {
    const csv = Papa.unparse(rows)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${name}-${from}-${to}.csv`
    anchor.click()
    URL.revokeObjectURL(url)
  }
  const empty =
    !loading && data && data.totals.complaints === 0 && data.totals.tasks === 0
  const wardChart = useMemo(() => data?.wardWaste ?? [], [data])
  return (
    <div className="grid gap-5 print:block">
      <Card className="print:hidden">
        <div className="grid gap-4 md:grid-cols-3">
          <SelectField
            label="Date range"
            onChange={(e) => {
              const next = e.currentTarget.value as Period
              setPeriod(next)
              if (next !== 'custom') {
                const nextDates = periodDates(next)
                setFrom(nextDates.from)
                setTo(nextDates.to)
              }
            }}
            options={[
              { label: 'Today', value: 'today' },
              { label: 'Last 7 days', value: '7d' },
              { label: 'Last 30 days', value: '30d' },
              { label: 'Monthly', value: 'month' },
              { label: 'Yearly', value: 'year' },
              { label: 'Custom', value: 'custom' },
            ]}
            value={period}
          />
          <SelectField
            label="Ward"
            onChange={(e) => setWardId(e.currentTarget.value)}
            options={[
              { label: 'All wards', value: '' },
              ...(wards ?? []).map((ward) => ({
                label: `${ward.ward_number} · ${ward.ward_name}`,
                value: ward.id,
              })),
            ]}
            value={wardId}
          />
          <SelectField
            label="Waste category"
            onChange={(e) => setCategoryId(e.currentTarget.value)}
            options={[
              { label: 'All categories', value: '' },
              ...(categories ?? []).map((category) => ({
                label: category.name,
                value: category.id,
              })),
            ]}
            value={categoryId}
          />
          <SelectField
            label="Worker"
            onChange={(e) => setWorkerId(e.currentTarget.value)}
            options={[
              { label: 'All workers', value: '' },
              ...(workers ?? []).map((worker) => ({
                label: `${worker.employee_number} · ${worker.profile.full_name ?? 'Unnamed'}`,
                value: worker.id,
              })),
            ]}
            value={workerId}
          />
          {period === 'custom' && (
            <>
              <TextField
                label="From"
                onChange={(e) => setFrom(e.currentTarget.value)}
                type="date"
                value={from}
              />
              <TextField
                label="To"
                onChange={(e) => setTo(e.currentTarget.value)}
                type="date"
                value={to}
              />
            </>
          )}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button disabled={!data} onClick={() => window.print()} variant="secondary">
            Print report
          </Button>
          <Button
            disabled={!data}
            onClick={() => exportReport(data?.complaintReport ?? [], 'complaint-report')}
            variant="secondary"
          >
            Export complaints CSV
          </Button>
          <Button
            disabled={!data}
            onClick={() =>
              exportReport(data?.collectionReport ?? [], 'collection-report')
            }
            variant="secondary"
          >
            Export collections CSV
          </Button>
          <Button
            disabled={!data}
            onClick={() =>
              exportReport(data?.workerPerformance ?? [], 'worker-performance-report')
            }
            variant="secondary"
          >
            Export workers CSV
          </Button>
          <Button
            disabled={!data}
            onClick={() =>
              exportReport(data?.wardReport ?? [], 'ward-performance-report')
            }
            variant="secondary"
          >
            Export wards CSV
          </Button>
          <Button
            disabled={!data}
            onClick={() => exportReport(data?.categoryReport ?? [], 'category-report')}
            variant="secondary"
          >
            Export categories CSV
          </Button>
        </div>
      </Card>
      {error && <ErrorState description={error} />}
      {loading && (
        <Card aria-busy="true">
          <p className="text-muted py-8 text-center text-sm">
            Calculating analytics from Supabase records…
          </p>
        </Card>
      )}
      {empty && (
        <Card>
          <p className="text-muted py-8 text-center text-sm">
            No records match the selected filters. No statistics are being estimated.
          </p>
        </Card>
      )}
      {data && !loading && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Metric label="Total complaints" value={data.totals.complaints} />
            <Metric label="Pending complaints" value={data.totals.pending} />
            <Metric label="Resolved complaints" value={data.totals.resolved} />
            <Metric
              label="Collection efficiency"
              value={formatPercent(data.totals.collectionEfficiency)}
            />
            <Metric
              label="Avg resolution"
              value={
                data.totals.averageResolutionHours === null
                  ? 'No data'
                  : `${data.totals.averageResolutionHours.toFixed(1)} h`
              }
            />
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <ChartCard title="Monthly complaint trends">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.complaintTrend}>
                  <CartesianGrid stroke="#35453a" strokeDasharray="3 3" />
                  <XAxis dataKey="period" stroke="#a0aca3" />
                  <YAxis allowDecimals={false} stroke="#a0aca3" />
                  <Tooltip />
                  <Legend />
                  <Line dataKey="complaints" stroke="#78d9ff" strokeWidth={2} />
                  <Line dataKey="resolved" stroke="#c4ff4d" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Weekly collection statistics">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.collectionTrend}>
                  <CartesianGrid stroke="#35453a" strokeDasharray="3 3" />
                  <XAxis dataKey="period" stroke="#a0aca3" />
                  <YAxis allowDecimals={false} stroke="#a0aca3" />
                  <Tooltip />
                  <Bar dataKey="collections" fill="#c4ff4d" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Ward-wise waste collection">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={wardChart} layout="vertical">
                  <CartesianGrid stroke="#35453a" strokeDasharray="3 3" />
                  <XAxis type="number" stroke="#a0aca3" />
                  <YAxis dataKey="ward" type="category" width={100} stroke="#a0aca3" />
                  <Tooltip />
                  <Bar dataKey="quantityKg" fill="#78d9ff" />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
            <ChartCard title="Waste category distribution">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.categoryDistribution}
                    dataKey="complaints"
                    nameKey="category"
                    outerRadius={90}
                    label
                  >
                    {data.categoryDistribution.map((entry, index) => (
                      <Cell fill={colors[index % colors.length]} key={entry.category} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </ChartCard>
          </div>
          <Card>
            <h3 className="font-display text-lg font-semibold text-white">
              Worker performance
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[38rem] text-left text-sm">
                <thead className="text-muted border-line border-b text-xs uppercase">
                  <tr>
                    <th className="px-3 py-3">Worker</th>
                    <th className="px-3 py-3">Assigned</th>
                    <th className="px-3 py-3">Completed</th>
                    <th className="px-3 py-3">Efficiency</th>
                    <th className="px-3 py-3">Avg completion</th>
                  </tr>
                </thead>
                <tbody>
                  {data.workerPerformance.map((row) => (
                    <tr className="border-line border-b" key={row.worker}>
                      <td className="text-mist px-3 py-3">{row.worker}</td>
                      <td className="px-3 py-3">{row.assigned}</td>
                      <td className="px-3 py-3">{row.completed}</td>
                      <td className="px-3 py-3">{formatPercent(row.efficiency)}</td>
                      <td className="px-3 py-3">
                        {row.averageCompletionHours === null
                          ? 'No data'
                          : `${row.averageCompletionHours.toFixed(1)} h`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card>
            <h3 className="font-display text-lg font-semibold text-white">
              Complaint report
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[48rem] text-left text-sm">
                <thead className="text-muted border-line border-b text-xs uppercase">
                  <tr>
                    <th className="px-3 py-3">Complaint</th>
                    <th className="px-3 py-3">Status</th>
                    <th className="px-3 py-3">Category</th>
                    <th className="px-3 py-3">Ward</th>
                    <th className="px-3 py-3">Created</th>
                    <th className="px-3 py-3">Resolved</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleReportRows.map((row) => (
                    <tr className="border-line border-b" key={row.complaint}>
                      <td className="px-3 py-3">{row.complaint}</td>
                      <td className="px-3 py-3">{row.status}</td>
                      <td className="px-3 py-3">{row.category}</td>
                      <td className="px-3 py-3">{row.ward}</td>
                      <td className="px-3 py-3">
                        {new Date(row.created).toLocaleDateString()}
                      </td>
                      <td className="px-3 py-3">
                        {row.resolved ? new Date(row.resolved).toLocaleDateString() : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {reportRows.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-muted text-xs">
                    Showing {reportPage * reportPageSize + 1}–
                    {Math.min((reportPage + 1) * reportPageSize, reportRows.length)} of{' '}
                    {reportRows.length}; CSV export contains the full filtered report.
                  </p>
                  <div className="flex gap-2">
                    <Button
                      disabled={reportPage === 0}
                      onClick={() => setReportPage((page) => Math.max(0, page - 1))}
                      size="sm"
                      variant="secondary"
                    >
                      Previous
                    </Button>
                    <Button
                      disabled={(reportPage + 1) * reportPageSize >= reportRows.length}
                      onClick={() => setReportPage((page) => page + 1)}
                      size="sm"
                      variant="secondary"
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
