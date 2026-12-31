import { AdminControlPanel } from '../../components/dashboard/admin/AdminControlPanel.tsx'
import { useLocation } from 'react-router-dom'

export function AdminPage() {
  const location = useLocation()
  return <AdminControlPanel key={location.search} />
}
