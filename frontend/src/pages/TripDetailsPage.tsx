import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { apiGet, apiPatch, apiPost, formatDateTime } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import type { Booking, Ride } from '../lib/types'

export default function TripDetailsPage() {
  const { tripId } = useParams()
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const [trip, setTrip] = useState<Ride | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const [seats, setSeats] = useState('1')
  const [bookingStatus, setBookingStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [bookingError, setBookingError] = useState('')
  const [booking, setBooking] = useState<Booking | null>(null)
  const [pickup, setPickup] = useState('')
  const [dropoff, setDropoff] = useState('')
  const [reportReason, setReportReason] = useState('')
  const [reportDetails, setReportDetails] = useState('')
  const [reportMessage, setReportMessage] = useState('')
  const [tripActionMessage, setTripActionMessage] = useState('')

  const loadTrip = async () => {
    if (!tripId) return
    setStatus('loading')
    setError('')
    try {
      const payload = await apiGet<{ trip: Ride }>(`/api/trips/${tripId}`)
      setTrip(payload.trip)
      setStatus('ready')
      if (payload.trip.available_seats < 1) setSeats('1')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trip.')
      setStatus('error')
    }
  }

  useEffect(() => {
    loadTrip()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tripId])

  const submitBooking = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!tripId || !trip) return
    setBookingStatus('loading')
    setBookingError('')
    setBooking(null)
    const seatCount = Number(seats)
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 8) {
      setBookingError('Select between 1 and 8 seats.')
      setBookingStatus('error')
      return
    }
    try {
      const payload = await apiPost<{ booking: Booking }>('/api/bookings', {
        trip_id: tripId,
        seats: seatCount,
        ...(pickup ? { pickup_location: pickup } : {}),
        ...(dropoff ? { dropoff_location: dropoff } : {}),
      })
      setBooking(payload.booking)
      setBookingStatus('success')
      await loadTrip()
    } catch (err) {
      setBookingError(err instanceof Error ? err.message : 'Booking failed.')
      setBookingStatus('error')
    }
  }

  const maxSeats = trip ? Math.min(trip.available_seats, 8) : 1
  const routeLocations = trip
    ? [trip.origin, ...(trip.stops ?? []).map((stop) => stop.location), trip.destination]
    : []

  const submitReport = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!tripId) return
    setReportMessage('Submitting report...')
    try {
      await apiPost(`/api/trips/${tripId}/reports`, {
        reason: reportReason,
        details: reportDetails,
      })
      setReportMessage('Report submitted for moderator review.')
      setReportReason('')
      setReportDetails('')
    } catch (err) {
      setReportMessage(err instanceof Error ? err.message : 'Could not submit report.')
    }
  }

  const updateTripStatus = async (nextStatus: 'cancelled' | 'completed') => {
    if (!tripId) return
    setTripActionMessage('Updating trip status...')
    try {
      await apiPatch(`/api/trips/${tripId}/status`, { status: nextStatus })
      setTripActionMessage(`Trip status changed to ${nextStatus}.`)
      await loadTrip()
    } catch (err) {
      setTripActionMessage(err instanceof Error ? err.message : 'Could not update trip status.')
    }
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <div style={{ marginBottom: 18 }}>
        <Link to="/trips" className="text-link"><Icon name="arrow" style={{ transform: 'rotate(180deg)' }} /> Back to search</Link>
      </div>

      {status === 'loading' && <p style={{ color: '#6c706a' }}>Loading trip details...</p>}
      {status === 'error' && <div className="search-feedback error-feedback"><span className="feedback-icon"><Icon name="shield" /></span><div><strong>Could not load trip</strong><p>{error}</p></div></div>}

      {status === 'ready' && trip && (
        <div style={{ display: 'grid', gap: 16 }}>
          <article className="trip-result-card" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <p className="eyebrow"><span className="eyebrow-dot" /> {t('tripDetails')}</p>
                <h1 style={{ margin: 0, fontSize: 'clamp(28px,4vw,42px)', letterSpacing: '-2.8px' }}>{trip.origin} <Icon name="arrow" /> {trip.destination}</h1>
                <p style={{ marginTop: 8, color: '#6c706a' }}>Departure: {formatDateTime(trip.departure_at)}</p>
              </div>
              <div style={{ textAlign: 'right' }}>
                <p style={{ margin: 0, fontWeight: 650 }}>₹{Number(trip.estimated_cost_per_passenger).toFixed(2)} per passenger</p>
                <p style={{ margin: '4px 0 0', color: '#6c706a' }}>{trip.available_seats} {trip.available_seats === 1 ? 'seat' : 'seats'} available</p>
                {trip.cost_details_available ? (
                  <p style={{ margin: '8px 0 0', color: '#6c706a', fontSize: 12 }}>
                    Shared expenses: fuel ₹{Number(trip.fuel_cost).toFixed(2)} · tolls ₹{Number(trip.toll_cost).toFixed(2)} · parking ₹{Number(trip.parking_cost).toFixed(2)}
                  </p>
                ) : <p style={{ margin: '8px 0 0', color: '#6c706a', fontSize: 12 }}>Legacy estimate; an expense breakdown was not recorded.</p>}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', color: '#687064', fontSize: 12 }}>
              <span>Driver: {trip.driver_name}{trip.is_sample ? ' · Sample trip' : ''}</span>
              <span>Status: {trip.status || 'open'}</span>
              {trip.festival && <span>{trip.festival === 'pongal' ? 'Pongal' : 'Diwali'} trip</span>}
              {trip.driver_rating && <span>Driver rating: {trip.driver_rating.average ?? 'No ratings'} ({trip.driver_rating.review_count} reviews)</span>}
            </div>
            {user?.role === 'driver' && user.driver_profile?.driver_id === trip.driver_id && trip.status === 'open' && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="retry-button" onClick={() => updateTripStatus('completed')} type="button">{t('markCompleted')}</button>
                <button className="retry-button" onClick={() => updateTripStatus('cancelled')} type="button">{t('cancelTrip')}</button>
                {tripActionMessage && <span className="account-note" role="status">{tripActionMessage}</span>}
              </div>
            )}
            {trip.stops && trip.stops.length > 0 && (
              <div style={{ width: '100%' }}>
                <p style={{ margin: '10px 0 8px', fontWeight: 650 }}>Stops</p>
                <div style={{ display: 'grid', gap: 6 }}>
                  {trip.stops.map((stop) => (
                    <div key={stop.stop_order} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', border: '1px solid #eef0ec', borderRadius: 8 }}>
                      <span>{stop.stop_order}. {stop.location}</span>
                      <span style={{ color: '#6c706a' }}>{stop.estimated_arrival_at ? formatDateTime(stop.estimated_arrival_at) : 'TBA'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </article>

          <article className="search-card" style={{ gridTemplateColumns: '1fr auto' }}>
            <div style={{ padding: '6px 14px' }}>
              <p style={{ margin: 0, fontWeight: 650 }}>{t('bookTrip')}</p>
              <p style={{ margin: '4px 0 0', color: '#6c706a', fontSize: 12 }}>{user ? `Signed in as ${user.display_name}` : 'Sign in with a passenger account to reserve a seat.'}</p>
            </div>
            {authLoading ? <span className="account-note">Checking account...</span> : user?.role === 'passenger' ? (
              <form onSubmit={submitBooking} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {trip.stops && trip.stops.length > 0 && (
                  <div style={{ display: 'grid', gap: 6 }}>
                    <select aria-label="Preferred pickup" onChange={(event) => setPickup(event.target.value)} value={pickup}>
                      <option value="">Pickup: trip origin</option>
                      {routeLocations.slice(0, -1).map((location) => <option key={`p-${location}`} value={location}>{location}</option>)}
                    </select>
                    <select aria-label="Preferred drop-off" onChange={(event) => setDropoff(event.target.value)} value={dropoff}>
                      <option value="">Drop-off: trip destination</option>
                      {routeLocations.slice(1).map((location) => <option key={`d-${location}`} value={location}>{location}</option>)}
                    </select>
                  </div>
                )}
                <select value={seats} onChange={(e) => setSeats(e.target.value)} disabled={trip.available_seats < 1 || bookingStatus === 'loading'}>
                  {Array.from({ length: maxSeats }, (_, i) => i + 1).map((count) => (
                    <option key={count} value={count}>{count} seat{count === 1 ? '' : 's'}</option>
                  ))}
                </select>
                <button className="search-button" type="submit" disabled={trip.available_seats < 1 || bookingStatus === 'loading'}>
                  {bookingStatus === 'loading' ? 'Booking...' : trip.available_seats < 1 ? 'No seats left' : t('confirmBooking')}
                </button>
              </form>
            ) : <Link className="search-button account-link-button" to="/account">{user ? 'Passenger account required' : 'Sign in to book'} <Icon name="arrow" /></Link>}
          </article>

          {bookingStatus === 'success' && booking && (
            <div className="search-feedback" style={{ borderColor: '#d7e7da' }}>
              <span className="feedback-icon"><Icon name="check" /></span>
              <div>
                <strong>{t('bookingConfirmed')}</strong>
                <p>Booking ID: {booking.booking_id} • {booking.seats} seat(s) • Status: {booking.status}</p>
                <p style={{ marginTop: 6 }}><Link to="/my-bookings" className="text-link">View My Bookings <Icon name="arrow" /></Link></p>
              </div>
            </div>
          )}
          {bookingStatus === 'error' && <div className="search-feedback error-feedback"><span className="feedback-icon"><Icon name="shield" /></span><div><strong>Booking failed</strong><p>{bookingError}</p></div></div>}
          {trip.reviews && trip.reviews.length > 0 && (
            <article className="trip-result-card" style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{t('passengerReviews')}</h2>
              {trip.reviews.map((review, index) => (
                <div key={`${review.created_at}-${index}`} style={{ width: '100%', borderTop: '1px solid #eef0ec', paddingTop: 10 }}>
                  <strong>{review.passenger_name}</strong> · {review.rating}/5
                  {review.comment && <p style={{ margin: '4px 0', color: '#6c706a' }}>{review.comment}</p>}
                </div>
              ))}
            </article>
          )}
          {user && (
            <form className="search-card" onSubmit={submitReport} style={{ gridTemplateColumns: '1fr', gap: 10 }}>
              <strong>{t('reportTrip')}</strong>
              <select required onChange={(event) => setReportReason(event.target.value)} value={reportReason}>
                <option value="">Choose a reason</option>
                <option value="Unsafe behavior">Unsafe behavior</option>
                <option value="Misleading listing">Misleading listing</option>
                <option value="Harassment">Harassment</option>
                <option value="Other">Other</option>
              </select>
              <textarea aria-label="Report details" maxLength={2000} onChange={(event) => setReportDetails(event.target.value)} placeholder="Add relevant details. Do not include sensitive personal information." rows={3} value={reportDetails} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="account-note" role="status">{reportMessage}</span>
                <button className="retry-button" type="submit">{t('submitReport')}</button>
              </div>
            </form>
          )}
        </div>
      )}
    </section>
  )
}
