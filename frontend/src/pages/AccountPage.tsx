import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'

export default function AccountPage() {
  const { user, loading, signIn, register, signOut } = useAuth()
  const { t } = useLanguage()
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [role, setRole] = useState<'passenger' | 'driver'>('passenger')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [phone, setPhone] = useState('')
  const [bio, setBio] = useState('')
  const [make, setMake] = useState('')
  const [model, setModel] = useState('')
  const [color, setColor] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [passengerSeats, setPassengerSeats] = useState('4')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'login') {
        await signIn({ email, password })
      } else {
        const details = {
          display_name: displayName,
          email,
          password,
          phone,
          ...(role === 'driver' ? {
            bio,
            make,
            model,
            color,
            registration_number: registrationNumber,
            passenger_seats: Number(passengerSeats),
          } : {}),
        }
        await register(role, details)
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to complete your request.')
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    setBusy(true)
    setError('')
    try {
      await signOut()
    } catch (signOutError) {
      setError(signOutError instanceof Error ? signOutError.message : 'Unable to sign out.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section-shell account-section">
      <div className="account-intro">
        <p className="eyebrow"><span className="eyebrow-dot" /> {t('accountIntro')}</p>
        <h1>{user ? `Hello, ${user.display_name.split(' ')[0]}` : t('goodJourneys')}</h1>
        <p>Sign in to book a seat or publish a ride with your own account.</p>
      </div>

      {loading ? <p className="account-note">Checking your session...</p> : user ? (
        <div className="account-panel">
          <div className="account-user-mark"><Icon name="users" /></div>
          <div className="account-user-info">
            <strong>{user.display_name}</strong>
            <span>{user.email}</span>
            <span className="account-role">            {t(user.role)}</span>
          </div>
          <div className="account-actions">
            <Link className="text-link" to={user.role === 'driver' ? '/create-trip' : '/trips'}>
              {user.role === 'driver' ? 'Publish a ride' : 'Find a ride'} <Icon name="arrow" />
            </Link>
            <button className="retry-button" disabled={busy} onClick={logout} type="button">
              {busy ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
          {error && <p className="account-error" role="alert">{error}</p>}
        </div>
      ) : (
        <div className="account-panel account-form-panel">
          <div className="account-mode" role="tablist" aria-label="Account action">
            <button aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError('') }} role="tab" type="button">{t('signIn')}</button>
            <button aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError('') }} role="tab" type="button">{t('createAccount')}</button>
          </div>

          {mode === 'register' && (
            <div className="account-mode account-role-select" role="group" aria-label={t('accountType')}>
              <button aria-pressed={role === 'passenger'} onClick={() => setRole('passenger')} type="button">{t('passenger')}</button>
              <button aria-pressed={role === 'driver'} onClick={() => setRole('driver')} type="button">{t('driver')}</button>
            </div>
          )}

          <form className="account-form" onSubmit={submit}>
            {mode === 'register' && (
              <label>
                {t('fullName')}
                <input autoComplete="name" onChange={(event) => setDisplayName(event.target.value)} required value={displayName} />
              </label>
            )}
            <label>
              {t('emailAddress')}
              <input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
            </label>
            <label>
              {t('password')}
              <input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
            </label>
            {mode === 'register' && (
              <>
                <label>
                  {t('phone')} <span className="field-optional">{t('optional')}</span>
                  <input autoComplete="tel" onChange={(event) => setPhone(event.target.value)} type="tel" value={phone} />
                </label>
                {role === 'driver' && (
                  <>
                    <label>
                      {t('driverBio')}
                      <textarea onChange={(event) => setBio(event.target.value)} required rows={2} value={bio} />
                    </label>
                    <div className="account-form-grid">
                      <label>{t('vehicleMake')}<input onChange={(event) => setMake(event.target.value)} required value={make} /></label>
                      <label>{t('vehicleModel')}<input onChange={(event) => setModel(event.target.value)} required value={model} /></label>
                      <label>{t('vehicleColor')}<input onChange={(event) => setColor(event.target.value)} required value={color} /></label>
                      <label>{t('registrationNumber')}<input onChange={(event) => setRegistrationNumber(event.target.value)} required value={registrationNumber} /></label>
                      <label>{t('passengerSeats')}<input max={8} min={1} onChange={(event) => setPassengerSeats(event.target.value)} required type="number" value={passengerSeats} /></label>
                    </div>
                  </>
                )}
              </>
            )}
            {error && <p className="account-error" role="alert">{error}</p>}
            <button className="search-button account-submit" disabled={busy} type="submit">
              {busy ? 'Please wait...' : mode === 'login' ? t('signIn') : `${t('createAccount')} · ${t(role)}`}
            </button>
          </form>
        </div>
      )}
    </section>
  )
}