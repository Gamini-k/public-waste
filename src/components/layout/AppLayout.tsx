import { motion } from 'framer-motion'
import {
  Command,
  BarChart3,
  FileText,
  History,
  MapPinned,
  QrCode,
  ShieldCheck,
  Settings,
  Users,
} from 'lucide-react'
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SignOutButton } from '../auth/SignOutButton.tsx'
import { NotificationBell } from '../common/NotificationBell.tsx'
import { PortalDrawerShell } from '../common/PortalDrawerShell.tsx'
import { WorkspaceControls } from '../common/WorkspaceControls.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { isSuperAdminRole } from '../../types/waste.ts'
import { StatusBadge } from '../ui/StatusBadge.tsx'

const navigation = [
  { to: '/admin/dashboard', label: 'Operations console', icon: ShieldCheck },
]

const administrationNavigation = [
  { section: 'overview', label: 'Overview', icon: ShieldCheck },
  { section: 'qr_entry', label: 'QR Bin Entry', icon: QrCode },
  { section: 'complaints', label: 'Complaints', icon: FileText },
  { section: 'wards', label: 'Ward Management', icon: MapPinned },
  { section: 'users', label: 'Ward Admin Management', icon: Users },
  { section: 'workers', label: 'Workers', icon: Users },
  { section: 'live_map', label: 'GPS & Location Monitoring', icon: MapPinned },
  { section: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { section: 'activity', label: 'Activity Logs', icon: History },
  { section: 'settings', label: 'Settings', icon: Settings },
]

function NavigationLinks({
  onNavigate,
  isSuperAdmin,
}: {
  onNavigate?: () => void
  isSuperAdmin: boolean
}) {
  const location = useLocation()
  const requestedSection =
    location.pathname === '/admin/dashboard'
      ? new URLSearchParams(location.search).get('section')
      : null
  const currentSection =
    requestedSection === 'settings' && !isSuperAdmin ? 'overview' : requestedSection

  return (
    <nav aria-label="Main navigation" className="grid gap-1">
      <p className="text-muted px-3 pt-5 pb-2 text-[0.62rem] font-bold tracking-[0.18em] uppercase">
        Workspace
      </p>
      {navigation.map(({ to, label, icon: Icon }) => (
        <Link
          key={to}
          onClick={onNavigate}
          to={to}
          aria-current={
            location.pathname === to && currentSection === null ? 'page' : undefined
          }
          className={`group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition duration-200 ${
            location.pathname === to && currentSection === null
              ? 'bg-neon/10 text-neon'
              : 'text-mist hover:bg-panel-soft hover:text-ink'
          }`}
        >
          {location.pathname === to && currentSection === null && (
            <motion.span
              aria-hidden="true"
              className="bg-neon absolute inset-y-2 left-0 w-0.5 rounded-full"
              layoutId="active-navigation-indicator"
            />
          )}
          <Icon
            aria-hidden="true"
            className={
              location.pathname === to && currentSection === null
                ? 'text-neon'
                : 'text-muted group-hover:text-mist'
            }
            size={17}
            strokeWidth={1.8}
          />
          {label}
        </Link>
      ))}
      <p className="text-muted px-3 pt-5 pb-2 text-[0.62rem] font-bold tracking-[0.18em] uppercase">
        Administration menu
      </p>
      <div className="grid gap-1">
        {administrationNavigation
          .filter(({ section }) => section !== 'settings' || isSuperAdmin)
          .map(({ section, label, icon: Icon }) => (
            <Link
              key={section}
              to={`/admin/dashboard?section=${section}`}
              aria-current={currentSection === section ? 'page' : undefined}
              className={`group relative flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm font-medium transition duration-200 ${
                currentSection === section
                  ? 'bg-neon/10 text-neon'
                  : 'text-mist hover:bg-panel-soft hover:text-ink'
              }`}
              onClick={onNavigate}
            >
              {currentSection === section && (
                <motion.span
                  aria-hidden="true"
                  className="bg-neon absolute inset-y-2 left-0 w-0.5 rounded-full"
                  layoutId="active-navigation-indicator"
                />
              )}
              <Icon
                aria-hidden="true"
                className={
                  currentSection === section
                    ? 'text-neon'
                    : 'text-muted group-hover:text-mist'
                }
                size={16}
                strokeWidth={1.8}
              />
              {label}
            </Link>
          ))}
      </div>
    </nav>
  )
}

export function AppLayout() {
  const [mobileMenuRoute, setMobileMenuRoute] = useState<string | null>(null)
  const location = useLocation()
  const { session, profile } = useAuth()
  const mobileMenuOpen = mobileMenuRoute === location.pathname
  const roleLabel = profile
    ? isSuperAdminRole(profile.role)
      ? 'Super Admin'
      : profile.role === 'ward_admin'
        ? 'Ward Admin'
        : profile.role
    : 'Role protected'

  return (
    <PortalDrawerShell
      brandSubtitle="Municipal ops"
      brandTo="/admin/dashboard"
      drawerId="mobile-navigation"
      headerActions={
        <>
          <WorkspaceControls />
          {session && <NotificationBell userId={session.user.id} />}
          {session && <SignOutButton />}
          <StatusBadge dot tone="success">
            <span className="hidden sm:inline">{roleLabel}</span>
            <span className="sm:hidden">Active</span>
          </StatusBadge>
        </>
      }
      headerBreadcrumb={
        <p className="text-muted hidden text-[0.68rem] font-medium tracking-[0.16em] uppercase lg:block">
          Public waste management <span className="text-line-bright mx-2">/</span>{' '}
          {roleLabel}
        </p>
      }
      mobileFooter={
        <p className="border-line text-muted mt-auto border-t pt-4 text-xs leading-5">
          Access is restricted by role and ward-level database authorization.
        </p>
      }
      mobileOpen={mobileMenuOpen}
      onCloseMobile={() => setMobileMenuRoute(null)}
      onOpenMobile={() => setMobileMenuRoute(location.pathname)}
      pageFooter={
        <footer className="border-line text-muted mt-12 flex flex-col gap-2 border-t pt-5 text-[0.68rem] sm:flex-row sm:items-center sm:justify-between">
          <p>© CleanCity · Municipal Public Waste Management Platform</p>
        </footer>
      }
      renderNavigation={(onNavigate) => (
        <NavigationLinks
          isSuperAdmin={isSuperAdminRole(profile?.role)}
          onNavigate={onNavigate}
        />
      )}
      sidebarFooter={
        <>
          <div className="border-line bg-abyss rounded-2xl border p-4">
            <div className="flex items-center gap-2">
              <Command aria-hidden="true" className="text-neon" size={15} />
              <span className="text-ink text-xs font-semibold">{roleLabel}</span>
            </div>
          </div>
          <p className="text-muted mt-5 px-1 text-[0.65rem]">
            CLEAN CITY / MUNICIPAL PLATFORM
          </p>
        </>
      }
    />
  )
}
