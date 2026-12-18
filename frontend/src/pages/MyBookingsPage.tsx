import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { apiGet, apiPatch, apiPost, formatDateTime } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import type { Booking } from '../lib/types'

export default function MyBookingsPage() {
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [actionStatus, setActionStatus] = useState<Record<string, 'idle' | 'loading' | 'error'>>({})
  const [actionError, setActionError] = useState<Record<string, string>>({})
  const [ratings, setRatings] = useState<Record<string, string>>({})
  const [comments, setComments] = useState<Record<string, string>>({})
  const [reviewErrors, setReviewErrors] = useState<Record<string, string>>({})
  const [reviewedBookings, setReviewedBookings] = useState<Record<string, boolean>>({})

  const loadBookings = async () => {
    setStatus('loading')
    setError('')
    try {
      const payload = await apiGet<{ bookings: Booking[] }>('/api/users/me/bookings')
      setBookings(Array.isArray(payload.bookings) ? payload.bookings : [])
      setStatus('ready')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load bookings.')
      setStatus('error')
    }
  }

  useEffect(() => {
    if (!authLoading && user?.role === 'passenger') loadBookings()
  }, [authLoading, user])

  const cancelBooking = async (bookingId: string) => {
    setActionStatus((s) => ({ ...s, [bookingId]: 'loading' }))
    setActionError((e) => ({ ...e, [bookingId]: '' }))
    try {
      await apiPatch(`/api/bookings/${bookingId}/cancel`)
      await loadBookings()
      setActionStatus((s) => ({ ...s, [bookingId]: 'idle' }))
    } catch (err) {
      setActionError((e) => ({ ...e, [bookingId]: err instanceof Error ? err.message : 'Cancellation failed.' }))
      setActionStatus((s) => ({ ...s, [bookingId]: 'error' }))
    }
  }

  const submitReview = async (bookingId: string) => {
    setReviewErrors((errors) => ({ ...errors, [bookingId]: '' }))
    try {
      await apiPost(`/api/bookings/${bookingId}/reviews`, {
        rating: Number(ratings[bookingId] || 5),
        comment: comments[bookingId] || '',
      })
      setReviewedBookings((reviewed) => ({ ...reviewed, [bookingId]: true }))
    } catch (err) {
      setReviewErrors((errors) => ({
        ...errors,
        [bookingId]: err instanceof Error ? err.message : 'Could not submit your review.',
      }))
    }
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <div style={{ marginBottom: 24 }}>
        <p className="eyebrow"><span className="eyebrow-dot" /> {t('bookings')}</p>
        <h1 style={{ margin: 0, fontSize: 'clamp(34px,5vw,52px)', letterSpacing: '-3.4px', lineHeight: 0.98 }}>{t('reservations')}</h1>
        <p style={{ marginTop: 12, color: '#6c706a', maxWidth: 560 }}>Your reservations, pickup preferences, cancellations, and completed-trip reviews.</p>
      </div>

      {authLoading && <p style={{ color: '#6c706a' }}>{t('loadingAccount')}</p>}
      {!authLoading && !user && <div className="search-feedback empty-feedback"><span className="feedback-icon"><Icon name="users" /></span><div><strong>Sign in to see your bookings</strong><p><Link to="/account" className="text-link">Open your account <Icon name="arrow" /></Link></p></div></div>}
      {!authLoading && user?.role === 'driver' && <div className="search-feedback empty-feedback"><span className="feedback-icon"><Icon name="users" /></span><div><strong>Passenger account required</strong><p>Bookings are linked to passenger accounts.</p></div></div>}
      {!authLoading && user?.role === 'passenger' && status === 'loading' && <p style={{ color: '#6c706a' }}>{t('loadingBookings')}</p>}
      {status === 'error' && <div className="search-feedback error-feedback"><span className="feedback-icon"><Icon name="shield" /></span><div><strong>Could not load bookings</strong><p>{error}</p></div></div>}
      {user?.role === 'passenger' && status === 'ready' && bookings.length === 0 && <div className="search-feedback empty-feedback"><span className="feedback-icon"><Icon name="route" /></span><div><strong>{t('noBookings')}</strong><p><Link to="/trips" className="text-link">{t('searchForTrips')} <Icon name="arrow" /></Link></p></div></div>}

      {user?.role === 'passenger' && status === 'ready' && bookings.length > 0 && (
        <div style={{ display: 'grid', gap: 12 }}>
          {bookings.map((booking) => (
            <article key={booking.booking_id} className="trip-result-card" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 16, flexWrap: 'wrap' }}>
                <div>
                  <p style={{ margin: 0, fontWeight: 650 }}>{booking.origin} <Icon name="arrow" /> {booking.destination}</p>
                  <p style={{ margin: '4px 0 0', color: '#6c706a' }}>{booking.departure_at ? formatDateTime(booking.departure_at) : 'Departure time unavailable'}</p>
                  {(booking.pickup_location || booking.dropoff_location) && (
                    <p style={{ margin: '4px 0 0', color: '#6c706a', fontSize: 12 }}>
                      {booking.pickup_location || booking.origin} → {booking.dropoff_location || booking.destination}
                    </p>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <p style={{ margin: 0 }}>Seats: {booking.seats}</p>
                  <p style={{ margin: '4px 0 0', color: booking.status === 'confirmed' ? '#2e753f' : '#6c706a' }}>Status: {booking.status}</p>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
                <div style={{ color: '#687064', fontSize: 11 }}>
                  <div>Booking ID: {booking.booking_id}</div>
                  <div>Created: {formatDateTime(booking.created_at)}</div>
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <Link to={`/trips/${booking.trip_id}`} className="text-link">View trip <Icon name="arrow" /></Link>
                  {booking.status === 'confirmed' && (
                    <button className="retry-button" onClick={() => cancelBooking(booking.booking_id)} disabled={actionStatus[booking.booking_id] === 'loading'}>
                      {actionStatus[booking.booking_id] === 'loading' ? 'Cancelling...' : 'Cancel booking'}
                    </button>
                  )}
                </div>
              </div>
              {actionStatus[booking.booking_id] === 'error' && <p style={{ margin: '6px 0 0', color: '#a33b34', fontSize: 11 }}>{actionError[booking.booking_id]}</p>}
              {booking.status === 'confirmed' && booking.trip_status === 'completed' && (
                booking.has_review || reviewedBookings[booking.booking_id]
                  ? <p className="account-note">Review submitted. Thank you for sharing feedback.</p>
                  : <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                    <label>
                      <span className="sr-only">Driver rating</span>
                      <select
                        aria-label="Driver rating"
                        onChange={(event) => setRatings((current) => ({ ...current, [booking.booking_id]: event.target.value }))}
                        value={ratings[booking.booking_id] || '5'}
                      >
                        {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating} / 5</option>)}
                      </select>
                    </label>
                    <input
                      aria-label="Review comment"
                      maxLength={1000}
                      onChange={(event) => setComments((current) => ({ ...current, [booking.booking_id]: event.target.value }))}
                      placeholder="Optional review"
                      value={comments[booking.booking_id] || ''}
                    />
                    <button className="retry-button" onClick={() => submitReview(booking.booking_id)} type="button">Leave driver review</button>
                    {reviewErrors[booking.booking_id] && <p className="account-error" role="alert">{reviewErrors[booking.booking_id]}</p>}
                  </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
