import {
  MapContainer,
  CircleMarker,
  Popup,
  TileLayer,
  useMap,
  useMapEvents,
} from 'react-leaflet'
import type { LatLngExpression } from 'leaflet'
import { useEffect } from 'react'

export interface MapPoint {
  id: string
  latitude: number
  longitude: number
  title: string
  description?: string
  status?: string
  tone?: 'citizen' | 'worker' | 'admin'
}

const attribution = '&copy; OpenStreetMap contributors'
const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

function Viewport({ center }: { center: LatLngExpression }) {
  const map = useMap()
  useEffect(() => {
    map.setView(center)
  }, [center, map])
  return null
}

function MapFrame({
  children,
  center,
  zoom = 13,
}: {
  children: React.ReactNode
  center: LatLngExpression
  zoom?: number
}) {
  return (
    <div className="border-line overflow-hidden rounded-2xl border">
      <MapContainer
        center={center}
        className="h-80 w-full sm:h-[26rem]"
        scrollWheelZoom
        zoom={zoom}
      >
        <TileLayer attribution={attribution} url={tileUrl} />
        <Viewport center={center} />
        {children}
      </MapContainer>
    </div>
  )
}

export function ComplaintLocationMap({ points }: { points: MapPoint[] }) {
  if (!points.length)
    return (
      <p className="text-muted text-sm">
        No authorized complaint coordinates are available.
      </p>
    )
  const firstPoint = points[0]
  if (!firstPoint) return null
  const center: LatLngExpression = [firstPoint.latitude, firstPoint.longitude]
  return (
    <MapFrame center={center}>
      {points.map((point) => (
        <CircleMarker
          center={[point.latitude, point.longitude]}
          key={point.id}
          pathOptions={{
            color:
              point.tone === 'worker'
                ? '#c4ff4d'
                : point.tone === 'admin'
                  ? '#78d9ff'
                  : '#ffcf70',
          }}
          radius={9}
        >
          <Popup>
            <strong>{point.title}</strong>
            {point.status && (
              <>
                <br />
                Status: {point.status}
              </>
            )}
            {point.description && (
              <>
                <br />
                {point.description}
              </>
            )}
          </Popup>
        </CircleMarker>
      ))}
    </MapFrame>
  )
}

function PickerEvents({
  onPick,
}: {
  onPick: (latitude: number, longitude: number) => void
}) {
  useMapEvents({ click: (event) => onPick(event.latlng.lat, event.latlng.lng) })
  return null
}

export function LocationPickerMap({
  latitude,
  longitude,
  onPick,
}: {
  latitude: number | null
  longitude: number | null
  onPick: (latitude: number, longitude: number) => void
}) {
  const center: LatLngExpression =
    latitude !== null && longitude !== null ? [latitude, longitude] : [0, 0]
  return (
    <div>
      <MapFrame center={center} zoom={latitude !== null ? 15 : 2}>
        <PickerEvents onPick={onPick} />
        {latitude !== null && longitude !== null && (
          <CircleMarker
            center={[latitude, longitude]}
            pathOptions={{ color: '#c4ff4d' }}
            radius={10}
          >
            <Popup>Selected complaint location</Popup>
          </CircleMarker>
        )}
      </MapFrame>
      <p className="text-muted mt-2 text-xs">
        Click the map to choose a point. The map never reads your location automatically;
        use the browser permission button when you want current coordinates.
      </p>
    </div>
  )
}
