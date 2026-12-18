import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { apiPost, getToday, toIsoDateTime } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import type { Ride } from '../lib/types'

function expensesTotal(fuel: string, tolls: string, parking: string) {
  return [fuel, tolls, parking].reduce((total, amount) => total + (Number(amount) || 0), 0)
}

export default function CreateTripPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  const { t } = useLanguage()
  const [origin, setOrigin] = useState('Chennai')
  const [destination, setDestination] = useState('Madurai')
  const [travelDate, setTravelDate] = useState(getToday())
  const [time, setTime] = useState('08:00')
  const [totalSeats, setTotalSeats] = useState('3')
  const [fuelCost, setFuelCost] = useState('1800')
  const [tollCost, setTollCost] = useState('300')
  const [parkingCost, setParkingCost] = useState('0')
  const [stops, setStops] = useState('')
  const [festival, setFestival] = useState('')
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle')
  const [error, setError] = useState('')
  const [createdTrip, setCreatedTrip] = useState<Ride | null>(null)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setStatus('loading')
    setError('')
    setCreatedTrip(null)

    const seatsNum = Number(totalSeats)
    const expenses = [fuelCost, tollCost, parkingCost].map(Number)
    if (!origin.trim() || !destination.trim()) {
      setError('Enter origin and destination.')
      setStatus('error')
      return
    }
    if (origin.trim().toLowerCase() === destination.trim().toLowerCase()) {
      setError('Origin and destination must be different.')
      setStatus('error')
      return
    }
    if (!travelDate) {
      setError('Choose a travel date.')
      setStatus('error')
      return
    }
    if (!Number.isInteger(seatsNum) || seatsNum < 1 || seatsNum > 8) {
      setError('Total seats must be between 1 and 8.')
      setStatus('error')
      return
    }
    if (expenses.some((expense) => !Number.isFinite(expense) || expense < 0 || expense > 1000000)) {
      setError('Each shared expense must be between 0 and 1000000.')
      setStatus('error')
      return
    }
    if (expenses.some((expense) => Math.round(expense * 100) / 100 !== expense)) {
      setError('Expenses may have at most two decimal places.')
      setStatus('error')
      return
    }

    try {
      const payload = await apiPost<{ trip: Ride }>('/api/trips', {
        origin: origin.trim(),
        destination: destination.trim(),
        departure_at: toIsoDateTime(travelDate, time),
        total_seats: seatsNum,
        fuel_cost: expenses[0],
        toll_cost: expenses[1],
        parking_cost: expenses[2],
        festival: festival || undefined,
        stops: stops.split(',').map((location) => location.trim()).filter(Boolean)
          .map((location) => ({ location })),
      })
      setCreatedTrip(payload.trip)
      setStatus('success')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create trip.')
      setStatus('error')
    }
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <div style={{ marginBottom: 24 }}>
        <p className="eyebrow"><span className="eyebrow-dot" /> {t('createTrip')}</p>
        <h1 style={{ margin: 0, fontSize: 'clamp(34px,5vw,52px)', letterSpacing: '-3.4px', lineHeight: 0.98 }}>{t('offerRide')}</h1>
        <p style={{ marginTop: 12, color: '#6c706a', maxWidth: 560 }}>Publish your route, optional stopovers, festival tag, and a transparent estimate from permitted shared expenses only.</p>
      </div>

      {loading ? <p style={{ color: '#6c706a' }}>Checking your account...</p> : user?.role !== 'driver' ? (
        <div className="search-feedback empty-feedback">
          <span className="feedback-icon"><Icon name="users" /></span>
          <div><strong>{t('driverAccountRequired')}</strong><p><Link to="/account" className="text-link">Sign in or create a driver account <Icon name="arrow" /></Link></p></div>
        </div>
      ) : <form className="search-card" onSubmit={submit} style={{ gridTemplateColumns: '1fr', gap: 12 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-origin"><Icon name="pin" /> Origin</label>
            <input id="c-origin" onChange={(e) => setOrigin(e.target.value)} value={origin} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-dest"><Icon name="pin" /> Destination</label>
            <input id="c-dest" onChange={(e) => setDestination(e.target.value)} value={destination} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-date"><Icon name="calendar" /> Date</label>
            <input id="c-date" min={getToday()} onChange={(e) => setTravelDate(e.target.value)} type="date" value={travelDate} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-time">{t('departureTimeUtc')}</label>
            <input id="c-time" type="time" onChange={(e) => setTime(e.target.value)} value={time} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-seats"><Icon name="users" /> {t('totalSeats')}</label>
            <input id="c-seats" type="number" min={1} max={8} onChange={(e) => setTotalSeats(e.target.value)} value={totalSeats} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-fuel">{t('sharedFuel')}</label>
            <input id="c-fuel" type="number" step="0.01" min={0} onChange={(e) => setFuelCost(e.target.value)} value={fuelCost} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-toll">{t('sharedTolls')}</label>
            <input id="c-toll" type="number" step="0.01" min={0} onChange={(e) => setTollCost(e.target.value)} value={tollCost} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-parking">{t('sharedParking')}</label>
            <input id="c-parking" type="number" step="0.01" min={0} onChange={(e) => setParkingCost(e.target.value)} value={parkingCost} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-stops">{t('stopovers')}</label>
            <input id="c-stops" placeholder="Vellore, Salem" onChange={(e) => setStops(e.target.value)} value={stops} />
          </div>
          <div className="field-group" style={{ borderRight: 0, border: '1px solid #eceee9', borderRadius: 10 }}>
            <label htmlFor="c-festival">{t('festivalTag')}</label>
            <select id="c-festival" onChange={(e) => setFestival(e.target.value)} value={festival}>
              <option value="">No festival tag</option>
              <option value="pongal">Pongal</option>
              <option value="diwali">Diwali</option>
            </select>
          </div>
        </div>
        <p className="account-note">Shared total: ₹{expensesTotal(fuelCost, tollCost, parkingCost).toFixed(2)} · Estimate per passenger: ₹{(expensesTotal(fuelCost, tollCost, parkingCost) / Math.max(1, Number(totalSeats))).toFixed(2)}. Only fuel, tolls, and parking are included; no markup, driver wage, or payment processing.</p>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="search-button" type="submit" disabled={status === 'loading'}>
            {status === 'loading' ? t('publishing') : t('publishTrip')}
          </button>
        </div>
      </form>}

      {status === 'success' && createdTrip && (
        <div className="search-feedback" style={{ borderColor: '#d7e7da', marginTop: 14 }}>
          <span className="feedback-icon"><Icon name="check" /></span>
          <div>
            <strong>Trip published</strong>
            <p>{createdTrip.origin} → {createdTrip.destination} on {new Date(createdTrip.departure_at).toLocaleString()} • {createdTrip.available_seats}/{createdTrip.total_seats} seats available • ₹{Number(createdTrip.estimated_cost_per_passenger).toFixed(2)} per passenger</p>
            <p style={{ marginTop: 8, display: 'flex', gap: 12 }}>
              <button type="button" className="text-link" onClick={() => navigate(`/trips/${createdTrip.trip_id}`)}>View trip <Icon name="arrow" /></button>
              <button type="button" className="text-link" onClick={() => navigate('/trips')}>Search all trips <Icon name="arrow" /></button>
            </p>
          </div>
        </div>
      )}
      {status === 'error' && <div className="search-feedback error-feedback" style={{ marginTop: 14 }}><span className="feedback-icon"><Icon name="shield" /></span><div><strong>Could not create trip</strong><p>{error}</p></div></div>}
    </section>
  )
}
