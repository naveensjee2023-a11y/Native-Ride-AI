import { Routes, Route } from 'react-router-dom'
import { SiteHeader, SiteFooter } from './components/SiteLayout'
import HomePage from './pages/HomePage'
import TripsPage from './pages/TripsPage'
import TripDetailsPage from './pages/TripDetailsPage'
import MyBookingsPage from './pages/MyBookingsPage'
import CreateTripPage from './pages/CreateTripPage'
import AccountPage from './pages/AccountPage'
import NotificationsPage from './pages/NotificationsPage'
import AdminPage from './pages/AdminPage'
import { AuthProvider } from './lib/auth'
import { LanguageProvider } from './lib/language'
import './App.css'

function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <div className="min-h-screen bg-white text-ink">
          <SiteHeader />
          <main>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/trips" element={<TripsPage />} />
              <Route path="/trips/:tripId" element={<TripDetailsPage />} />
              <Route path="/my-bookings" element={<MyBookingsPage />} />
              <Route path="/create-trip" element={<CreateTripPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/admin" element={<AdminPage />} />
              <Route path="/account" element={<AccountPage />} />
            </Routes>
          </main>
          <SiteFooter />
        </div>
      </AuthProvider>
    </LanguageProvider>
  )
}

export default App
