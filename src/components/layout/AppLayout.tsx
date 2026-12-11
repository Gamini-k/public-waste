import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  ArrowUpRight,
  Command,
  LayoutDashboard,
  Menu,
  Palette,
  Recycle,
  ShieldCheck,
  UsersRound,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { SignOutButton } from '../auth/SignOutButton.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { StatusBadge } from '../ui/StatusBadge.tsx'
import { NotificationBell } from '../common/NotificationBell.tsx'

const navigation = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/citizen', label: 'Citizen portal', icon: UsersRound, end: false },
  { to: '/worker', label: 'Field team', icon: Recycle, end: false },
  { to: '/admin', label: 'City operations', icon: ShieldCheck, end: false },
  { to: '/system', label: 'Design system', icon: Palette, end: false },
]

interface NavigationLinksProps {
  onNavigate?: () => void
}

function NavigationLinks({ onNavigate }: NavigationLinksProps) {
  return (
    <nav aria-label="Main navigation" className="grid gap-1">
      <p className="text-muted px-3 pt-5 pb-2 text-[0.62rem] font-bold tracking-[0.18em] uppercase">
        Workspace
      </p>
      {navigation.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          end={end}
          onClick={onNavigate}
          to={to}
          className={({ isActive }) =>
            `group relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition duration-200 ${
              isActive
                ? 'bg-neon/[0.08] text-neon'
                : 'text-mist hover:bg-white/[0.04] hover:text-white'
            }`
          }
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  aria-hidden="true"
                  className="bg-neon absolute inset-y-2 left-0 w-0.5 rounded-full"
                  layoutId="active-navigation-indicator"
                />
              )}
              <Icon
                aria-hidden="true"
                className={isActive ? 'text-neon' : 'text-muted group-hover:text-mist'}
                size={17}
                strokeWidth={1.8}
              />
              {label}
              {to === '/system' && (
                <span className="border-line-bright text-muted ml-auto rounded-md border px-1.5 py-0.5 text-[0.58rem] tracking-wide">
                  UI
                </span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

function Brand() {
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
          Public systems
        </span>
      </span>
    </Link>
  )
}

export function AppLayout() {
  const [mobileMenuRoute, setMobileMenuRoute] = useState<string | null>(null)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const { session } = useAuth()
  const mobileMenuOpen = mobileMenuRoute === location.pathname

  useEffect(() => {
    if (!mobileMenuOpen) return

    const menuButton = menuButtonRef.current
    const drawer = document.getElementById('mobile-navigation')
    const firstFocusable = drawer?.querySelector<HTMLElement>(
      'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    )
    firstFocusable?.focus()
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMobileMenuRoute(null)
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

    document.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleEscape)
      menuButton?.focus()
    }
  }, [mobileMenuOpen])

  return (
    <div className="bg-void min-h-screen text-white lg:pl-[17rem]">
      <aside className="border-line bg-abyss/95 fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r px-5 py-6 backdrop-blur-xl lg:flex">
        <Brand />
        <NavigationLinks />
        <div className="mt-auto">
          <div className="border-line bg-panel rounded-2xl border p-4">
            <div className="flex items-center gap-2">
              <Command aria-hidden="true" className="text-neon" size={15} />
              <span className="text-xs font-semibold text-white">Operations portal</span>
            </div>
            <p className="text-muted mt-2 text-xs leading-5">
              Management actions are verified by Supabase policies and database workflows.
            </p>
          </div>
          <p className="text-muted mt-5 px-1 text-[0.65rem]">
            CLEAN CITY / DIGITAL INFRASTRUCTURE
          </p>
        </div>
      </aside>

      <header className="border-line/80 bg-void/85 sticky top-0 z-30 border-b px-4 backdrop-blur-xl sm:px-7 lg:px-10">
        <div className="flex min-h-[4.5rem] items-center justify-between gap-4">
          <div className="flex items-center gap-3 lg:hidden">
            <button
              aria-controls="mobile-navigation"
              aria-expanded={mobileMenuOpen}
              aria-label={
                mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
              }
              className="border-line bg-panel text-mist hover:border-line-bright flex size-10 items-center justify-center rounded-xl border transition hover:text-white"
              onClick={() =>
                setMobileMenuRoute(mobileMenuOpen ? null : location.pathname)
              }
              ref={menuButtonRef}
              type="button"
            >
              {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <Brand />
          </div>
          <p className="text-muted hidden text-[0.68rem] font-medium tracking-[0.16em] uppercase lg:block">
            Public waste management <span className="text-line-bright mx-2">/</span>{' '}
            Operations workspace
          </p>
          <div className="ml-auto flex items-center gap-3">
            {session && <NotificationBell userId={session.user.id} />}
            {session && <SignOutButton />}
            <StatusBadge dot tone="success">
              <span className="sm:hidden">Protected</span>
              <span className="hidden sm:inline">Role protected</span>
            </StatusBadge>
            <Link
              aria-label="Open design system"
              className="border-line text-mist hover:border-neon/30 hover:text-neon hidden size-9 items-center justify-center rounded-xl border transition sm:flex"
              to="/system"
            >
              <ArrowUpRight aria-hidden="true" size={16} />
            </Link>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            onClick={() => setMobileMenuRoute(null)}
            role="presentation"
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            <motion.aside
              animate={{ x: 0 }}
              aria-label="Mobile navigation"
              aria-modal="true"
              className="border-line bg-abyss flex h-full w-[min(21rem,88vw)] flex-col border-r p-5 shadow-2xl shadow-black/50"
              exit={{ x: reduceMotion ? 0 : '-100%' }}
              id="mobile-navigation"
              initial={{ x: reduceMotion ? 0 : '-100%' }}
              onClick={(event) => event.stopPropagation()}
              role="dialog"
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
            >
              <div className="flex items-center justify-between">
                <Brand />
                <button
                  aria-label="Close navigation menu"
                  className="border-line text-mist flex size-10 items-center justify-center rounded-xl border hover:text-white"
                  onClick={() => setMobileMenuRoute(null)}
                  type="button"
                >
                  <X size={18} />
                </button>
              </div>
              <NavigationLinks onNavigate={() => setMobileMenuRoute(null)} />
              <p className="border-line text-muted mt-auto border-t pt-4 text-xs leading-5">
                Access is restricted by role and database-level authorization.
              </p>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto flex min-h-[calc(100vh-4.5rem)] max-w-[1440px] flex-col px-4 py-7 sm:px-7 sm:py-9 lg:px-10 lg:py-11">
        <AnimatePresence mode="wait" initial={false}>
          <motion.main
            animate={{ opacity: 1, y: 0 }}
            className="flex-1"
            exit={{ opacity: 0, y: reduceMotion ? 0 : -5 }}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
            key={location.pathname}
            transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.main>
        </AnimatePresence>
        <footer className="border-line text-muted mt-12 flex flex-col gap-2 border-t pt-5 text-[0.68rem] sm:flex-row sm:items-center sm:justify-between">
          <p>© CleanCity · Public waste management interface</p>
          <p>Data access is enforced by Supabase Row Level Security.</p>
        </footer>
      </div>
    </div>
  )
}
