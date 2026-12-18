import { Link, NavLink } from 'react-router-dom'
import { Icon } from './Icon'
import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'

export function SiteHeader() {
  const { user, loading, signOut } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  return (
    <header className="site-header">
      <nav aria-label="Main navigation" className="nav-shell">
        <Link aria-label="NativeRide home" className="brand" to="/" onClick={closeMenu}>
          <span className="brand-mark"><Icon name="route" /></span>
          <span>native<span className="brand-light">ride</span></span>
        </Link>
        <button
          aria-expanded={menuOpen}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="menu-toggle"
          onClick={() => setMenuOpen((open) => !open)}
          type="button"
        >
          <Icon name={menuOpen ? 'close' : 'menu'} />
        </button>
        <div className={`nav-links${menuOpen ? ' nav-links-open' : ''}`}>
          <NavLink to="/" onClick={closeMenu}>{t('home')}</NavLink>
          <NavLink to="/trips" onClick={closeMenu}>{t('searchTrips')}</NavLink>
          <NavLink to="/my-bookings" onClick={closeMenu}>{t('bookings')}</NavLink>
          <NavLink to="/create-trip" onClick={closeMenu}>{t('createTrip')}</NavLink>
          {!loading && user && <NavLink to="/notifications" onClick={closeMenu}>{t('notifications')}</NavLink>}
          {!loading && user?.is_admin && <NavLink to="/admin" onClick={closeMenu}>{t('admin')}</NavLink>}
          <label className="language-select">
            <span className="sr-only">Language</span>
            <select
              aria-label="Language"
              onChange={(event) => setLanguage(event.target.value === 'ta' ? 'ta' : 'en')}
              value={language}
            >
              <option value="en">{t('english')}</option>
              <option value="ta">{t('tamil')}</option>
            </select>
          </label>
          {!loading && user && <button className="nav-account" onClick={() => { void signOut(); closeMenu() }} type="button">{t('signOut')}</button>}
          <Link className="nav-cta" to="/account" onClick={closeMenu}>{loading ? t('account') : user ? user.display_name.split(' ')[0] : t('account')} <Icon name="arrow" /></Link>
        </div>
      </nav>
    </header>
  )
}

export function SiteFooter() {
  const currentYear = new Date().getFullYear()
  return (
    <footer className="site-footer" id="footer">
      <div className="section-shell footer-main">
        <div className="footer-brand-block">
          <Link aria-label="NativeRide home" className="brand footer-brand" to="/">
            <span className="brand-mark"><Icon name="route" /></span>
            <span>native<span className="brand-light">ride</span></span>
          </Link>
          <p>Better journeys happen together.</p>
        </div>
        <div className="footer-links">
          <Link to="/">About</Link>
          <a href="#safety">Help</a>
          <a href="#terms">Terms</a>
          <a href="#privacy">Privacy</a>
        </div>
      </div>
      <div className="section-shell footer-bottom">
        <p>© {currentYear} NativeRide</p>
        <p><span id="terms">Terms</span> and <span id="privacy">Privacy</span> details will be available before launch.</p>
      </div>
    </footer>
  )
}
