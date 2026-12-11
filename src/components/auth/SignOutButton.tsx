import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { getFriendlyAuthError } from '../../services/authErrors.ts'
import { signOut } from '../../services/authService.ts'
import { Button } from '../ui/Button.tsx'

interface SignOutButtonProps {
  onSignedOut?: () => void
}

export function SignOutButton({ onSignedOut }: SignOutButtonProps) {
  const [isSigningOut, setIsSigningOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const navigate = useNavigate()

  async function handleSignOut() {
    setError(null)
    setIsSigningOut(true)
    try {
      await signOut()
      onSignedOut?.()
      navigate('/', { replace: true })
    } catch (signOutError) {
      setError(getFriendlyAuthError(signOutError))
    } finally {
      setIsSigningOut(false)
    }
  }

  return (
    <div className="grid justify-items-end gap-1">
      <Button
        loading={isSigningOut}
        onClick={() => void handleSignOut()}
        size="sm"
        variant="secondary"
      >
        Sign out
      </Button>
      {error && (
        <span className="text-danger max-w-52 text-right text-xs" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}
