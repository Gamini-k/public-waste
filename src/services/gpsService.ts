import {
  isSecureOriginHostname,
  mapGeolocationErrorMessage,
  type GpsPermissionState,
} from '../utils/gpsRules.ts'

export {
  getExternalNavigationUrls,
  reverseGeocodeCoordinates,
} from '../integrations/osm/nominatim.ts'
export {
  assessGpsAccuracy,
  formatDistance,
  haversineDistanceMeters,
  isValidCoordinates,
  shouldPublishWorkerLocationUpdate,
  type GpsCoordinateSample,
  type GpsPermissionState,
  type WorkerPublishDecision,
} from '../utils/gpsRules.ts'

export interface DeviceGpsPosition {
  latitude: number
  longitude: number
  accuracyMeters: number
  heading: number | null
  speedMps: number | null
  timestamp: string
  timestampMs: number
}

const activeWatchIds = new Set<number>()
const workerTrackingStoppers = new Set<() => Promise<void> | void>()

export function registerWorkerTrackingStopper(
  stopper: () => Promise<void> | void,
): () => void {
  workerTrackingStoppers.add(stopper)
  return () => {
    workerTrackingStoppers.delete(stopper)
  }
}

export async function stopActiveWorkerLocationTracking(): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    for (const watchId of activeWatchIds) {
      navigator.geolocation.clearWatch(watchId)
    }
  }
  activeWatchIds.clear()

  const stoppers = Array.from(workerTrackingStoppers)
  await Promise.allSettled(stoppers.map((fn) => Promise.resolve(fn())))
}

export function isSecureLocationOrigin(): boolean {
  if (typeof window === 'undefined') return true
  return isSecureOriginHostname(window.isSecureContext, window.location.hostname)
}

export function isGeolocationSupported(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator
}

export async function getLocationPermissionState(): Promise<GpsPermissionState> {
  if (!isGeolocationSupported()) {
    return 'unsupported'
  }
  if (!navigator.permissions?.query) {
    return 'prompt'
  }
  try {
    const status = await navigator.permissions.query({ name: 'geolocation' })
    return status.state
  } catch {
    return 'prompt'
  }
}

export function subscribeLocationPermissionChanges(
  onChange: (state: GpsPermissionState) => void,
): () => void {
  if (!isGeolocationSupported() || !navigator.permissions?.query) {
    return () => {}
  }
  let cancelled = false
  let cleanup: (() => void) | undefined

  void navigator.permissions
    .query({ name: 'geolocation' })
    .then((status) => {
      if (cancelled) return
      onChange(status.state)
      const handler = () => onChange(status.state)
      status.addEventListener('change', handler)
      cleanup = () => status.removeEventListener('change', handler)
    })
    .catch(() => {
      // Permissions API unsupported or blocked in this browser
    })

  return () => {
    cancelled = true
    cleanup?.()
  }
}

function mapGeolocationError(error: GeolocationPositionError): Error {
  return new Error(
    mapGeolocationErrorMessage({
      code: error.code,
      secureOrigin: isSecureLocationOrigin(),
    }),
  )
}

function toDeviceGpsPosition(position: GeolocationPosition): DeviceGpsPosition {
  const tsMs =
    typeof position.timestamp === 'number' && Number.isFinite(position.timestamp)
      ? position.timestamp
      : Date.now()
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    accuracyMeters: Math.round(position.coords.accuracy),
    heading:
      typeof position.coords.heading === 'number' &&
      !Number.isNaN(position.coords.heading)
        ? position.coords.heading
        : null,
    speedMps:
      typeof position.coords.speed === 'number' && !Number.isNaN(position.coords.speed)
        ? position.coords.speed
        : null,
    timestamp: new Date(tsMs).toISOString(),
    timestampMs: tsMs,
  }
}

const preciseGpsTargetMeters = 100
const maximumReportGpsAccuracyMeters = 1000
const preciseGpsWaitMs = 15000

function waitForBestDevicePosition(
  initial: GeolocationPosition,
): Promise<GeolocationPosition> {
  if (initial.coords.accuracy <= preciseGpsTargetMeters) {
    return Promise.resolve(initial)
  }

  return new Promise((resolve) => {
    let best = initial
    let watchId: number | null = null
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    let finished = false

    const finish = () => {
      if (finished) return
      finished = true
      if (timeoutId !== undefined) clearTimeout(timeoutId)
      if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId)
        activeWatchIds.delete(watchId)
      }
      resolve(best)
    }

    timeoutId = setTimeout(finish, preciseGpsWaitMs)
    try {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (position.coords.accuracy < best.coords.accuracy) best = position
          if (best.coords.accuracy <= preciseGpsTargetMeters) finish()
        },
        finish,
        { enableHighAccuracy: true, timeout: preciseGpsWaitMs, maximumAge: 0 },
      )
      activeWatchIds.add(watchId)
    } catch {
      finish()
    }
  })
}

export function getCurrentDevicePosition(): Promise<DeviceGpsPosition> {
  if (!isGeolocationSupported()) {
    return Promise.reject(new Error('Geolocation is not supported in this browser.'))
  }
  if (!isSecureLocationOrigin()) {
    return Promise.reject(
      new Error(
        'Device GPS requires an HTTPS connection on mobile devices. Use HTTPS or localhost.',
      ),
    )
  }

  const requestPosition = (options: PositionOptions): Promise<GeolocationPosition> =>
    new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(resolve, reject, options)
    })

  return requestPosition({ enableHighAccuracy: true, timeout: 12000, maximumAge: 0 })
    .catch(async (error: GeolocationPositionError) => {
      // Some desktop location providers cannot obtain an initial high-accuracy fix.
      if (error.code !== 2 && error.code !== 3) throw mapGeolocationError(error)
      try {
        return await requestPosition({
          enableHighAccuracy: false,
          timeout: 20000,
          maximumAge: 60000,
        })
      } catch (fallbackError) {
        if (
          typeof fallbackError === 'object' &&
          fallbackError !== null &&
          'code' in fallbackError &&
          typeof fallbackError.code === 'number'
        ) {
          throw mapGeolocationError(fallbackError as GeolocationPositionError)
        }
        throw fallbackError
      }
    })
    .then(waitForBestDevicePosition)
    .then((position) => {
      const devicePosition = toDeviceGpsPosition(position)
      if (devicePosition.accuracyMeters > maximumReportGpsAccuracyMeters) {
        throw new Error(
          'The browser could only estimate your location to +/-' +
            devicePosition.accuracyMeters +
            ' m. Enable Windows Location and precise location in Edge, then retry, or use a map pin.',
        )
      }
      return devicePosition
    })
}
export function startConsentLocationWatch(
  onPosition: (position: DeviceGpsPosition) => void,
  onError: (error: Error) => void,
): () => void {
  if (!isGeolocationSupported()) {
    onError(new Error('Geolocation is not supported in this browser.'))
    return () => {}
  }
  if (!isSecureLocationOrigin()) {
    onError(
      new Error(
        'Live GPS sharing requires an HTTPS connection on mobile devices. Use HTTPS or localhost.',
      ),
    )
    return () => {}
  }

  let closed = false
  const watchId = navigator.geolocation.watchPosition(
    (position) => {
      if (!closed) onPosition(toDeviceGpsPosition(position))
    },
    (error) => {
      if (!closed) onError(mapGeolocationError(error))
    },
    {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 3000,
    },
  )
  activeWatchIds.add(watchId)

  return () => {
    if (closed) return
    closed = true
    activeWatchIds.delete(watchId)
    navigator.geolocation.clearWatch(watchId)
  }
}
