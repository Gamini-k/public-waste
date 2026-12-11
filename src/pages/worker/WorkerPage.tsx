import { WorkerTaskManagement } from '../../components/dashboard/worker/WorkerTaskManagement.tsx'
import { useAuth } from '../../context/useAuth.ts'
import { LoadingState } from '../../components/ui/Spinner.tsx'

export function WorkerPage() {
  const { profile } = useAuth()
  if (!profile) return <LoadingState label="Loading your worker account" />

  return <WorkerTaskManagement userId={profile.id} />
}
