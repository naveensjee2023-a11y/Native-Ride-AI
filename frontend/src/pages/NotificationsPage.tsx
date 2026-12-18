import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPatch, formatDateTime } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import type { Notification } from '../lib/types'

export default function NotificationsPage() {
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (authLoading || !user) return
    let active = true
    apiGet<{ notifications: Notification[] }>('/api/notifications')
      .then((payload) => {
        if (active) setNotifications(payload.notifications)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load notifications.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [authLoading, user])

  const markRead = async (notificationId: string) => {
    try {
      await apiPatch(`/api/notifications/${notificationId}/read`)
      setNotifications((current) => current.map((item) => item.notification_id === notificationId
        ? { ...item, read_at: new Date().toISOString() }
        : item))
    } catch (markError) {
      setError(markError instanceof Error ? markError.message : 'Could not update notification.')
    }
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <p className="eyebrow"><span className="eyebrow-dot" /> {t('notifications')}</p>
      <h1 style={{ margin: 0, fontSize: 'clamp(34px,5vw,52px)', letterSpacing: '-3.4px' }}>{t('yourUpdates')}</h1>
      {!authLoading && !user && <p>Sign in to view your private notifications. <Link to="/account">Open your account</Link></p>}
      {(authLoading || (user && loading)) && <p>Loading notifications...</p>}
      {error && <div className="search-feedback error-feedback" role="alert">{error}</div>}
      {!authLoading && !loading && user && notifications.length === 0 && <p className="account-note">No notifications yet.</p>}
      <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
        {notifications.map((notification) => (
          <article className="trip-result-card" key={notification.notification_id} style={{ alignItems: 'center' }}>
            <div>
              <strong>{notification.message}</strong>
              <p className="account-note">{notification.notification_type.replace('_', ' ')} · {formatDateTime(notification.created_at)}</p>
              {notification.read_at && <span className="account-note">Read</span>}
            </div>
            {!notification.read_at && (
              <button className="retry-button" onClick={() => markRead(notification.notification_id)} type="button">Mark as read</button>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
