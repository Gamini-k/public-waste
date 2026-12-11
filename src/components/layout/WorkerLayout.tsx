import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ClipboardList, Menu, Recycle, UserRound, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { SignOutButton } from '../auth/SignOutButton.tsx'
import { StatusBadge } from '../ui/StatusBadge.tsx'
import { NotificationBell } from '../common/NotificationBell.tsx'
import { useAuth } from '../../context/useAuth.ts'

const navigation = [
  { to: '/worker/dashboard', label: 'My tasks', icon: ClipboardList },
  { to: '/worker/profile', label: 'My profile', icon: UserRound },
]

function Brand() {
  return (
    <Link
      aria-label="CleanCity worker home"
      className="flex items-center gap-3"
      to="/worker/dashboard"
    >
      <span className="border-neon/20 bg-neon/[0.08] text-neon relative flex size-10 items-center justify-center rounded-xl border">
        <Recycle aria-hidden="true" size={21} strokeWidth={1.8} />
        <span className="bg-neon absolute -right-0.5 -bottom-0.5 size-2 rounded-full shadow-[0_0_10px_#c4ff4d]" />
      </span>
      <span>
        <span className="font-display block text-[1.05rem] font-semibold tracking-tight text-white">
          CleanCity
        </span>
        <span className="text-muted mt-0.5 block text-[0.64rem] tracking-[0.15em] uppercase">
          Field operations
        </span>
      </span>
    </Link>
  )
}

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Worker navigation" className="grid gap-1">
      <p className="text-muted px-3 pt-5 pb-2 text-[0.62rem] font-bold tracking-[0.18em] uppercase">
        Worker workspace
      </p>
      {navigation.map(({ to, label, icon: Icon }) => (
        <NavLink
          end
          key={to}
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
                  layoutId="worker-navigation-indicator"
                />
              )}
              <Icon
                aria-hidden="true"
                className={isActive ? 'text-neon' : 'text-muted'}
                size={17}
              />
              {label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

export function WorkerLayout() {
  const location = useLocation()
  const reduceMotion = useReducedMotion()
  const [mobileOpen, setMobileOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const { session } = useAuth()

  useEffect(() => {
    if (!mobileOpen) return
    const menuButton = menuButtonRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false)
    }
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleEscape)
      menuButton?.focus()
    }
  }, [mobileOpen])

  return (
    <div className="bg-void min-h-screen text-white lg:pl-[17rem]">
      <aside className="border-line bg-abyss/95 fixed inset-y-0 left-0 z-40 hidden w-[17rem] flex-col border-r px-5 py-6 backdrop-blur-xl lg:flex">
        <Brand />
        <Navigation />
        <div className="mt-auto">
          <div className="border-line bg-panel rounded-2xl border p-4">
            <p className="text-xs font-semibold text-white">Authorized field access</p>
            <p className="text-muted mt-2 text-xs leading-5">
              Only your assigned collection tasks are available in this workspace.
            </p>
          </div>
        </div>
      </aside>

      <header className="border-line/80 bg-void/85 sticky top-0 z-30 border-b px-4 backdrop-blur-xl sm:px-7 lg:px-10">
        <div className="flex min-h-[4.5rem] items-center justify-between gap-4">
          <div className="flex items-center gap-3 lg:hidden">
            <button
              aria-controls="worker-mobile-navigation"
              aria-expanded={mobileOpen}
              aria-label={
                mobileOpen ? 'Close worker navigation' : 'Open worker navigation'
              }
              className="border-line bg-panel text-mist flex size-10 items-center justify-center rounded-xl border"
              onClick={() => setMobileOpen((open) => !open)}
              ref={menuButtonRef}
              type="button"
            >
              {mobileOpen ? <X size={19} /> : <Menu size={19} />}
            </button>
            <Brand />
          </div>
          <p className="text-muted hidden text-[0.68rem] font-medium tracking-[0.16em] uppercase lg:block">
            Public waste management <span className="text-line-bright mx-2">/</span> Field
            operations
          </p>
          <div className="ml-auto flex items-center gap-3">
            {session && <NotificationBell userId={session.user.id} />}
            <SignOutButton />
            <StatusBadge dot tone="success">
              <span className="hidden sm:inline">Worker access</span>
              <span className="sm:hidden">Worker</span>
            </StatusBadge>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            animate={{ opacity: 1 }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm lg:hidden"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            onClick={() => setMobileOpen(false)}
          >
            <motion.aside
              animate={{ x: 0 }}
              className="border-line bg-abyss flex h-full w-[min(21rem,88vw)] flex-col border-r p-5 shadow-2xl shadow-black/50"
              exit={{ x: reduceMotion ? 0 : '-100%' }}
              initial={{ x: reduceMotion ? 0 : '-100%' }}
              onClick={(event) => event.stopPropagation()}
              transition={{ duration: reduceMotion ? 0 : 0.24, ease: 'easeOut' }}
            >
              <div className="flex items-center justify-between">
                <Brand />
                <button
                  aria-label="Close worker navigation"
                  className="border-line text-mist flex size-10 items-center justify-center rounded-xl border"
                  onClick={() => setMobileOpen(false)}
                  type="button"
                >
                  <X size={18} />
                </button>
              </div>
              <Navigation onNavigate={() => setMobileOpen(false)} />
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
        <footer className="border-line text-muted mt-12 border-t pt-5 text-[0.68rem]">
          Worker access is restricted by role, task ownership, and Supabase RLS.
        </footer>
      </div>
    </div>
  )
}
