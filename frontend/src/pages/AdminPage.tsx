import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiGet, apiPatch, formatDateTime } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import type { Ride, TripReport } from '../lib/types'

export default function AdminPage() {
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const [reports, setReports] = useState<TripReport[]>([])
  const [trips, setTrips] = useState<Ride[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadDashboard = async () => {
    try {
      const payload = await apiGet<{ reports: TripReport[]; trips: Ride[] }>('/api/admin/dashboard')
      setReports(payload.reports)
      setTrips(payload.trips)
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Could not load the admin dashboard.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading || !user?.is_admin) return
    let active = true
    apiGet<{ reports: TripReport[]; trips: Ride[] }>('/api/admin/dashboard')
      .then((payload) => {
        if (!active) return
        setReports(payload.reports)
        setTrips(payload.trips)
      })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load the admin dashboard.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [authLoading, user])

  const updateReport = async (reportId: string, status: 'reviewed' | 'resolved' | 'dismissed') => {
    setError('')
    try {
      await apiPatch(`/api/admin/reports/${reportId}`, { status })
      await loadDashboard()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update report.')
    }
  }

  const updateTrip = async (tripId: string, status: 'open' | 'cancelled' | 'completed') => {
    setError('')
    try {
      await apiPatch(`/api/admin/trips/${tripId}/status`, { status })
      await loadDashboard()
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Could not update trip.')
    }
  }

  return (
    <section className="section-shell" style={{ padding: '56px 0 80px' }}>
      <p className="eyebrow"><span className="eyebrow-dot" /> {t('admin')}</p>
      <h1 style={{ margin: 0, fontSize: 'clamp(34px,5vw,52px)', letterSpacing: '-3.4px' }}>{t('moderation')}</h1>
      <p className="account-note">Reports and public trip listing status. Contact details and credentials are not shown.</p>
      {!authLoading && !user && <p>Sign in with an administrator account. <Link to="/account">Open account</Link></p>}
      {!authLoading && user && !user.is_admin && <p className="account-error" role="alert">This account is not configured for administrator access.</p>}
      {(authLoading || (user?.is_admin && loading)) && <p>Loading dashboard...</p>}
      {error && <div className="search-feedback error-feedback" role="alert">{error}</div>}
      {user?.is_admin && !loading && (
        <>
          <h2 style={{ marginTop: 32 }}>{t('reports')}</h2>
          {reports.length === 0 && <p className="account-note">No reports have been submitted.</p>}
          <div style={{ display: 'grid', gap: 10 }}>
            {reports.map((report) => (
              <article className="trip-result-card" key={report.report_id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div>
                  <strong>{report.reason}</strong> · {report.status}
                  <p className="account-note">{report.origin} → {report.destination} · Reported by {report.reporter_name} · {formatDateTime(report.created_at)}</p>
                  {report.details && <p>{report.details}</p>}
                </div>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Link className="text-link" to={`/trips/${report.trip_id}`}>View trip</Link>
                  <select
                    aria-label={`Update report ${report.report_id}`}
                    onChange={(event) => {
                      const value = event.target.value
                      if (value === 'reviewed' || value === 'resolved' || value === 'dismissed') {
                        void updateReport(report.report_id, value)
                      }
                    }}
                    value=""
                  >
                    <option value="" disabled>Update report</option>
                    <option value="reviewed">Mark reviewed</option>
                    <option value="resolved">Resolve</option>
                    <option value="dismissed">Dismiss</option>
                  </select>
                </div>
              </article>
            ))}
          </div>
          <h2 style={{ marginTop: 32 }}>{t('tripListings')}</h2>
          <div style={{ display: 'grid', gap: 10 }}>
            {trips.map((trip) => (
              <article className="trip-result-card" key={trip.trip_id}>
                <div>
                  <strong>{trip.origin} → {trip.destination}</strong>
                  <p className="account-note">{trip.driver_name} · {formatDateTime(trip.departure_at)} · {trip.available_seats}/{trip.total_seats} seats · {trip.status}</p>
                </div>
                <select
                  aria-label={`Trip status ${trip.trip_id}`}
                  onChange={(event) => {
                    const value = event.target.value
                    if (value === 'open' || value === 'cancelled' || value === 'completed') {
                      void updateTrip(trip.trip_id, value)
                    }
                  }}
                  value={trip.status}
                >
                  <option value="open">{t('open')}</option>
                  <option value="cancelled">{t('cancelled')}</option>
                  <option value="completed">{t('completed')}</option>
                </select>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  )
}
