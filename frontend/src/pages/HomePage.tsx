import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { getToday } from '../lib/api'
import { useLanguage } from '../lib/language'

const popularRoutes = [
  { from: 'Chennai', to: 'Madurai', note: 'A popular route to the south' },
  { from: 'Chennai', to: 'Coimbatore', note: 'A popular route to the west' },
  { from: 'Chennai', to: 'Trichy', note: 'A popular route through Tamil Nadu' },
]

const steps = [
  { number: '01', title: 'Choose your route', copy: 'Enter where you’re going and when you’d like to travel.' },
  { number: '02', title: 'Find your ride', copy: 'Explore available options and choose what works for you.' },
  { number: '03', title: 'Share the journey', copy: 'Meet your fellow travellers and enjoy the road together.' },
]

export default function HomePage() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [origin, setOrigin] = useState('')
  const [destination, setDestination] = useState('')
  const [travelDate, setTravelDate] = useState('')
  const [passengers, setPassengers] = useState('1')

  const chooseRoute = (from: string, to: string) => {
    setOrigin(from)
    setDestination(to)
    document.getElementById('search')?.scrollIntoView({ behavior: 'smooth' })
  }

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const params = new URLSearchParams()
    if (origin.trim()) params.set('origin', origin.trim())
    if (destination.trim()) params.set('destination', destination.trim())
    if (travelDate) params.set('date', travelDate)
    if (passengers) params.set('seats', passengers)
    navigate(`/trips?${params.toString()}`)
  }

  return (
    <>
      <section aria-labelledby="hero-title" className="hero-section" id="home">
        <div className="hero-shell">
          <div className="hero-copy">
            <p className="eyebrow"><span className="eyebrow-dot" /> {t('heroEyebrow')}</p>
            <h1 id="hero-title">Your journey.<br /><span>Shared.</span></h1>
            <p className="hero-description">
              {t('heroDescription')}
            </p>
            <a className="text-link" href="#how-it-works">{t('discover')} <Icon name="arrow" /></a>
          </div>
          <div aria-hidden="true" className="hero-art">
            <div className="art-orbit art-orbit-one" />
            <div className="art-orbit art-orbit-two" />
            <div className="art-sun" />
            <div className="art-route">
              <span className="art-route-point art-route-start" />
              <span className="art-route-point art-route-end" />
              <span className="art-route-car">✦</span>
            </div>
            <div className="art-label art-label-start"><span /> Chennai</div>
            <div className="art-label art-label-end"><span /> Your next stop</div>
            <div className="art-caption"><Icon name="spark" /> Good roads. Good company.</div>
          </div>
        </div>

        <div className="search-wrap" id="search">
          <form aria-label="Search for a shared ride" className="search-card" id="ride-search-form" onSubmit={submitSearch}>
            <div className="field-group">
              <label htmlFor="origin"><Icon name="pin" /> {t('leavingFrom')}</label>
              <input id="origin" onChange={(event) => setOrigin(event.target.value)} placeholder={t('cityTown')} value={origin} />
            </div>
            <div className="field-group">
              <label htmlFor="destination"><Icon name="pin" /> {t('goingTo')}</label>
              <input id="destination" onChange={(event) => setDestination(event.target.value)} placeholder={t('whereTo')} value={destination} />
            </div>
            <div className="field-group">
              <label htmlFor="date"><Icon name="calendar" /> {t('travelDate')}</label>
              <input id="date" min={getToday()} onChange={(event) => setTravelDate(event.target.value)} type="date" value={travelDate} />
            </div>
            <div className="field-group passenger-field">
              <label htmlFor="passengers"><Icon name="users" /> {t('passengers')}</label>
              <select id="passengers" onChange={(event) => setPassengers(event.target.value)} value={passengers}>
                {[1, 2, 3, 4, 5, 6].map((count) => (
                  <option key={count} value={count}>{count} {count === 1 ? 'passenger' : 'passengers'}</option>
                ))}
              </select>
            </div>
            <button className="search-button" type="submit">
              {t('searchRides')} <Icon name="arrow" />
            </button>
          </form>
        </div>
      </section>

      <section aria-labelledby="routes-title" className="routes-section" id="routes">
        <div className="section-shell">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Go somewhere good</p>
              <h2 id="routes-title">{t('popularRoutes')}</h2>
            </div>
            <p>Start with a well-travelled route. Your next shared ride could be just around the corner.</p>
          </div>
          <div className="route-grid">
            {popularRoutes.map((route) => (
              <article className="route-card" key={route.to}>
                <div className="route-visual" aria-hidden="true">
                  <span className="route-visual-line" />
                  <span className="route-visual-dot route-dot-start" />
                  <span className="route-visual-dot route-dot-end" />
                  <Icon className="route-visual-icon" name="route" />
                </div>
                <div className="route-card-body">
                  <div className="route-cities"><span>{route.from}</span><Icon name="arrow" /><span>{route.to}</span></div>
                  <p>{route.note}</p>
                  <button aria-label={`Search rides from ${route.from} to ${route.to}`} className="route-action" onClick={() => chooseRoute(route.from, route.to)} type="button">
                    Explore this route <Icon name="arrow" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="how-section section-shell" id="how-it-works">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Simple by design</p>
            <h2 id="how-title">A few steps. A better trip.</h2>
          </div>
          <p>Carpooling should feel easy from the first search to the final stop.</p>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span>
              <div className="step-rule" />
              <h3>{step.number === '01' ? t('chooseRoute') : step.number === '02' ? t('findRideStep') : t('shareJourney')}</h3>
              <p>{step.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="safety-title" className="safety-section" id="safety">
        <div className="section-shell safety-inner">
          <div className="safety-icon"><Icon name="shield" /></div>
          <div className="safety-copy">
            <p className="eyebrow">Travel thoughtfully</p>
            <h2 id="safety-title">A good trip starts with trust.</h2>
            <p>Take a moment to review the trip details, get to know the people you’ll be travelling with, and share your plans with someone you trust.</p>
            <a className="text-link" href="#how-it-works">A few helpful tips <Icon name="arrow" /></a>
          </div>
          <div className="safety-points">
            <p><Icon name="check" /> Confirm the details before you go</p>
            <p><Icon name="check" /> Keep someone you trust in the loop</p>
            <p><Icon name="check" /> Choose a comfortable meeting point</p>
          </div>
        </div>
      </section>
    </>
  )
}
