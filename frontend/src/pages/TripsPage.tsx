import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { apiGet, formatDateTime, getToday, toIsoDateTime } from '../lib/api'
import { useLanguage } from '../lib/language'
import type { Ride } from '../lib/types'

export default function TripsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [origin, setOrigin] = useState(searchParams.get('origin') || '')
  const [destination, setDestination] = useState(searchParams.get('destination') || '')
  const [travelDate, setTravelDate] = useState(searchParams.get('date') || '')
  const [travelTime, setTravelTime] = useState(searchParams.get('time') || '')
  const [passengers, setPassengers] = useState(searchParams.get('seats') || '1')
  const [pickup, setPickup] = useState(searchParams.get('pickup') || '')
  const [dropoff, setDropoff] = useState(searchParams.get('dropoff') || '')
  const [festival, setFestival] = useState(searchParams.get('festival') || '')
  const [status, setStatus] = useState<'idle' | 'loading' | 'results' | 'empty' | 'error'>('idle')
  const [trips, setTrips] = useState<Ride[]>([])
  const [error, setError] = useState('')
  const { t } = useLanguage()

  const fetchTrips = async (params: URLSearchParams) => {
    setStatus('loading')
    setError('')
    try {
      const hasRoute = Boolean(params.get('origin') && params.get('destination'))
      const requestParams = new URLSearchParams(params)
      if (hasRoute) {
        const date = requestParams.get('date')
        const time = requestParams.get('time')
        requestParams.delete('time')
        if (date && time) {
          requestParams.set('departure_at', toIsoDateTime(date, time))
          requestParams.set('tolerance_minutes', '120')
        }
      }
      const payload = await apiGet<{ trips: Ride[] }>(
        `/api/trips${hasRoute ? '/matches' : ''}?${requestParams.toString()}`,
      )
      const results = Array.isArray(payload.trips) ? payload.trips : []
      setTrips(results)
      setStatus(results.length > 0 ? 'results' : 'empty')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load trips.')
      setStatus('error')
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(searchParams)
    fetchTrips(params)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams.toString()])

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const params = new URLSearchParams()
    if (origin.trim()) params.set('origin', origin.trim())
    if (destination.trim()) params.set('destination', destination.trim())
    if (travelDate) params.set('date', travelDate)
    if (travelTime) params.set('time', travelTime)
    if (passengers) params.set('seats', passengers)
    if (pickup.trim()) params.set('pickup', pickup.trim())
    if (dropoff.trim()) params.set('dropoff', dropoff.trim())
    if (festival) params.set('festival', festival)
    setSearchParams(params)
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <div style={{ marginBottom: 28 }}>
        <p className="eyebrow"><span className="eyebrow-dot" /> Search trips</p>
        <h1 style={{ margin: 0, fontSize: 'clamp(34px,5vw,52px)', letterSpacing: '-3.4px', lineHeight: 0.98 }}>{t('findRide')}</h1>
        <p style={{ marginTop: 12, color: '#6c706a', maxWidth: 560 }}>Search open trips by route, date, pickup/drop-off preference, departure time, and festival.</p>
      </div>

      <form className="search-card" onSubmit={submitSearch} style={{ marginBottom: 18 }}>
        <div className="field-group">
          <label htmlFor="t-origin"><Icon name="pin" /> {t('leavingFrom')}</label>
          <input id="t-origin" onChange={(e) => setOrigin(e.target.value)} placeholder="City or town" value={origin} />
        </div>
        <div className="field-group">
          <label htmlFor="t-dest"><Icon name="pin" /> {t('goingTo')}</label>
          <input id="t-dest" onChange={(e) => setDestination(e.target.value)} placeholder="Where to?" value={destination} />
        </div>
        <div className="field-group">
          <label htmlFor="t-date"><Icon name="calendar" /> {t('travelDate')}</label>
          <input id="t-date" min={getToday()} onChange={(e) => setTravelDate(e.target.value)} type="date" value={travelDate} />
        </div>
        <div className="field-group">
          <label htmlFor="t-time">Preferred time (UTC)</label>
          <input disabled={!travelDate} id="t-time" onChange={(e) => setTravelTime(e.target.value)} type="time" value={travelTime} />
        </div>
        <div className="field-group passenger-field">
          <label htmlFor="t-pass"><Icon name="users" /> {t('passengers')}</label>
          <select id="t-pass" onChange={(e) => setPassengers(e.target.value)} value={passengers}>
            {[1, 2, 3, 4, 5, 6].map((count) => (
              <option key={count} value={count}>{count} {count === 1 ? 'passenger' : 'passengers'}</option>
            ))}
          </select>
        </div>
        <div className="field-group">
          <label htmlFor="t-pickup">{t('pickupPreference')}</label>
          <input id="t-pickup" onChange={(e) => setPickup(e.target.value)} placeholder="Leave blank to use origin" value={pickup} />
        </div>
        <div className="field-group">
          <label htmlFor="t-dropoff">{t('dropoffPreference')}</label>
          <input id="t-dropoff" onChange={(e) => setDropoff(e.target.value)} placeholder="Leave blank to use destination" value={dropoff} />
        </div>
        <div className="field-group">
          <label htmlFor="t-festival">{t('festival')}</label>
          <select id="t-festival" onChange={(e) => setFestival(e.target.value)} value={festival}>
            <option value="">{t('anyFestival')}</option>
            <option value="pongal">{t('pongal')}</option>
            <option value="diwali">{t('diwali')}</option>
          </select>
        </div>
        <button className="search-button" type="submit">Update results <Icon name="arrow" /></button>
      </form>

      {status === 'loading' && <p style={{ color: '#6c706a' }}>Loading trips...</p>}
      {status === 'error' && <div className="search-feedback error-feedback"><span className="feedback-icon"><Icon name="shield" /></span><div><strong>Could not load trips</strong><p>{error}</p></div></div>}
      {status === 'empty' && <div className="search-feedback empty-feedback"><span className="feedback-icon"><Icon name="route" /></span><div><strong>No trips found</strong><p>Try adjusting filters or a different date.</p></div></div>}
      {status === 'results' && (
        <div style={{ display: 'grid', gap: 12 }}>
          {trips.map((trip) => (
            <article key={trip.trip_id} className="trip-result-card" style={{ alignItems: 'flex-start', flexDirection: 'column' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: 16, flexWrap: 'wrap' }}>
                <div className="trip-result-route">
                  <strong>{trip.origin}</strong><Icon name="arrow" /><strong>{trip.destination}</strong>
                  <span>{formatDateTime(trip.departure_at)}</span>
                </div>
                <div className="trip-result-details">
                  <span>{trip.available_seats} {trip.available_seats === 1 ? 'seat' : 'seats'} available</span>
                  <span>About ₹{Number(trip.estimated_cost_per_passenger).toFixed(2)} per passenger</span>
                  <span>Driver: {trip.driver_name}{trip.is_sample ? ' · Sample trip' : ''}</span>
                  {trip.matched_pickup && <span>Matched segment: {trip.matched_pickup} → {trip.matched_dropoff}</span>}
                  {trip.time_difference_minutes !== null && trip.time_difference_minutes !== undefined && <span>Departure difference: {trip.time_difference_minutes} min</span>}
                  {trip.festival && <span>{trip.festival === 'pongal' ? 'Pongal' : 'Diwali'} trip</span>}
                </div>
              </div>
              <Link to={`/trips/${trip.trip_id}`} className="route-action">View trip details & book <Icon name="arrow" /></Link>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
