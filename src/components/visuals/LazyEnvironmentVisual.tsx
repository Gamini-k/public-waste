import { Recycle } from 'lucide-react'
import { Suspense, lazy, useRef, useSyncExternalStore } from 'react'
import { useInView } from 'framer-motion'

const EnvironmentCanvas = lazy(() => import('./EnvironmentCanvas.tsx'))
const desktopMotionQuery =
  '(min-width: 768px) and (prefers-reduced-motion: no-preference)'

function subscribeToDesktopMotion(callback: () => void) {
  const mediaQuery = window.matchMedia(desktopMotionQuery)
  mediaQuery.addEventListener('change', callback)
  return () => mediaQuery.removeEventListener('change', callback)
}

function getDesktopMotionSnapshot() {
  return window.matchMedia(desktopMotionQuery).matches
}

function VisualFallback() {
  return (
    <div aria-hidden="true" className="absolute inset-0 grid place-items-center">
      <div className="relative flex aspect-square w-[min(100%,26rem)] items-center justify-center rounded-full bg-[radial-gradient(circle_at_45%_45%,rgba(196,255,77,0.12),rgba(7,10,8,0)_67%)]">
        <div className="border-neon/10 absolute inset-[15%] rounded-full border" />
        <div className="border-emerald/25 absolute inset-[25%] rounded-full border" />
        <div className="border-neon/15 bg-emerald/10 text-neon/80 shadow-glow flex size-32 items-center justify-center rounded-full border">
          <Recycle aria-hidden="true" size={54} strokeWidth={1.3} />
        </div>
      </div>
    </div>
  )
}

export function LazyEnvironmentVisual() {
  const containerRef = useRef<HTMLDivElement>(null)
  const isInView = useInView(containerRef, { margin: '180px' })
  const canRenderScene = useSyncExternalStore(
    subscribeToDesktopMotion,
    getDesktopMotionSnapshot,
    () => false,
  )

  return (
    <div
      aria-hidden="true"
      className="relative aspect-square w-full max-w-[34rem] overflow-hidden"
      ref={containerRef}
    >
      <VisualFallback />
      {isInView && canRenderScene && (
        <div className="absolute inset-0">
          <Suspense fallback={null}>
            <EnvironmentCanvas />
          </Suspense>
        </div>
      )}
    </div>
  )
}
