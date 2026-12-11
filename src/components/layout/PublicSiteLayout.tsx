import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Menu, Recycle, Sprout, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { SignOutButton } from '../auth/SignOutButton.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { getDashboardPath } from '../../services/authService.ts'
import { ButtonLink } from '../ui/ButtonLink.tsx'

const pageLinks = [
  { href: '#home', label: 'Home' },
  { href: '#about', label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#how-it-works', label: 'How it works' },
  { href: '#impact', label: 'Impact' },
  { href: '#contact', label: 'Contact' },
]

function Brand() {
  return (
    <Link aria-label="CleanCity home" className="flex shrink-0 items-center gap-3" to="/">
      <span className="border-neon/20 bg-neon/[0.08] text-neon relative flex size-10 items-center justify-center rounded-xl border">
        <Recycle aria-hidden="true" size={21} strokeWidth={1.8} />
        <span className="bg-neon absolute -right-0.5 -bottom-0.5 size-2 rounded-full shadow-[0_0_10px_#c4ff4d]" />
      </span>
      <span>
        <span className="font-display block text-base font-semibold tracking-tight text-white">
          CleanCity
        </span>
        <span className="text-muted mt-0.5 block text-[0.6rem] tracking-[0.16em] uppercase">
          Public systems
        </span>
      </span>
    </Link>
  )
}

function PublicNavigation() {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const reduceMotion = useReducedMotion()
  const { pathname } = useLocation()
  const { session, profile } = useAuth()

  useEffect(() => {
    if (!menuOpen) return

    const menuButton = menuButtonRef.current
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setMenuOpen(false)
    }

    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('keydown', handleEscape)
      menuButton?.focus()
    }
  }, [menuOpen])

  function closeMenu() {
    setMenuOpen(false)
    window.requestAnimationFrame(() => menuButtonRef.current?.focus())
  }

  return (
    <header className="border-line/80 bg-void/90 sticky top-0 z-50 border-b backdrop-blur-xl">
      <div className="mx-auto flex min-h-[4.75rem] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
        <Brand />

        <nav aria-label="Main navigation" className="hidden items-center gap-1 xl:flex">
          {pageLinks.map(({ href, label }) => (
            <a
              className="text-mist rounded-lg px-2.5 py-2 text-[0.77rem] font-medium transition hover:bg-white/[0.04] hover:text-white"
              href={pathname === '/' ? href : `/${href}`}
              key={href}
            >
              {label}
            </a>
          ))}
        </nav>

        <div className="ml-auto hidden items-center gap-2 xl:flex">
          {session ? (
            <>
              <ButtonLink
                className="px-3"
                size="sm"
                to={profile ? getDashboardPath(profile.role) : '/login'}
                variant="ghost"
              >
                Dashboard
              </ButtonLink>
              <SignOutButton />
            </>
          ) : (
            <>
              <ButtonLink className="px-3" size="sm" to="/login" variant="ghost">
                Login
              </ButtonLink>
              <ButtonLink
                size="sm"
                to="/register"
                trailingIcon={<ArrowUpRight aria-hidden="true" size={14} />}
              >
                Register
              </ButtonLink>
            </>
          )}
        </div>

        <div className="ml-auto flex items-center gap-2 xl:hidden">
          <ButtonLink
            className="min-h-9 px-3"
            onClick={closeMenu}
            size="sm"
            to={
              session
                ? profile
                  ? getDashboardPath(profile.role)
                  : '/login'
                : '/register'
            }
          >
            {session ? 'Dashboard' : 'Register'}
          </ButtonLink>
          <button
            aria-controls="mobile-public-navigation"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="border-line bg-panel text-mist hover:border-line-bright flex size-10 items-center justify-center rounded-xl border transition hover:text-white"
            onClick={() => setMenuOpen((isOpen) => !isOpen)}
            ref={menuButtonRef}
            type="button"
          >
            {menuOpen ? (
              <X aria-hidden="true" size={18} />
            ) : (
              <Menu aria-hidden="true" size={18} />
            )}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {menuOpen && (
          <motion.div
            animate={{ opacity: 1, height: 'auto' }}
            className="border-line bg-abyss overflow-hidden border-t xl:hidden"
            exit={{ opacity: 0, height: 0 }}
            initial={{ opacity: 0, height: 0 }}
            id="mobile-public-navigation"
            transition={{ duration: reduceMotion ? 0 : 0.2, ease: 'easeOut' }}
          >
            <nav
              aria-label="Mobile navigation"
              className="mx-auto grid max-w-3xl gap-1 px-4 py-4"
            >
              {pageLinks.map(({ href, label }) => (
                <a
                  className="text-mist min-h-11 rounded-lg px-3 py-3 text-sm font-medium transition hover:bg-white/[0.04] hover:text-white"
                  href={pathname === '/' ? href : `/${href}`}
                  key={href}
                  onClick={closeMenu}
                >
                  {label}
                </a>
              ))}
              {session ? (
                <SignOutButton onSignedOut={closeMenu} />
              ) : (
                <Link
                  className="text-mist min-h-11 rounded-lg px-3 py-3 text-sm font-medium transition hover:bg-white/[0.04] hover:text-white"
                  onClick={closeMenu}
                  to="/login"
                >
                  Login
                </Link>
              )}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}

function PublicFooter() {
  const { pathname } = useLocation()

  return (
    <footer className="border-line bg-abyss border-t">
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-7 sm:py-12 lg:px-10">
        <div className="grid gap-10 md:grid-cols-[1.2fr_0.8fr]">
          <div className="max-w-md">
            <Brand />
            <p className="text-mist mt-4 text-sm leading-6">
              A digital foundation for cleaner communities and more responsible,
              sustainable cities. Built to grow with the people it serves.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            <div>
              <h2 className="text-xs font-semibold tracking-[0.14em] text-white uppercase">
                Explore
              </h2>
              <div className="mt-4 grid gap-3">
                {pageLinks.slice(1).map(({ href, label }) => (
                  <a
                    className="text-muted hover:text-neon w-fit text-sm transition"
                    href={pathname === '/' ? href : `/${href}`}
                    key={href}
                  >
                    {label}
                  </a>
                ))}
              </div>
            </div>
            <div>
              <h2 className="text-xs font-semibold tracking-[0.14em] text-white uppercase">
                Community
              </h2>
              <div className="mt-4 grid gap-3">
                <Link
                  className="text-muted hover:text-neon w-fit text-sm transition"
                  to="/report"
                >
                  Report waste
                </Link>
                <Link
                  className="text-muted hover:text-neon w-fit text-sm transition"
                  to="/login"
                >
                  Login
                </Link>
                <Link
                  className="text-muted hover:text-neon w-fit text-sm transition"
                  to="/register"
                >
                  Register
                </Link>
              </div>
            </div>
            <div>
              <h2 className="text-xs font-semibold tracking-[0.14em] text-white uppercase">
                Legal
              </h2>
              <div className="mt-4 grid gap-3">
                <Link
                  className="text-muted hover:text-neon w-fit text-sm transition"
                  to="/privacy"
                >
                  Privacy
                </Link>
                <Link
                  className="text-muted hover:text-neon w-fit text-sm transition"
                  to="/terms"
                >
                  Terms
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="border-line text-muted mt-10 flex flex-col gap-3 border-t pt-5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} CleanCity. Public service concept preview.</p>
          <p className="inline-flex items-center gap-1.5">
            <Sprout aria-hidden="true" className="text-neon" size={14} />
            Designed for a lighter footprint.
          </p>
        </div>
      </div>
    </footer>
  )
}

export function PublicSiteLayout() {
  return (
    <div className="bg-void min-h-screen text-white">
      <PublicNavigation />
      <Outlet />
      <PublicFooter />
    </div>
  )
}
