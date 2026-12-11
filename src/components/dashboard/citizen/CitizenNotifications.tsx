import { Bell, Check, Clock3 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import {
  listCitizenNotifications,
  markAllCitizenNotificationsRead,
  markCitizenNotificationRead,
  subscribeToUserNotifications,
  type CitizenNotification,
} from '../../../services/citizenService.ts'
import { getFriendlyAuthError } from '../../../services/authErrors.ts'
import { Button } from '../../ui/Button.tsx'
import { Card } from '../../ui/Card.tsx'
import { EmptyState } from '../../ui/EmptyState.tsx'
import { ErrorState } from '../../ui/ErrorState.tsx'
import { StatusBadge } from '../../ui/StatusBadge.tsx'
import { formatDashboardDate } from './citizenUi.ts'

interface NotificationLoadState {
  notifications: CitizenNotification[]
  error: string | null
}

interface CitizenNotificationsProps {
  userId: string
  onUnreadCountChange: (count: number) => void
}

export function CitizenNotifications({
  userId,
  onUnreadCountChange,
}: CitizenNotificationsProps) {
  const [loadState, setLoadState] = useState<NotificationLoadState | null>(null)
  const [requestError, setRequestError] = useState<string | null>(null)
  const [markingId, setMarkingId] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [filter, setFilter] = useState<'all' | 'unread'>('all')

  useEffect(() => {
    let active = true
    void listCitizenNotifications(userId)
      .then((notifications) => {
        if (!active) return
        setLoadState({ notifications, error: null })
        onUnreadCountChange(
          notifications.filter((notification) => !notification.is_read).length,
        )
      })
      .catch((error: unknown) => {
        if (active)
          setLoadState({ notifications: [], error: getFriendlyAuthError(error) })
      })
    return () => {
      active = false
    }
  }, [onUnreadCountChange, revision, userId])

  useEffect(
    () => subscribeToUserNotifications(userId, () => setRevision((value) => value + 1)),
    [userId],
  )

  const unreadCount = useMemo(
    () =>
      loadState?.notifications.filter((notification) => !notification.is_read).length ??
      0,
    [loadState?.notifications],
  )

  async function markAsRead(notification: CitizenNotification) {
    if (notification.is_read || markingId) return
    setRequestError(null)
    setMarkingId(notification.id)
    try {
      await markCitizenNotificationRead(userId, notification.id)
      setLoadState((current) =>
        current
          ? {
              ...current,
              notifications: current.notifications.map((item) =>
                item.id === notification.id ? { ...item, is_read: true } : item,
              ),
            }
          : current,
      )
      onUnreadCountChange(Math.max(0, unreadCount - 1))
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    } finally {
      setMarkingId(null)
    }
  }

  async function markAllAsRead() {
    if (markingId || unreadCount === 0) return
    setRequestError(null)
    setMarkingId('all')
    try {
      await markAllCitizenNotificationsRead(userId)
      setLoadState((current) =>
        current
          ? {
              ...current,
              notifications: current.notifications.map((item) => ({
                ...item,
                is_read: true,
              })),
            }
          : current,
      )
      onUnreadCountChange(0)
    } catch (error) {
      setRequestError(getFriendlyAuthError(error))
    } finally {
      setMarkingId(null)
    }
  }

  if (!loadState) {
    return (
      <Card aria-busy="true">
        <p className="text-mist py-12 text-center text-sm" role="status">
          Loading notifications…
        </p>
      </Card>
    )
  }
  if (loadState.error) {
    return (
      <ErrorState
        description={loadState.error}
        onRetry={() => setRevision((value) => value + 1)}
      />
    )
  }

  return (
    <div className="grid gap-4">
      {requestError && <ErrorState description={requestError} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          <Button
            onClick={() => setFilter('all')}
            size="sm"
            variant={filter === 'all' ? 'primary' : 'ghost'}
          >
            All
          </Button>
          <Button
            onClick={() => setFilter('unread')}
            size="sm"
            variant={filter === 'unread' ? 'primary' : 'ghost'}
          >
            Unread
          </Button>
        </div>
        <Button
          disabled={unreadCount === 0 || markingId !== null}
          loading={markingId === 'all'}
          onClick={() => void markAllAsRead()}
          size="sm"
          variant="secondary"
        >
          Mark all as read
        </Button>
      </div>
      {(filter === 'unread'
        ? loadState.notifications.filter((notification) => !notification.is_read)
        : loadState.notifications
      ).length === 0 ? (
        <EmptyState
          description="Updates about your complaints and local services will appear here."
          title="No notifications yet"
        />
      ) : (
        (filter === 'unread'
          ? loadState.notifications.filter((notification) => !notification.is_read)
          : loadState.notifications
        ).map((notification) => (
          <Card
            className={`flex items-start gap-4 ${
              notification.is_read ? 'opacity-75' : 'border-neon/20'
            }`}
            key={notification.id}
          >
            <span className="border-line bg-abyss text-neon flex size-10 shrink-0 items-center justify-center rounded-xl border">
              <Bell aria-hidden="true" size={17} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-white">{notification.title}</h3>
                {!notification.is_read && <StatusBadge tone="info">New</StatusBadge>}
              </div>
              <p className="text-mist mt-2 text-sm leading-6">{notification.message}</p>
              <p className="text-muted mt-3 flex items-center gap-1.5 text-xs">
                <Clock3 aria-hidden="true" size={13} />
                {formatDashboardDate(notification.created_at)}
                <span aria-hidden="true">·</span>
                {notification.notification_type.replaceAll('_', ' ')}
              </p>
            </div>
            {!notification.is_read && (
              <Button
                aria-label={`Mark ${notification.title} as read`}
                loading={markingId === notification.id}
                leadingIcon={<Check aria-hidden="true" size={15} />}
                onClick={() => void markAsRead(notification)}
                size="sm"
                variant="secondary"
              >
                <span className="hidden sm:inline">Mark read</span>
              </Button>
            )}
          </Card>
        ))
      )}
    </div>
  )
}
