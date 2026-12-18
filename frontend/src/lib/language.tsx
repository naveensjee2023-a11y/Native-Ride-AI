import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type Language = 'en' | 'ta'

const translations: Record<Language, Record<string, string>> = {
  en: {
    home: 'Home',
    searchTrips: 'Search trips',
    bookings: 'My Bookings',
    createTrip: 'Create trip',
    notifications: 'Notifications',
    admin: 'Admin dashboard',
    signOut: 'Sign out',
    account: 'Account',
    findRide: 'Find your ride',
    leavingFrom: 'Leaving from',
    goingTo: 'Going to',
    travelDate: 'Travel date',
    passengers: 'Passengers',
    pickupPreference: 'Preferred pickup',
    dropoffPreference: 'Preferred drop-off',
    festival: 'Festival trip',
    anyFestival: 'Any festival',
    pongal: 'Pongal',
    diwali: 'Diwali',
    english: 'English',
    tamil: 'தமிழ்',
    offerRide: 'Offer a ride',
    driverAccountRequired: 'A driver account is required',
    departureTimeUtc: 'Departure time (UTC)',
    totalSeats: 'Total seats',
    sharedFuel: 'Shared fuel expense (₹)',
    sharedTolls: 'Shared toll expense (₹)',
    sharedParking: 'Shared parking expense (₹)',
    stopovers: 'Route stopovers (comma-separated)',
    festivalTag: 'Festival trip label',
    publishTrip: 'Publish trip',
    publishing: 'Publishing...',
    reservations: 'Your reservations',
    loadingAccount: 'Checking your account...',
    loadingBookings: 'Loading bookings...',
    noBookings: 'No bookings yet',
    searchForTrips: 'Search for trips',
    tripDetails: 'Trip details',
    bookTrip: 'Book this trip',
    confirmBooking: 'Confirm booking',
    bookingConfirmed: 'Booking confirmed',
    markCompleted: 'Mark completed',
    cancelTrip: 'Cancel trip',
    reportTrip: 'Report a trip or submit a complaint',
    submitReport: 'Submit report',
    passengerReviews: 'Passenger reviews',
    moderation: 'Moderation dashboard',
    reports: 'Trip reports',
    tripListings: 'Trip listings',
    completed: 'completed',
    cancelled: 'cancelled',
    open: 'open',
    heroEyebrow: 'A better way to get there',
    heroDescription: 'Find people heading your way. Share the ride, split the cost, and make the miles feel shorter.',
    discover: 'Discover how it works',
    cityTown: 'City or town',
    whereTo: 'Where to?',
    searchRides: 'Search rides',
    popularRoutes: 'Popular routes from Chennai',
    chooseRoute: 'Choose your route',
    findRideStep: 'Find your ride',
    shareJourney: 'Share the journey',
    accountIntro: 'Your NativeRide account',
    goodJourneys: 'Good journeys start here.',
    signIn: 'Sign in',
    createAccount: 'Create account',
    fullName: 'Full name',
    emailAddress: 'Email address',
    password: 'Password',
    phone: 'Phone',
    optional: 'Optional',
    driverBio: 'Driver bio',
    vehicleMake: 'Vehicle make',
    vehicleModel: 'Model',
    vehicleColor: 'Color',
    registrationNumber: 'Registration number',
    passengerSeats: 'Passenger seats',
    passenger: 'Passenger',
    driver: 'Driver',
    accountType: 'Account type',
    yourUpdates: 'Your updates',
  },
  ta: {
    home: 'முகப்பு',
    searchTrips: 'பயணங்களைத் தேடுங்கள்',
    bookings: 'எனது முன்பதிவுகள்',
    createTrip: 'பயணத்தை உருவாக்கு',
    notifications: 'அறிவிப்புகள்',
    admin: 'நிர்வாகப் பலகை',
    signOut: 'வெளியேறு',
    account: 'கணக்கு',
    findRide: 'உங்கள் பயணத்தைக் கண்டறியுங்கள்',
    leavingFrom: 'புறப்படும் இடம்',
    goingTo: 'செல்லும் இடம்',
    travelDate: 'பயண தேதி',
    passengers: 'பயணிகள்',
    pickupPreference: 'விருப்பமான ஏற்றுமிடம்',
    dropoffPreference: 'விருப்பமான இறங்குமிடம்',
    festival: 'திருவிழா பயணம்',
    anyFestival: 'எந்த திருவிழாவும்',
    pongal: 'பொங்கல்',
    diwali: 'தீபாவளி',
    english: 'English',
    tamil: 'தமிழ்',
    offerRide: 'பயணத்தை வழங்குங்கள்',
    driverAccountRequired: 'ஓட்டுநர் கணக்கு தேவை',
    departureTimeUtc: 'புறப்படும் நேரம் (UTC)',
    totalSeats: 'மொத்த இருக்கைகள்',
    sharedFuel: 'பகிரப்பட்ட எரிபொருள் செலவு (₹)',
    sharedTolls: 'பகிரப்பட்ட சுங்கச்சாவடி செலவு (₹)',
    sharedParking: 'பகிரப்பட்ட நிறுத்துமிட செலவு (₹)',
    stopovers: 'வழித்தட இடைநிறுத்தங்கள் (கமாவால் பிரிக்கவும்)',
    festivalTag: 'திருவிழா பயண குறிச்சொல்',
    publishTrip: 'பயணத்தை வெளியிடு',
    publishing: 'வெளியிடப்படுகிறது...',
    reservations: 'உங்கள் முன்பதிவுகள்',
    loadingAccount: 'உங்கள் கணக்கைச் சரிபார்க்கிறது...',
    loadingBookings: 'முன்பதிவுகள் ஏற்றப்படுகின்றன...',
    noBookings: 'இன்னும் முன்பதிவுகள் இல்லை',
    searchForTrips: 'பயணங்களைத் தேடுங்கள்',
    tripDetails: 'பயண விவரங்கள்',
    bookTrip: 'இந்தப் பயணத்தை முன்பதிவு செய்',
    confirmBooking: 'முன்பதிவை உறுதிசெய்',
    bookingConfirmed: 'முன்பதிவு உறுதிசெய்யப்பட்டது',
    markCompleted: 'நிறைவடைந்ததாகக் குறி',
    cancelTrip: 'பயணத்தை ரத்து செய்',
    reportTrip: 'பயணத்தைப் புகாரளிக்கவும் அல்லது குறை தெரிவிக்கவும்',
    submitReport: 'புகாரைச் சமர்ப்பி',
    passengerReviews: 'பயணிகள் மதிப்புரைகள்',
    moderation: 'நிர்வாகப் பலகை',
    reports: 'பயணப் புகார்கள்',
    tripListings: 'பயணப் பட்டியல்கள்',
    completed: 'நிறைவடைந்தது',
    cancelled: 'ரத்து செய்யப்பட்டது',
    open: 'திறந்துள்ளது',
    heroEyebrow: 'செல்ல சிறந்த வழி',
    heroDescription: 'உங்கள் வழியில் செல்லும் பயணிகளைக் கண்டறியுங்கள். பயணத்தையும் செலவையும் பகிர்ந்து கொள்ளுங்கள்.',
    discover: 'இது எப்படி செயல்படுகிறது',
    cityTown: 'நகரம் அல்லது ஊர்',
    whereTo: 'எங்கே செல்ல வேண்டும்?',
    searchRides: 'பயணங்களைத் தேடு',
    popularRoutes: 'சென்னையிலிருந்து பிரபலமான வழித்தடங்கள்',
    chooseRoute: 'உங்கள் வழித்தடத்தைத் தேர்ந்தெடுக்கவும்',
    findRideStep: 'உங்கள் பயணத்தைக் கண்டறியுங்கள்',
    shareJourney: 'பயணத்தைப் பகிருங்கள்',
    accountIntro: 'உங்கள் NativeRide கணக்கு',
    goodJourneys: 'நல்ல பயணங்கள் இங்கே தொடங்குகின்றன.',
    signIn: 'உள்நுழை',
    createAccount: 'கணக்கை உருவாக்கு',
    fullName: 'முழுப் பெயர்',
    emailAddress: 'மின்னஞ்சல் முகவரி',
    password: 'கடவுச்சொல்',
    phone: 'தொலைபேசி',
    optional: 'விருப்பத்தேர்வு',
    driverBio: 'ஓட்டுநர் அறிமுகம்',
    vehicleMake: 'வாகன நிறுவனம்',
    vehicleModel: 'மாதிரி',
    vehicleColor: 'நிறம்',
    registrationNumber: 'பதிவு எண்',
    passengerSeats: 'பயணி இருக்கைகள்',
    passenger: 'பயணி',
    driver: 'ஓட்டுநர்',
    accountType: 'கணக்கு வகை',
    yourUpdates: 'உங்கள் அறிவிப்புகள்',
  },
}

type LanguageContextValue = {
  language: Language
  setLanguage: (language: Language) => void
  t: (key: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    try {
      return localStorage.getItem('nativeride.language') === 'ta' ? 'ta' : 'en'
    } catch {
      return 'en'
    }
  })
  useEffect(() => {
    document.documentElement.lang = language === 'ta' ? 'ta' : 'en'
  }, [language])
  const value = useMemo<LanguageContextValue>(() => ({
    language,
    setLanguage(nextLanguage) {
      setLanguageState(nextLanguage)
      try {
        localStorage.setItem('nativeride.language', nextLanguage)
      } catch {
        // Language choice remains available for this page if storage is unavailable.
      }
      document.documentElement.lang = nextLanguage === 'ta' ? 'ta' : 'en'
    },
    t: (key) => translations[language][key] ?? key,
  }), [language])
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage() {
  const context = useContext(LanguageContext)
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider.')
  return context
}
