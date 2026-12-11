import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Bell,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  Menu,
  Plus,
  Recycle,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { SignOutButton } from '../../components/auth/SignOutButton.tsx'
import { Button } from '../../components/ui/Button.tsx'
import { ErrorState } from '../../components/ui/ErrorState.tsx'
import { LoadingState } from '../../components/ui/Spinner.tsx'
import { Notification } from '../../components/ui/Notification.tsx'
import { PageHeader } from '../../components/ui/PageHeader.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import {
  getCitizenDashboardSummary,
  type ComplaintRecord,
  type DashboardSummary,
} from '../../services/citizenService.ts'
import { CitizenComplaintDetails } from '../../components/dashboard/citizen/CitizenComplaintDetails.tsx'
import { CitizenComplaints } from '../../components/dashboard/citizen/CitizenComplaints.tsx'
import { CitizenFeedback } from '../../components/dashboard/citizen/CitizenFeedback.tsx'
import { CitizenNotifications } from '../../components/dashboard/citizen/CitizenNotifications.tsx'
import { CitizenOverview } from '../../components/dashboard/citizen/CitizenOverview.tsx'
import { CitizenProfile } from '../../components/dashboard/citizen/CitizenProfile.tsx'
import { CitizenReportForm } from '../../components/dashboard/citizen/CitizenReportForm.tsx'
import { CitizenSchedules } from '../../components/dashboard/citizen/CitizenSchedules.tsx'

type CitizenSection =
  | 'overview'
  | 'report'
  | 'complaints'
  | 'details'
  | 'schedules'
  | 'feedback'
  | 'notifications'
  | 'profile'

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'report', label: 'Report waste', icon: Plus },
  { id: 'complaints', label: 'My complaints', icon: ClipboardList },
  { id: 'schedules', label: 'Collection schedules', icon: CalendarDays },
  { id: 'feedback', label: 'Feedback', icon: UsersRound },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My profile', icon: UserRound },
] as const

const sectionInfo: Record<
  Exclude<CitizenSection, 'details'>,
  { title: string; description: string }
> = {
  overview: {
    title: 'Overview',
    description: 'Your reports, service updates, and community collection information.',
  },
  report: {
    title: 'Report waste',
    description: 'Share accurate details so the right collection team can respond.',
  },
  complaints: {
    title: 'My complaints',
    description:
      'Search your reports and follow their progress from submission to resolution.',
  },
  schedules: {
    title: 'Collection schedules',
    description: 'Upcoming published collection schedules by ward and waste category.',
  },
  feedback: {
    title: 'Your feedback',
    description: 'Rate resolved complaints and help improve local collection services.',
  },
  notifications: {
    title: 'Notifications',
    description: 'Updates about your complaints and local services.',
  },
  profile: {
    title: 'My profile',
    description: 'Manage the contact details associated with your citizen account.',
  },
}

interface SummaryState {
  key: string
  summary: DashboardSummary | null
  error: string | null
}

export function CitizenPage() {
  const { session, profile, refreshProfile } = useAuth()
  const reduceMotion = useReducedMotion()
  const userId = session?.user.id
  const [section, setSection] = useState<CitizenSection>('overview')
  const [selectedComplaintId, setSelectedComplaintId] = useState<string | null>(null)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [summaryRevision, setSummaryRevision] = useState(0)
  const [summaryState, setSummaryState] = useState<SummaryState | null>(null)
  const [unreadOverride, setUnreadOverride] = useState<number | null>(null)
  const [toast, setToast] = useState<{
    tone: 'success' | 'error'
    title: string
    message: string
  } | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const profileButtonRef = useRef<HTMLButtonElement>(null)
  const summaryKey = `${userId ?? 'no-user'}:${summaryRevision}`

  useEffect(() => {
    if (!userId) return
    let active = true
    void getCitizenDashboardSummary(userId)
      .then((summary) => {
        if (active) setSummaryState({ key: summaryKey, summary, error: null })
      })
      .catch((error: unknown) => {
        if (active) {
          setSummaryState({
            key: summaryKey,
            summary: null,
            error: getFriendlyAuthError(error),
          })
        }
      })
    return () => {
      active = false
    }
  }, [summaryKey, userId])

  useEffect(() => {
    if (!profileMenuOpen) return
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false)
        profileButtonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [profileMenuOpen])

  useEffect(() => {
    if (!mobileMenuOpen) return

    const menuButton = menuButtonRef.current
    const drawer = document.getElementById('citizen-mobile-navigation')
    const firstFocusable = drawer?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )
    firstFocusable?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false)
        return
      }
      if (event.key !== 'Tab' || !drawer) return

      const focusableElements = drawer.querySelectorAll<HTMLElement>(
        'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
      )
      const firstElement = focusableElements.item(0)
      const lastElement = focusableElements.item(focusableElements.length - 1)
      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault()
        lastElement?.focus()
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault()
        firstElement?.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      menuButton?.focus()
    }
  }, [mobileMenuOpen])

  const summary = summaryState?.key === summaryKey ? summaryState.summary : null
  const summaryError = summaryState?.key === summaryKey ? summaryState.error : null
  const summaryLoading = summaryState?.key !== summaryKey
  const unreadCount = unreadOverride ?? summary?.unreadNotifications ?? 0
  const currentSection =
    section === 'details'
      ? {
          title: 'Complaint details',
          description:
            'Review the report, status history, and authorized resolution information.',
        }
      : sectionInfo[section]

  const selectSection = useCallback((nextSection: CitizenSection) => {
    setSection(nextSection)
    setMobileMenuOpen(false)
    setProfileMenuOpen(false)
  }, [])

  const openComplaint = useCallback((complaintId: string) => {
    setSelectedComplaintId(complaintId)
    setSection('details')
  }, [])

  const handleComplaintSubmitted = useCallback(
    (complaint: ComplaintRecord, imageWarnings: string[]) => {
      setSelectedComplaintId(complaint.id)
      setSection('details')
      setUnreadOverride(null)
      setSummaryRevision((revision) => revision + 1)
      setToast(
        imageWarnings.length
          ? {
              tone: 'error',
              title: `${complaint.complaint_number} submitted`,
              message: `Your complaint is saved, but ${imageWarnings.join(' ')}`,
            }
          : {
              tone: 'success',
              title: 'Complaint submitted',
              message: `${complaint.complaint_number} is now in your complaint history.`,
            },
      )
    },
    [],
  )

  const handleProfileSaved = useCallback(() => {
    setToast({
      tone: 'success',
      title: 'Profile updated',
      message: 'Your contact information has been saved.',
    })
  }, [])

  const handleUnreadCountChange = useCallback((count: number) => {
    setUnreadOverride(count)
  }, [])

  const openFeedback = useCallback(() => selectSection('feedback'), [selectSection])

  const profileInitials = useMemo(() => {
    const name = profile?.full_name?.trim()
    if (!name) return 'C'
    return name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('')
  }, [profile?.full_name])

  if (!session || !profile || !userId) {
    return <LoadingState label="Loading your citizen account" />
  }

  const activeSection = section === 'details' ? 'complaints' : section

  return (
    <div className="bg-void min-h-screen text-white lg:pl-[17rem]">
      <aside className="border-line bg-abyss/95 fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r px-5 py-6 backdrop-blur-xl lg:flex">
        <CitizenBrand />
        <CitizenNavigation
          activeSection={activeSection}
          notificationCount={unreadCount}
          onSelect={selectSection}
        />
        <div className="border-line bg-panel mt-auto rounded-2xl border p-4">
          <div className="flex items-center gap-2">
            <Recycle aria-hidden="true" className="text-neon" size={16} />
            <span className="text-xs font-semibold text-white">Community impact</span>
          </div>
          <p className="text-muted mt-2 text-xs leading-5">
            Every verified report helps city teams understand where service is needed.
          </p>
        </div>
      </aside>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            onClick={() => setMobileMenuOpen(false)}
            role="presentation"
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <motion.aside
              animate={{ x: 0 }}
              aria-label="Citizen navigation"
              aria-modal="true"
              className="border-line bg-abyss flex h-full w-[min(21rem,88vw)] flex-col border-r p-5 shadow-2xl shadow-black/50"
              exit={{ x: reduceMotion ? 0 : '-100%' }}
              id="citizen-mobile-navigation"
              initial={{ x: reduceMotion ? 0 : '-100%' }}
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
            >
              <div className="flex items-center justify-between">
                <CitizenBrand />
                <button
                  aria-label="Close navigation menu"
                  className="border-line text-mist flex size-10 items-center justify-center rounded-xl border hover:text-white"
                  onClick={() => setMobileMenuOpen(false)}
                  type="button"
                >
                  <X aria-hidden="true" size={18} />
                </button>
              </div>
              <CitizenNavigation
                activeSection={activeSection}
                notificationCount={unreadCount}
                onSelect={selectSection}
              />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <header className="border-line/80 bg-void/85 sticky top-0 z-30 border-b px-4 backdrop-blur-xl sm:px-7 lg:px-10">
        <div className="flex min-h-[4.5rem] items-center gap-3">
          <button
            aria-controls="citizen-mobile-navigation"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="border-line bg-panel text-mist flex size-10 items-center justify-center rounded-xl border transition hover:text-white lg:hidden"
            onClick={() => setMobileMenuOpen((open) => !open)}
            ref={menuButtonRef}
            type="button"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-muted hidden text-[0.63rem] font-semibold tracking-[0.16em] uppercase sm:block">
              Citizen workspace
            </p>
            <p className="font-display truncate text-base font-semibold text-white sm:mt-0.5 sm:text-lg">
              {currentSection.title}
            </p>
          </div>
          <button
            aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`}
            className="border-line bg-panel text-mist hover:border-neon/30 hover:text-neon relative flex size-10 items-center justify-center rounded-xl border transition"
            onClick={() => selectSection('notifications')}
            type="button"
          >
            <Bell aria-hidden="true" size={18} />
            {unreadCount > 0 && (
              <span className="bg-neon text-abyss absolute -top-1 -right-1 flex min-w-5 items-center justify-center rounded-full px-1 text-[0.62rem] font-bold">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
          <div className="relative">
            <button
              aria-expanded={profileMenuOpen}
              aria-haspopup="dialog"
              aria-label="Open profile menu"
              aria-controls="citizen-profile-menu"
              className="border-line bg-panel hover:border-neon/30 text-neon flex size-10 items-center justify-center rounded-full border text-xs font-semibold transition"
              onClick={() => setProfileMenuOpen((open) => !open)}
              ref={profileButtonRef}
              type="button"
            >
              {profileInitials}
            </button>
            {profileMenuOpen && (
              <div
                aria-label="Profile actions"
                className="border-line bg-panel absolute top-12 right-0 z-50 grid w-64 gap-3 rounded-2xl border p-4 shadow-xl shadow-black/40"
                id="citizen-profile-menu"
                role="dialog"
              >
                <div className="min-w-0">
                  <p className="text-muted text-[0.62rem] font-semibold tracking-wide uppercase">
                    Signed in as
                  </p>
                  <p className="mt-1 truncate text-sm font-semibold text-white">
                    {profile.full_name ?? 'Citizen'}
                  </p>
                  <p className="text-muted mt-1 truncate text-xs">{profile.email}</p>
                </div>
                <Button
                  onClick={() => selectSection('profile')}
                  size="sm"
                  variant="secondary"
                >
                  Manage profile
                </Button>
                <SignOutButton />
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-7 sm:py-8 lg:px-10 lg:py-9">
        <div className="mb-6">
          <PageHeader
            description={currentSection.description}
            eyebrow="PUBLIC WASTE MANAGEMENT"
            title={currentSection.title}
          />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -5 }}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            key={section}
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          >
            {section === 'overview' &&
              (summaryError ? (
                <ErrorState
                  description={summaryError}
                  onRetry={() => {
                    setUnreadOverride(null)
                    setSummaryRevision((revision) => revision + 1)
                  }}
                />
              ) : summaryLoading || !summary ? (
                <LoadingState label="Loading your dashboard totals" />
              ) : (
                <CitizenOverview
                  onOpenComplaint={openComplaint}
                  onReport={() => selectSection('report')}
                  onViewComplaints={() => selectSection('complaints')}
                  summary={{ ...summary, unreadNotifications: unreadCount }}
                />
              ))}
            {section === 'report' && (
              <CitizenReportForm
                onEditProfile={() => selectSection('profile')}
                onSubmitted={handleComplaintSubmitted}
                profile={profile}
                userId={userId}
              />
            )}
            {section === 'complaints' && (
              <CitizenComplaints onOpenComplaint={openComplaint} userId={userId} />
            )}
            {section === 'details' &&
              (selectedComplaintId ? (
                <CitizenComplaintDetails
                  complaintId={selectedComplaintId}
                  onBack={() => selectSection('complaints')}
                  onGiveFeedback={openFeedback}
                  userId={userId}
                />
              ) : (
                <ErrorState
                  description="Choose a complaint from your history to view its details."
                  onRetry={() => selectSection('complaints')}
                />
              ))}
            {section === 'schedules' && <CitizenSchedules />}
            {section === 'feedback' && (
              <CitizenFeedback onOpenComplaint={openComplaint} userId={userId} />
            )}
            {section === 'notifications' && (
              <CitizenNotifications
                onUnreadCountChange={handleUnreadCountChange}
                userId={userId}
              />
            )}
            {section === 'profile' && (
              <CitizenProfile
                onSaved={handleProfileSaved}
                profile={profile}
                refreshProfile={refreshProfile}
                userId={userId}
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="border-line text-muted border-t px-4 py-5 text-center text-xs sm:px-7">
        <Link className="hover:text-neon" to="/">
          CleanCity
        </Link>{' '}
        · Public waste management
      </footer>
      <Notification
        message={toast?.message ?? ''}
        onDismiss={() => setToast(null)}
        open={toast !== null}
        title={toast?.title ?? ''}
        tone={toast?.tone ?? 'success'}
      />
    </div>
  )
}

function CitizenBrand() {
  return (
    <Link aria-label="CleanCity home" className="flex items-center gap-3" to="/">
      <span className="border-neon/20 bg-neon/[0.08] text-neon relative flex size-10 items-center justify-center rounded-xl border">
        <Recycle aria-hidden="true" size={21} strokeWidth={1.8} />
        <span className="bg-neon absolute -right-0.5 -bottom-0.5 size-2 rounded-full shadow-[0_0_10px_#c4ff4d]" />
      </span>
      <span>
        <span className="font-display block text-[1.05rem] font-semibold tracking-tight text-white">
          CleanCity
        </span>
        <span className="text-muted mt-0.5 block text-[0.64rem] tracking-[0.15em] uppercase">
          Citizen services
        </span>
      </span>
    </Link>
  )
}

function CitizenNavigation({
  activeSection,
  notificationCount,
  onSelect,
}: {
  activeSection: CitizenSection
  notificationCount: number
  onSelect: (section: CitizenSection) => void
}) {
  return (
    <nav aria-label="Citizen dashboard" className="mt-6 grid gap-1">
      <p className="text-muted px-3 pt-2 pb-2 text-[0.62rem] font-bold tracking-[0.18em] uppercase">
        My services
      </p>
      {navigation.map(({ id, label, icon: Icon }) => (
        <button
          aria-current={activeSection === id ? 'page' : undefined}
          className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-left text-sm font-medium transition ${
            activeSection === id
              ? 'bg-neon/[0.08] text-neon'
              : 'text-mist hover:bg-white/[0.04] hover:text-white'
          }`}
          key={id}
          onClick={() => onSelect(id)}
          type="button"
        >
          {activeSection === id && (
            <motion.span
              aria-hidden="true"
              className="bg-neon absolute inset-y-2 left-0 w-0.5 rounded-full"
              layoutId="citizen-active-navigation"
            />
          )}
          <Icon
            aria-hidden="true"
            className={
              activeSection === id ? 'text-neon' : 'text-muted group-hover:text-mist'
            }
            size={17}
            strokeWidth={1.8}
          />
          {label}
          {id === 'notifications' && notificationCount > 0 && (
            <span className="bg-neon/10 text-neon ml-auto rounded-full px-2 py-0.5 text-[0.62rem] font-semibold">
              {notificationCount > 99 ? '99+' : notificationCount}
            </span>
          )}
        </button>
      ))}
    </nav>
  )
}
