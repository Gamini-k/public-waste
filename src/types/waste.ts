export type UserRole = 'citizen' | 'worker' | 'admin'

export type WasteReportStatus =
  | 'submitted'
  | 'verified'
  | 'assigned'
  | 'in_progress'
  | 'resolved'
  | 'rejected'
  | 'cancelled'

export interface WasteReportLocation {
  latitude: number
  longitude: number
  address?: string
}

export interface WasteReport {
  id: string
  reporterId: string
  description: string
  location: WasteReportLocation
  status: WasteReportStatus
  createdAt: string
  updatedAt: string
}
