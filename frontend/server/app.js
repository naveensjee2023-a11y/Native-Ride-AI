import bcrypt from 'bcryptjs'
import express from 'express'
import session from 'express-session'
import { createHash, randomBytes } from 'node:crypto'
import { newId } from './db.js'
import { calculateSharedCost, festivalFilter, matchRoute, matchTrips } from './matching.js'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const ISO_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(32).toString('hex'), 12)

class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

class SqliteSessionStore extends session.Store {
  constructor(db) {
    super()
    this.db = db
    db.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid_hash TEXT PRIMARY KEY,
        sess TEXT NOT NULL,
        expires INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions (expires);
    `)
  }

  hashSessionId(sessionId) {
    return createHash('sha256').update(sessionId).digest('hex')
  }

  get(sessionId, callback) {
    try {
      const row = this.db.prepare('SELECT sess, expires FROM sessions WHERE sid_hash = ?')
        .get(this.hashSessionId(sessionId))
      if (!row) {
        callback(null, null)
        return
      }
      if (row.expires <= Date.now()) {
        this.db.prepare('DELETE FROM sessions WHERE sid_hash = ?').run(this.hashSessionId(sessionId))
        callback(null, null)
        return
      }
      callback(null, JSON.parse(row.sess))
    } catch (error) {
      callback(error)
    }
  }

  set(sessionId, value, callback = () => {}) {
    try {
      const expires = value.cookie?.expires
        ? new Date(value.cookie.expires).getTime()
        : Date.now() + (value.cookie?.maxAge ?? 0)
      this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
      this.db.prepare(`
        INSERT INTO sessions (sid_hash, sess, expires) VALUES (?, ?, ?)
        ON CONFLICT(sid_hash) DO UPDATE SET sess = excluded.sess, expires = excluded.expires
      `).run(this.hashSessionId(sessionId), JSON.stringify(value), expires)
      callback(null)
    } catch (error) {
      callback(error)
    }
  }

  touch(sessionId, value, callback = () => {}) {
    try {
      const expires = value.cookie?.expires
        ? new Date(value.cookie.expires).getTime()
        : Date.now() + (value.cookie?.maxAge ?? 0)
      this.db.prepare('DELETE FROM sessions WHERE expires <= ?').run(Date.now())
      this.db.prepare('UPDATE sessions SET expires = ? WHERE sid_hash = ?')
        .run(expires, this.hashSessionId(sessionId))
      callback(null)
    } catch (error) {
      callback(error)
    }
  }

  destroy(sessionId, callback = () => {}) {
    try {
      this.db.prepare('DELETE FROM sessions WHERE sid_hash = ?').run(this.hashSessionId(sessionId))
      callback(null)
    } catch (error) {
      callback(error)
    }
  }
}

function requireUuid(value, field) {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) {
    throw new ApiError(400, `${field} must be a valid UUID.`)
  }
  return value
}

function requireText(value, field, maxLength) {
  if (typeof value !== 'string') throw new ApiError(400, `${field} must be a string.`)
  const result = value.trim()
  if (!result || result.length > maxLength) {
    throw new ApiError(400, `${field} is required and must be at most ${maxLength} characters.`)
  }
  return result
}

function requirePassword(value) {
  if (typeof value !== 'string' || value.length > 128
    || value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    throw new ApiError(400, 'password must contain 8 to 128 characters and include both letters and numbers.')
  }
  return value
}

function optionalPhone(value) {
  if (value === undefined || value === null || value === '') return null
  if (typeof value !== 'string' || value.trim().length > 30 || value.trim().length < 5) {
    throw new ApiError(400, 'phone must be between 5 and 30 characters.')
  }
  return value.trim()
}

function requirePositiveInteger(value, field, maximum = 8) {
  if (!Number.isSafeInteger(value) || value < 1 || value > maximum) {
    throw new ApiError(400, `${field} must be a whole number between 1 and ${maximum}.`)
  }
  return value
}

function requireNonNegativeAmount(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1_000_000) {
    throw new ApiError(400, `${field} must be a number between 0 and 1000000.`)
  }
  if (Number(value.toFixed(2)) !== value) {
    throw new ApiError(400, `${field} may have at most two decimal places.`)
  }
  return value
}

function tripCost(body, totalSeats, currentTrip = null) {
  const hasExpenseField = ['fuel_cost', 'toll_cost', 'parking_cost']
    .some((field) => body[field] !== undefined)
  if (body.estimated_cost_per_passenger !== undefined && hasExpenseField) {
    throw new ApiError(400, 'Use either the legacy per-passenger estimate or the shared expense fields, not both.')
  }
  if (body.estimated_cost_per_passenger !== undefined) {
    const estimatedCost = requireNonNegativeAmount(
      body.estimated_cost_per_passenger,
      'estimated_cost_per_passenger',
    )
    return {
      estimatedCost,
      fuelCost: currentTrip?.fuel_cost ?? 0,
      tollCost: currentTrip?.toll_cost ?? 0,
      parkingCost: currentTrip?.parking_cost ?? 0,
      costDetailsAvailable: currentTrip?.cost_details_available ?? 0,
    }
  }
  if (!hasExpenseField && !currentTrip) {
    throw new ApiError(400, 'Provide fuel_cost, toll_cost, and parking_cost to calculate a transparent estimate.')
  }
  const fuelCost = body.fuel_cost === undefined
    ? (currentTrip?.fuel_cost ?? 0)
    : requireNonNegativeAmount(body.fuel_cost, 'fuel_cost')
  const tollCost = body.toll_cost === undefined
    ? (currentTrip?.toll_cost ?? 0)
    : requireNonNegativeAmount(body.toll_cost, 'toll_cost')
  const parkingCost = body.parking_cost === undefined
    ? (currentTrip?.parking_cost ?? 0)
    : requireNonNegativeAmount(body.parking_cost, 'parking_cost')
  const estimate = calculateSharedCost({
    fuel: fuelCost,
    tolls: tollCost,
    parking: parkingCost,
  }, totalSeats)
  return {
    estimatedCost: estimate.perPassenger,
    fuelCost,
    tollCost,
    parkingCost,
    costDetailsAvailable: 1,
  }
}

function requireDateTime(value, field, mustBeFuture = false) {
  if (typeof value !== 'string' || !ISO_DATETIME_PATTERN.test(value) || !Number.isFinite(Date.parse(value))) {
    throw new ApiError(400, `${field} must be a valid ISO 8601 date-time with a timezone.`)
  }
  const datePart = value.slice(0, 10)
  const parsedDate = new Date(`${datePart}T00:00:00Z`)
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== datePart) {
    throw new ApiError(400, `${field} must be a valid ISO 8601 date-time with a timezone.`)
  }
  const date = new Date(value)
  if (mustBeFuture && date.getTime() <= Date.now()) {
    throw new ApiError(400, `${field} must be in the future.`)
  }
  return date.toISOString()
}

function validateStops(stops, departureAt) {
  if (stops === undefined) return []
  if (!Array.isArray(stops) || stops.length > 20) {
    throw new ApiError(400, 'stops must be an array containing no more than 20 stops.')
  }
  let previousArrival = departureAt
  return stops.map((stop, index) => {
    if (!stop || typeof stop !== 'object' || Array.isArray(stop)) {
      throw new ApiError(400, `stops[${index}] must be an object.`)
    }
    const allowed = new Set(['location', 'estimated_arrival_at'])
    if (Object.keys(stop).some((key) => !allowed.has(key))) {
      throw new ApiError(400, `stops[${index}] contains an unsupported field.`)
    }
    const estimatedArrivalAt = stop.estimated_arrival_at === undefined
      ? null
      : requireDateTime(stop.estimated_arrival_at, `stops[${index}].estimated_arrival_at`)
    if (estimatedArrivalAt && Date.parse(estimatedArrivalAt) <= Date.parse(previousArrival)) {
      throw new ApiError(400, `stops[${index}].estimated_arrival_at must be after the previous departure or stop.`)
    }
    if (estimatedArrivalAt) previousArrival = estimatedArrivalAt
    return {
      location: requireText(stop.location, `stops[${index}].location`, 120),
      estimatedArrivalAt,
    }
  })
}

function requireOnlyKeys(body, keys) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ApiError(400, 'Request body must be a JSON object.')
  }
  const unsupported = Object.keys(body).find((key) => !keys.includes(key))
  if (unsupported) throw new ApiError(400, `Unsupported field: ${unsupported}.`)
}

function addStops(db, tripId, stops) {
  const insertStop = db.prepare(`
    INSERT INTO trip_stops (stop_id, trip_id, stop_order, location, estimated_arrival_at)
    VALUES (?, ?, ?, ?, ?)
  `)
  stops.forEach((stop, index) => {
    insertStop.run(newId(), tripId, index + 1, stop.location, stop.estimatedArrivalAt)
  })
}

function tripById(db, tripId) {
  const trip = db.prepare(`
    SELECT t.*, u.display_name AS driver_name
    FROM trips t
    JOIN driver_profiles d ON d.driver_id = t.driver_id
    JOIN users u ON u.user_id = d.user_id
    WHERE t.trip_id = ?
  `).get(tripId)
  if (!trip) throw new ApiError(404, 'Trip not found.')
  trip.stops = db.prepare(`
    SELECT stop_id, stop_order, location, estimated_arrival_at
    FROM trip_stops WHERE trip_id = ? ORDER BY stop_order
  `).all(tripId)
  trip.driver_rating = db.prepare(`
    SELECT round(avg(rating), 2) AS average, count(*) AS review_count
    FROM reviews WHERE driver_id = ?
  `).get(trip.driver_id)
  trip.reviews = db.prepare(`
    SELECT r.rating, r.comment, r.created_at, u.display_name AS passenger_name
    FROM reviews r JOIN users u ON u.user_id = r.passenger_id
    WHERE r.trip_id = ? ORDER BY r.created_at DESC LIMIT 20
  `).all(tripId)
  return trip
}

function bookingById(db, bookingId) {
  const booking = db.prepare(`
    SELECT b.*, t.origin, t.destination, t.departure_at, t.driver_id, t.status AS trip_status,
           EXISTS(SELECT 1 FROM reviews r WHERE r.booking_id = b.booking_id) AS has_review
    FROM bookings b JOIN trips t ON t.trip_id = b.trip_id
    WHERE b.booking_id = ?
  `).get(bookingId)
  if (!booking) throw new ApiError(404, 'Booking not found.')
  return booking
}

function sanitizeUser(user) {
  if (!user) return null
  const { password_hash: _password_hash, ...safeUser } = user
  return safeUser
}

function adminEmails() {
  return new Set((process.env.ADMIN_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLocaleLowerCase('en-IN'))
    .filter(Boolean))
}

function createSessionUser(user) {
  return { ...sanitizeUser(user), is_admin: adminEmails().has(user.email.toLocaleLowerCase('en-IN')) }
}

function establishSession(request, user) {
  return new Promise((resolve, reject) => {
    request.session.regenerate((regenerateError) => {
      if (regenerateError) {
        reject(regenerateError)
        return
      }
      request.session.user = createSessionUser(user)
      request.session.save((saveError) => {
        if (saveError) reject(saveError)
        else resolve(request.session.user)
      })
    })
  })
}

function profileForUser(db, user) {
  const profile = createSessionUser(user)
  if (profile.role === 'driver') {
    profile.driver_profile = db.prepare(`
      SELECT driver_id, bio, created_at FROM driver_profiles WHERE user_id = ?
    `).get(profile.user_id) ?? null
    profile.vehicle = profile.driver_profile
      ? db.prepare(`
        SELECT vehicle_id, make, model, color, registration_number, passenger_seats
        FROM vehicles WHERE driver_id = ?
      `).get(profile.driver_profile.driver_id) ?? null
      : null
  }
  return profile
}

export function createApp(db, { sessionSecret = process.env.SESSION_SECRET } = {}) {
  if (typeof sessionSecret !== 'string' || Buffer.byteLength(sessionSecret) < 32
    || sessionSecret === 'change-this-to-a-long-random-secret') {
    throw new Error('SESSION_SECRET must be set to a random value of at least 32 bytes.')
  }
  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '32kb', strict: true }))
  app.use('/api', (request, response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      next()
      return
    }
    const origin = request.get('origin')
    if (!origin) {
      next()
      return
    }
    let parsedOrigin
    try {
      parsedOrigin = new URL(origin)
    } catch {
      response.status(403).json({ error: 'Cross-origin requests are not allowed.' })
      return
    }
    const expectedProtocol = request.protocol === 'https' ? 'https:' : 'http:'
    if (parsedOrigin.host !== request.get('host') || parsedOrigin.protocol !== expectedProtocol) {
      response.status(403).json({ error: 'Cross-origin requests are not allowed.' })
      return
    }
    next()
  })
  app.use('/api/auth', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })
  const isProduction = process.env.NODE_ENV === 'production'
  const sessionCookieName = isProduction ? '__Host-nativeride.sid' : 'nativeride.sid'
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
  app.use(session({
    name: sessionCookieName,
    secret: sessionSecret,
    store: new SqliteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: isProduction,
      path: '/',
      maxAge: 1000 * 60 * 60 * 8,
    },
  }))

  function requireAuth(request, response, next) {
    if (!request.session?.user) {
      response.status(401).json({ error: 'Authentication required. Please log in.' })
      return
    }
    next()
  }

  function requireRole(role) {
    return (request, response, next) => {
      if (!request.session?.user) {
        response.status(401).json({ error: 'Authentication required. Please log in.' })
        return
      }
      if (request.session.user.role !== role) {
        response.status(403).json({ error: `Only ${role} accounts can access this route.` })
        return
      }
      next()
    }
  }

  function requireAdmin(request, response, next) {
    if (!request.session?.user) {
      response.status(401).json({ error: 'Authentication required. Please log in.' })
      return
    }
    if (!adminEmails().has(request.session.user.email.toLocaleLowerCase('en-IN'))) {
      response.status(403).json({ error: 'Administrative access is not enabled for this account.' })
      return
    }
    next()
  }

  function addNotification(userId, type, message, relatedId) {
    db.prepare(`
      INSERT INTO notifications (notification_id, user_id, notification_type, message, related_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(newId(), userId, type, message, relatedId, new Date().toISOString())
  }

  function transitionTripStatus(trip, nextStatus, allowReopen = false) {
    if (nextStatus === trip.status) return
    if (trip.status !== 'open' && !(allowReopen && trip.status === 'cancelled' && nextStatus === 'open')) {
      throw new ApiError(409, 'Only open trips can change status.')
    }
    if (nextStatus === 'completed' && Date.parse(trip.departure_at) > Date.now()) {
      throw new ApiError(409, 'A trip can only be marked completed after its departure time.')
    }
    const updateStatus = db.transaction(() => {
      if (nextStatus === 'open') {
        const reservedSeats = db.prepare(`
          SELECT coalesce(sum(seats), 0) AS total
          FROM bookings WHERE trip_id = ? AND status = 'confirmed'
        `).get(trip.trip_id).total
        if (reservedSeats > trip.total_seats) {
          throw new ApiError(409, 'This trip cannot be reopened because confirmed bookings exceed its capacity.')
        }
        db.prepare(`
          UPDATE trips SET status = 'open', available_seats = total_seats - ? WHERE trip_id = ?
        `).run(reservedSeats, trip.trip_id)
        return
      }
      db.prepare('UPDATE trips SET status = ? WHERE trip_id = ?').run(nextStatus, trip.trip_id)
      const activeBookings = db.prepare(`
        SELECT booking_id, passenger_id FROM bookings
        WHERE trip_id = ? AND status = 'confirmed'
      `).all(trip.trip_id)
      if (nextStatus === 'cancelled') {
        db.prepare("UPDATE bookings SET status = 'cancelled' WHERE trip_id = ? AND status = 'confirmed'")
          .run(trip.trip_id)
      }
      for (const booking of activeBookings) {
        addNotification(
          booking.passenger_id,
          nextStatus === 'cancelled' ? 'cancellation' : 'trip_status',
          nextStatus === 'cancelled'
            ? 'Your booking was cancelled because the driver cancelled the trip.'
            : 'Your trip has been marked completed. You can now leave a review.',
          booking.booking_id,
        )
      }
    })
    updateStatus.immediate()
  }

  app.get('/api/health', (_request, response) => {
    db.prepare('SELECT 1').get()
    response.json({ status: 'ok', database: 'ok' })
  })

  app.post('/api/auth/register/passenger', async (request, response) => {
    requireOnlyKeys(request.body, ['display_name', 'email', 'password', 'phone'])
    const displayName = requireText(request.body.display_name, 'display_name', 100)
    const email = requireText(request.body.email, 'email', 254).toLowerCase()
    if (!EMAIL_PATTERN.test(email)) {
      throw new ApiError(400, 'email must be a valid email address.')
    }
    const password = requirePassword(request.body.password)
    const phone = optionalPhone(request.body.phone)
    const existing = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)
    if (existing) {
      throw new ApiError(409, 'An account with that email already exists.')
    }

    const createdAt = new Date().toISOString()
    const userId = newId()
    const passwordHash = await bcrypt.hash(password, 12)

    db.prepare(`
      INSERT INTO users (user_id, display_name, email, phone, password_hash, role, is_sample, created_at)
      VALUES (?, ?, ?, ?, ?, 'passenger', 0, ?)
    `).run(userId, displayName, email, phone, passwordHash, createdAt)

    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId)
    await establishSession(request, user)
    response.status(201).json({ message: 'Passenger registered successfully.', user: profileForUser(db, user) })
  })

  app.post('/api/auth/register/driver', async (request, response) => {
    requireOnlyKeys(request.body, ['display_name', 'email', 'password', 'phone', 'bio', 'make', 'model', 'color', 'registration_number', 'passenger_seats'])
    const displayName = requireText(request.body.display_name, 'display_name', 100)
    const email = requireText(request.body.email, 'email', 254).toLowerCase()
    if (!EMAIL_PATTERN.test(email)) {
      throw new ApiError(400, 'email must be a valid email address.')
    }
    const password = requirePassword(request.body.password)
    const phone = optionalPhone(request.body.phone)
    const bio = request.body.bio === undefined || request.body.bio === ''
      ? ''
      : requireText(request.body.bio, 'bio', 500)
    const make = requireText(request.body.make, 'make', 60)
    const model = requireText(request.body.model, 'model', 60)
    const color = requireText(request.body.color, 'color', 40)
    const registrationNumber = requireText(request.body.registration_number, 'registration_number', 40)
    const passengerSeats = requirePositiveInteger(Number(request.body.passenger_seats), 'passenger_seats', 8)

    const existing = db.prepare('SELECT 1 FROM users WHERE email = ?').get(email)
    if (existing) {
      throw new ApiError(409, 'An account with that email already exists.')
    }
    const existingVehicle = db.prepare('SELECT 1 FROM vehicles WHERE registration_number = ?').get(registrationNumber)
    if (existingVehicle) {
      throw new ApiError(409, 'A vehicle with that registration number already exists.')
    }

    const createdAt = new Date().toISOString()
    const userId = newId()
    const driverId = newId()
    const vehicleId = newId()
    const passwordHash = await bcrypt.hash(password, 12)

    db.transaction(() => {
      db.prepare(`
        INSERT INTO users (user_id, display_name, email, phone, password_hash, role, is_sample, created_at)
        VALUES (?, ?, ?, ?, ?, 'driver', 0, ?)
      `).run(userId, displayName, email, phone, passwordHash, createdAt)
      db.prepare(`
        INSERT INTO driver_profiles (driver_id, user_id, bio, created_at)
        VALUES (?, ?, ?, ?)
      `).run(driverId, userId, bio, createdAt)
      db.prepare(`
        INSERT INTO vehicles (vehicle_id, driver_id, make, model, color, registration_number, passenger_seats, is_sample, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
      `).run(vehicleId, driverId, make, model, color, registrationNumber, passengerSeats, createdAt)
    })()

    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId)
    await establishSession(request, user)
    response.status(201).json({ message: 'Driver registered successfully.', user: profileForUser(db, user) })
  })

  app.post('/api/auth/login', async (request, response) => {
    requireOnlyKeys(request.body, ['email', 'password'])
    const email = requireText(request.body.email, 'email', 254).toLowerCase()
    const password = requirePassword(request.body.password)

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    const passwordMatches = await bcrypt.compare(password, user?.password_hash ?? DUMMY_PASSWORD_HASH)
    if (!user || !user.password_hash || !passwordMatches) {
      response.status(401).json({ error: 'Invalid email or password.' })
      return
    }

    await establishSession(request, user)
    response.json({ message: 'Logged in successfully.', user: profileForUser(db, user) })
  })

  app.post('/api/auth/logout', (request, response) => {
    const session = request.session
    if (session) {
      session.destroy((error) => {
        if (error) {
          response.status(500).json({ error: 'Unable to log out right now.' })
          return
        }
        response.clearCookie(sessionCookieName, { path: '/' })
        response.json({ message: 'Logged out successfully.' })
      })
      return
    }
    response.clearCookie(sessionCookieName, { path: '/' })
    response.json({ message: 'Logged out successfully.' })
  })

  app.get('/api/auth/me', requireAuth, (request, response) => {
    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(request.session.user.user_id)
    if (!user) {
      request.session.destroy((error) => {
        if (error) console.error('Unable to destroy stale session:', error)
      })
      response.status(401).json({ error: 'Authentication required. Please log in.' })
      return
    }
    request.session.user = createSessionUser(user)
    response.json({ user: profileForUser(db, user) })
  })

  app.get('/api/users/me', requireAuth, (request, response) => {
    const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(request.session.user.user_id)
    if (!user) throw new ApiError(401, 'Authentication required. Please log in.')
    response.json({ user: profileForUser(db, user) })
  })

  app.get('/api/users/me/trips', requireAuth, requireRole('driver'), (request, response) => {
    const driver = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(request.session.user.user_id)
    if (!driver) {
      response.status(404).json({ error: 'Driver profile not found.' })
      return
    }
    const trips = db.prepare(`
      SELECT t.*, u.display_name AS driver_name
      FROM trips t
      JOIN driver_profiles d ON d.driver_id = t.driver_id
      JOIN users u ON u.user_id = d.user_id
      WHERE t.driver_id = ?
      ORDER BY t.departure_at ASC
      LIMIT 100
    `).all(driver.driver_id)
    response.json({ trips })
  })

  app.get('/api/users/me/bookings', requireAuth, requireRole('passenger'), (request, response) => {
    const bookings = db.prepare(`
      SELECT b.*, t.origin, t.destination, t.departure_at, t.driver_id, t.status AS trip_status,
             EXISTS(SELECT 1 FROM reviews r WHERE r.booking_id = b.booking_id) AS has_review
      FROM bookings b
      JOIN trips t ON t.trip_id = b.trip_id
      WHERE b.passenger_id = ?
      ORDER BY b.created_at DESC
      LIMIT 100
    `).all(request.session.user.user_id)
    response.json({ bookings })
  })

  const listTrips = (request, response) => {
    const where = ["t.status = 'open'", 't.available_seats > 0', 't.departure_at > ?']
    const values = [new Date().toISOString()]
    const origin = request.query.origin
    const destination = request.query.destination
    const date = request.query.date
    const seats = request.query.seats
    const festival = request.query.festival

    if (origin !== undefined) {
      where.push('lower(t.origin) = lower(?)')
      values.push(requireText(origin, 'origin', 120))
    }
    if (destination !== undefined) {
      where.push('lower(t.destination) = lower(?)')
      values.push(requireText(destination, 'destination', 120))
    }
    if (date !== undefined) {
      const parsedDate = typeof date === 'string' ? new Date(`${date}T00:00:00Z`) : new Date(Number.NaN)
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
        throw new ApiError(400, 'date must use YYYY-MM-DD format.')
      }
      where.push('substr(t.departure_at, 1, 10) = ?')
      values.push(date)
    }
    if (seats !== undefined) {
      if (typeof seats !== 'string' || !/^[1-8]$/.test(seats)) {
        throw new ApiError(400, 'seats must be a whole number between 1 and 8.')
      }
      where.push('t.available_seats >= ?')
      values.push(Number(seats))
    }
    if (festival !== undefined) {
      try {
        where.push('t.festival = ?')
        values.push(festivalFilter(festival))
      } catch (error) {
        throw new ApiError(400, error.message)
      }
    }
    const trips = db.prepare(`
      SELECT t.*, u.display_name AS driver_name
      FROM trips t
      JOIN driver_profiles d ON d.driver_id = t.driver_id
      JOIN users u ON u.user_id = d.user_id
      WHERE ${where.join(' AND ')}
      ORDER BY t.departure_at ASC
      LIMIT 100
    `).all(...values)
    response.json({ trips })
  }

  app.get(['/api/trips', '/api/trips/'], listTrips)

  app.get('/api/trips/matches', (request, response) => {
    const origin = requireText(request.query.origin, 'origin', 120)
    const destination = requireText(request.query.destination, 'destination', 120)
    if (origin.toLocaleLowerCase('en-IN') === destination.toLocaleLowerCase('en-IN')) {
      throw new ApiError(400, 'origin and destination must be different.')
    }
    const pickup = request.query.pickup === undefined
      ? origin
      : requireText(request.query.pickup, 'pickup', 120)
    const dropoff = request.query.dropoff === undefined
      ? destination
      : requireText(request.query.dropoff, 'dropoff', 120)
    const departureAt = request.query.departure_at === undefined
      ? undefined
      : requireDateTime(request.query.departure_at, 'departure_at')
    const date = request.query.date
    if (date !== undefined) {
      const parsedDate = typeof date === 'string' ? new Date(`${date}T00:00:00Z`) : new Date(Number.NaN)
      if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)
        || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
        throw new ApiError(400, 'date must use YYYY-MM-DD format.')
      }
    }
    let seats
    if (request.query.seats !== undefined) {
      if (typeof request.query.seats !== 'string' || !/^[1-8]$/.test(request.query.seats)) {
        throw new ApiError(400, 'seats must be a whole number between 1 and 8.')
      }
      seats = Number(request.query.seats)
    }
    let toleranceMinutes = 120
    if (request.query.tolerance_minutes !== undefined) {
      if (typeof request.query.tolerance_minutes !== 'string' || !/^\d{1,4}$/.test(request.query.tolerance_minutes)) {
        throw new ApiError(400, 'tolerance_minutes must be a whole number between 0 and 1440.')
      }
      toleranceMinutes = Number(request.query.tolerance_minutes)
    }
    let festival
    if (request.query.festival !== undefined) {
      try {
        festival = festivalFilter(request.query.festival)
      } catch (error) {
        throw new ApiError(400, error.message)
      }
    }
    const availableTrips = db.prepare(`
      SELECT t.*, u.display_name AS driver_name
      FROM trips t JOIN driver_profiles d ON d.driver_id = t.driver_id
      JOIN users u ON u.user_id = d.user_id
      WHERE t.status = 'open' AND t.available_seats > 0 AND t.departure_at > ?
        AND (? IS NULL OR t.festival = ?)
        AND (? IS NULL OR substr(t.departure_at, 1, 10) = ?)
        AND (? IS NULL OR t.available_seats >= ?)
      ORDER BY t.departure_at ASC LIMIT 100
    `).all(
      new Date().toISOString(),
      festival ?? null,
      festival ?? null,
      date ?? null,
      date ?? null,
      seats ?? null,
      seats ?? null,
    )
      .map((trip) => {
        trip.stops = db.prepare(`
          SELECT stop_order, location, estimated_arrival_at
          FROM trip_stops WHERE trip_id = ? ORDER BY stop_order
        `).all(trip.trip_id)
        return trip
      })
    let trips
    try {
      trips = matchTrips(availableTrips, {
        origin,
        destination,
        pickup,
        dropoff,
        departureAt,
        toleranceMinutes,
      })
    } catch (error) {
      throw new ApiError(400, error.message)
    }
    response.json({ trips, matching: { rule: 'ordered-route-stops', tolerance_minutes: toleranceMinutes } })
  })

  app.get('/api/trips/:tripId', (request, response) => {
    const tripId = requireUuid(request.params.tripId, 'trip_id')
    response.json({ trip: tripById(db, tripId) })
  })

  app.post('/api/trips', requireAuth, requireRole('driver'), (request, response) => {
    requireOnlyKeys(request.body, [
      'origin',
      'destination',
      'departure_at',
      'total_seats',
      'estimated_cost_per_passenger',
      'fuel_cost',
      'toll_cost',
      'parking_cost',
      'festival',
      'stops',
    ])

    const driverProfile = db.prepare('SELECT * FROM driver_profiles WHERE user_id = ?').get(request.session.user.user_id)
    if (!driverProfile) {
      throw new ApiError(404, 'Driver profile not found.')
    }

    const origin = requireText(request.body.origin, 'origin', 120)
    const destination = requireText(request.body.destination, 'destination', 120)
    if (origin.toLocaleLowerCase() === destination.toLocaleLowerCase()) {
      throw new ApiError(400, 'origin and destination must be different.')
    }
    const departureAt = requireDateTime(request.body.departure_at, 'departure_at', true)
    const totalSeats = requirePositiveInteger(request.body.total_seats, 'total_seats')
    const cost = tripCost(request.body, totalSeats)
    let festival
    try {
      festival = festivalFilter(request.body.festival)
    } catch (error) {
      throw new ApiError(400, error.message)
    }
    const stops = validateStops(request.body.stops, departureAt)

    const driver = db.prepare(`
      SELECT max(v.passenger_seats) AS max_passenger_seats
      FROM driver_profiles d
      LEFT JOIN vehicles v ON v.driver_id = d.driver_id
      WHERE d.driver_id = ?
      GROUP BY d.driver_id
    `).get(driverProfile.driver_id)
    if (!driver) {
      throw new ApiError(404, 'Driver profile not found.')
    }
    if (driver.max_passenger_seats === null) {
      throw new ApiError(409, 'Driver must add a vehicle before offering a trip.')
    }
    if (totalSeats > driver.max_passenger_seats) {
      throw new ApiError(400, 'total_seats cannot exceed the driver’s registered vehicle capacity.')
    }

    const tripId = newId()
    const createdAt = new Date().toISOString()
    const createTrip = db.transaction(() => {
      db.prepare(`
        INSERT INTO trips
          (trip_id, driver_id, origin, destination, departure_at, total_seats, available_seats,
           estimated_cost_per_passenger, fuel_cost, toll_cost, parking_cost, cost_details_available,
           festival, status, is_sample, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', 0, ?)
      `).run(
        tripId,
        driverProfile.driver_id,
        origin,
        destination,
        departureAt,
        totalSeats,
        totalSeats,
        cost.estimatedCost,
        cost.fuelCost,
        cost.tollCost,
        cost.parkingCost,
        cost.costDetailsAvailable,
        festival,
        createdAt,
      )
      addStops(db, tripId, stops)
    })
    createTrip.immediate()
    response.status(201).json({ trip: tripById(db, tripId) })
  })

  app.patch('/api/trips/:tripId', requireAuth, requireRole('driver'), (request, response) => {
    const tripId = requireUuid(request.params.tripId, 'trip_id')
    requireOnlyKeys(request.body, [
      'origin',
      'destination',
      'departure_at',
      'total_seats',
      'estimated_cost_per_passenger',
      'fuel_cost',
      'toll_cost',
      'parking_cost',
      'festival',
      'stops',
    ])
    if (Object.keys(request.body).length === 0) {
      throw new ApiError(400, 'At least one trip field must be provided.')
    }

    const trip = db.prepare(`
      SELECT t.*, d.user_id AS driver_user_id
      FROM trips t JOIN driver_profiles d ON d.driver_id = t.driver_id
      WHERE t.trip_id = ?
    `).get(tripId)
    if (!trip) throw new ApiError(404, 'Trip not found.')
    if (trip.driver_user_id !== request.session.user.user_id) {
      throw new ApiError(403, 'You can only modify trips that you own.')
    }
    if (trip.status !== 'open') {
      throw new ApiError(409, 'Only open trips can be modified.')
    }

    const origin = request.body.origin === undefined ? trip.origin : requireText(request.body.origin, 'origin', 120)
    const destination = request.body.destination === undefined
      ? trip.destination
      : requireText(request.body.destination, 'destination', 120)
    if (origin.toLocaleLowerCase() === destination.toLocaleLowerCase()) {
      throw new ApiError(400, 'origin and destination must be different.')
    }
    const departureAt = request.body.departure_at === undefined
      ? trip.departure_at
      : requireDateTime(request.body.departure_at, 'departure_at', true)
    const totalSeats = request.body.total_seats === undefined
      ? trip.total_seats
      : requirePositiveInteger(request.body.total_seats, 'total_seats')
    const cost = tripCost(request.body, totalSeats, trip)
    let festival = trip.festival
    if (request.body.festival !== undefined) {
      try {
        festival = festivalFilter(request.body.festival)
      } catch (error) {
        throw new ApiError(400, error.message)
      }
    }
    const reservedSeats = trip.total_seats - trip.available_seats
    if (totalSeats < reservedSeats) {
      throw new ApiError(409, 'total_seats cannot be less than the number of seats already booked.')
    }
    const vehicle = db.prepare(`
      SELECT max(passenger_seats) AS passenger_seats
      FROM vehicles WHERE driver_id = ?
    `).get(trip.driver_id)
    if (!vehicle?.passenger_seats || totalSeats > vehicle.passenger_seats) {
      throw new ApiError(400, 'total_seats cannot exceed the driver’s registered vehicle capacity.')
    }
    const stops = request.body.stops === undefined
      ? null
      : validateStops(request.body.stops, departureAt)

    const updateTrip = db.transaction(() => {
      db.prepare(`
        UPDATE trips
        SET origin = ?, destination = ?, departure_at = ?, total_seats = ?,
            available_seats = ?, estimated_cost_per_passenger = ?, fuel_cost = ?,
            toll_cost = ?, parking_cost = ?, cost_details_available = ?, festival = ?
        WHERE trip_id = ?
      `).run(
        origin,
        destination,
        departureAt,
        totalSeats,
        totalSeats - reservedSeats,
        cost.estimatedCost,
        cost.fuelCost,
        cost.tollCost,
        cost.parkingCost,
        cost.costDetailsAvailable,
        festival,
        tripId,
      )
      if (stops) {
        db.prepare('DELETE FROM trip_stops WHERE trip_id = ?').run(tripId)
        addStops(db, tripId, stops)
      }
    })
    updateTrip.immediate()
    response.json({ trip: tripById(db, tripId) })
  })

  app.post('/api/bookings', requireAuth, requireRole('passenger'), (request, response) => {
    requireOnlyKeys(request.body, ['trip_id', 'seats', 'pickup_location', 'dropoff_location'])
    const tripId = requireUuid(request.body.trip_id, 'trip_id')
    const passengerId = request.session.user.user_id
    const seats = requirePositiveInteger(request.body.seats, 'seats')
    const bookingId = newId()
    const createdAt = new Date().toISOString()

    const reserveSeats = db.transaction(() => {
      const trip = db.prepare(`
        SELECT trip_id, driver_id, origin, destination, available_seats, status, departure_at
        FROM trips WHERE trip_id = ?
      `).get(tripId)
      if (!trip) throw new ApiError(404, 'Trip not found.')
      if (trip.status !== 'open') throw new ApiError(409, 'This trip is not accepting bookings.')
      if (Date.parse(trip.departure_at) <= Date.now()) {
        throw new ApiError(409, 'This trip has already departed.')
      }
      const passenger = db.prepare('SELECT user_id FROM users WHERE user_id = ?').get(passengerId)
      if (!passenger) throw new ApiError(404, 'Passenger not found.')
      const driver = db.prepare('SELECT user_id FROM driver_profiles WHERE driver_id = ?').get(trip.driver_id)
      if (driver.user_id === passengerId) throw new ApiError(400, 'Drivers cannot book their own trip.')
      const stops = db.prepare(`
        SELECT location FROM trip_stops WHERE trip_id = ? ORDER BY stop_order
      `).all(tripId)
      const pickup = request.body.pickup_location === undefined
        ? trip.origin
        : requireText(request.body.pickup_location, 'pickup_location', 120)
      const dropoff = request.body.dropoff_location === undefined
        ? trip.destination
        : requireText(request.body.dropoff_location, 'dropoff_location', 120)
      if (!matchRoute({
        route: [trip.origin, ...stops.map((stop) => stop.location), trip.destination],
        origin: trip.origin,
        destination: trip.destination,
        pickup,
        dropoff,
      })) {
        throw new ApiError(400, 'Pickup and drop-off must be ordered locations on this trip’s route.')
      }
      if (db.prepare(`
        SELECT 1 FROM bookings WHERE trip_id = ? AND passenger_id = ? AND status = 'confirmed'
      `).get(tripId, passengerId)) {
        throw new ApiError(409, 'You already have an active booking for this trip.')
      }

      const updated = db.prepare(`
        UPDATE trips
        SET available_seats = available_seats - ?
        WHERE trip_id = ? AND status = 'open' AND available_seats >= ?
      `).run(seats, tripId, seats)
      if (updated.changes !== 1) {
        throw new ApiError(409, 'Not enough seats are available for this trip.')
      }
      db.prepare(`
        INSERT INTO bookings
          (booking_id, trip_id, passenger_id, seats, pickup_location, dropoff_location, status, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'confirmed', ?)
      `).run(bookingId, tripId, passengerId, seats, pickup, dropoff, createdAt)
      addNotification(
        driver.user_id,
        'booking',
        'A passenger booked seats on your trip.',
        bookingId,
      )
      addNotification(
        passengerId,
        'booking',
        'Your trip booking is confirmed.',
        bookingId,
      )
    })
    reserveSeats.immediate()
    response.status(201).json({ booking: bookingById(db, bookingId) })
  })

  app.get('/api/bookings/:bookingId', requireAuth, (request, response) => {
    const bookingId = requireUuid(request.params.bookingId, 'booking_id')
    const booking = bookingById(db, bookingId)
    const driverOwnsTrip = request.session.user.role === 'driver'
      && db.prepare(`
        SELECT 1 FROM driver_profiles
        WHERE driver_id = ? AND user_id = ?
      `).get(booking.driver_id, request.session.user.user_id)
    if (booking.passenger_id !== request.session.user.user_id && !driverOwnsTrip) {
      response.status(403).json({ error: 'You can only view your own bookings.' })
      return
    }
    response.json({ booking })
  })

  app.get('/api/users/:userId/bookings', requireAuth, (request, response) => {
    const userId = requireUuid(request.params.userId, 'user_id')
    if (userId !== request.session.user.user_id) {
      response.status(403).json({ error: 'You cannot view another user’s bookings.' })
      return
    }
    if (!db.prepare('SELECT 1 FROM users WHERE user_id = ?').get(userId)) {
      throw new ApiError(404, 'User not found.')
    }
    const bookings = db.prepare(`
      SELECT b.*, t.origin, t.destination, t.departure_at, t.driver_id, t.status AS trip_status
      FROM bookings b JOIN trips t ON t.trip_id = b.trip_id
      WHERE b.passenger_id = ?
      ORDER BY b.created_at DESC
      LIMIT 100
    `).all(userId)
    response.json({ bookings })
  })

  app.patch('/api/bookings/:bookingId/cancel', requireAuth, (request, response) => {
    const bookingId = requireUuid(request.params.bookingId, 'booking_id')
    const booking = bookingById(db, bookingId)
    if (booking.passenger_id !== request.session.user.user_id) {
      response.status(403).json({ error: 'You can only cancel your own bookings.' })
      return
    }
    if (booking.trip_status !== 'open' || Date.parse(booking.departure_at) <= Date.now()) {
      throw new ApiError(409, 'A booking cannot be cancelled after its trip has departed or closed.')
    }
    const cancelBooking = db.transaction(() => {
      const current = db.prepare(`
        SELECT booking_id, trip_id, passenger_id, seats, status FROM bookings WHERE booking_id = ?
      `).get(bookingId)
      if (!current) throw new ApiError(404, 'Booking not found.')
      if (current.status !== 'confirmed') throw new ApiError(409, 'This booking is already cancelled.')

      db.prepare("UPDATE bookings SET status = 'cancelled' WHERE booking_id = ?").run(bookingId)
      db.prepare(`
        UPDATE trips
        SET available_seats = min(total_seats, available_seats + ?)
        WHERE trip_id = ?
      `).run(current.seats, current.trip_id)
      const tripDriver = db.prepare(`
        SELECT u.user_id
        FROM trips t JOIN driver_profiles d ON d.driver_id = t.driver_id
        JOIN users u ON u.user_id = d.user_id
        WHERE t.trip_id = ?
      `).get(current.trip_id)
      addNotification(tripDriver.user_id, 'cancellation', 'A passenger cancelled a booking on your trip.', bookingId)
      addNotification(
        current.passenger_id,
        'cancellation',
        'Your trip booking was cancelled.',
        bookingId,
      )
    })
    cancelBooking.immediate()
    response.json({ booking: bookingById(db, bookingId) })
  })

  app.patch('/api/trips/:tripId/status', requireAuth, requireRole('driver'), (request, response) => {
    const tripId = requireUuid(request.params.tripId, 'trip_id')
    requireOnlyKeys(request.body, ['status'])
    if (!['cancelled', 'completed'].includes(request.body.status)) {
      throw new ApiError(400, 'status must be cancelled or completed.')
    }
    const trip = db.prepare(`
      SELECT t.*, d.user_id AS driver_user_id
      FROM trips t JOIN driver_profiles d ON d.driver_id = t.driver_id
      WHERE t.trip_id = ?
    `).get(tripId)
    if (!trip) throw new ApiError(404, 'Trip not found.')
    if (trip.driver_user_id !== request.session.user.user_id) {
      throw new ApiError(403, 'You can only update trips that you own.')
    }
    transitionTripStatus(trip, request.body.status)
    response.json({ trip: tripById(db, tripId) })
  })

  app.post('/api/trips/:tripId/reports', requireAuth, (request, response) => {
    const tripId = requireUuid(request.params.tripId, 'trip_id')
    requireOnlyKeys(request.body, ['reason', 'details'])
    if (!db.prepare('SELECT 1 FROM trips WHERE trip_id = ?').get(tripId)) {
      throw new ApiError(404, 'Trip not found.')
    }
    const reason = requireText(request.body.reason, 'reason', 80)
    if (reason.length < 3) throw new ApiError(400, 'reason must contain at least 3 characters.')
    const details = request.body.details === undefined || request.body.details === ''
      ? ''
      : requireText(request.body.details, 'details', 2000)
    const reportId = newId()
    db.prepare(`
      INSERT INTO trip_reports (report_id, trip_id, reporter_id, reason, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(reportId, tripId, request.session.user.user_id, reason, details, new Date().toISOString())
    response.status(201).json({ report_id: reportId, status: 'open' })
  })

  app.post('/api/bookings/:bookingId/reviews', requireAuth, requireRole('passenger'), (request, response) => {
    const bookingId = requireUuid(request.params.bookingId, 'booking_id')
    requireOnlyKeys(request.body, ['rating', 'comment'])
    const booking = db.prepare(`
      SELECT b.booking_id, b.trip_id, b.passenger_id, b.status AS booking_status, t.status AS trip_status,
             t.driver_id
      FROM bookings b JOIN trips t ON t.trip_id = b.trip_id
      WHERE b.booking_id = ?
    `).get(bookingId)
    if (!booking) throw new ApiError(404, 'Booking not found.')
    if (booking.passenger_id !== request.session.user.user_id) {
      throw new ApiError(403, 'You can only review your own bookings.')
    }
    if (booking.booking_status !== 'confirmed' || booking.trip_status !== 'completed') {
      throw new ApiError(409, 'You can review a trip only after completing a confirmed booking.')
    }
    if (!Number.isSafeInteger(request.body.rating) || request.body.rating < 1 || request.body.rating > 5) {
      throw new ApiError(400, 'rating must be a whole number between 1 and 5.')
    }
    const comment = request.body.comment === undefined || request.body.comment === ''
      ? ''
      : request.body.comment
    if (typeof comment !== 'string' || comment.trim().length > 1000) {
      throw new ApiError(400, 'comment must be at most 1000 characters.')
    }
    const reviewId = newId()
    db.prepare(`
      INSERT INTO reviews (review_id, booking_id, trip_id, passenger_id, driver_id, rating, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      reviewId,
      bookingId,
      booking.trip_id,
      booking.passenger_id,
      booking.driver_id,
      request.body.rating,
      comment.trim(),
      new Date().toISOString(),
    )
    response.status(201).json({ review_id: reviewId, rating: request.body.rating, comment: comment.trim() })
  })

  app.get('/api/notifications', requireAuth, (request, response) => {
    const notifications = db.prepare(`
      SELECT notification_id, notification_type, message, related_id, created_at, read_at
      FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 100
    `).all(request.session.user.user_id)
    response.json({ notifications })
  })

  app.patch('/api/notifications/:notificationId/read', requireAuth, (request, response) => {
    const notificationId = requireUuid(request.params.notificationId, 'notification_id')
    const result = db.prepare(`
      UPDATE notifications SET read_at = ?
      WHERE notification_id = ? AND user_id = ? AND read_at IS NULL
    `).run(new Date().toISOString(), notificationId, request.session.user.user_id)
    if (result.changes === 0 && !db.prepare(`
      SELECT 1 FROM notifications WHERE notification_id = ? AND user_id = ?
    `).get(notificationId, request.session.user.user_id)) {
      throw new ApiError(404, 'Notification not found.')
    }
    response.json({ notification_id: notificationId, read: true })
  })

  app.get('/api/admin/dashboard', requireAdmin, (_request, response) => {
    const reports = db.prepare(`
      SELECT r.report_id, r.trip_id, r.reason, r.details, r.status, r.created_at,
             u.display_name AS reporter_name, t.origin, t.destination, t.departure_at, t.status AS trip_status
      FROM trip_reports r JOIN users u ON u.user_id = r.reporter_id
      JOIN trips t ON t.trip_id = r.trip_id
      ORDER BY CASE r.status WHEN 'open' THEN 0 ELSE 1 END, r.created_at DESC LIMIT 100
    `).all()
    const trips = db.prepare(`
      SELECT t.trip_id, t.origin, t.destination, t.departure_at, t.status, t.available_seats,
             t.total_seats, u.display_name AS driver_name
      FROM trips t JOIN driver_profiles d ON d.driver_id = t.driver_id
      JOIN users u ON u.user_id = d.user_id
      ORDER BY t.created_at DESC LIMIT 100
    `).all()
    response.json({ reports, trips })
  })

  app.patch('/api/admin/reports/:reportId', requireAdmin, (request, response) => {
    const reportId = requireUuid(request.params.reportId, 'report_id')
    requireOnlyKeys(request.body, ['status'])
    if (!['reviewed', 'resolved', 'dismissed'].includes(request.body.status)) {
      throw new ApiError(400, 'status must be reviewed, resolved, or dismissed.')
    }
    const result = db.prepare('UPDATE trip_reports SET status = ? WHERE report_id = ?')
      .run(request.body.status, reportId)
    if (result.changes !== 1) throw new ApiError(404, 'Report not found.')
    response.json({ report_id: reportId, status: request.body.status })
  })

  app.patch('/api/admin/trips/:tripId/status', requireAdmin, (request, response) => {
    const tripId = requireUuid(request.params.tripId, 'trip_id')
    requireOnlyKeys(request.body, ['status'])
    if (!['open', 'cancelled', 'completed'].includes(request.body.status)) {
      throw new ApiError(400, 'status must be open, cancelled, or completed.')
    }
    const trip = db.prepare('SELECT * FROM trips WHERE trip_id = ?').get(tripId)
    if (!trip) throw new ApiError(404, 'Trip not found.')
    transitionTripStatus(trip, request.body.status, true)
    response.json({ trip: tripById(db, tripId) })
  })

  app.use('/api', (_request, _response, next) => {
    next(new ApiError(404, 'API endpoint not found.'))
  })

  app.use((error, _request, response, _next) => {
    if (error instanceof ApiError) {
      response.status(error.status).json({ error: error.message })
      return
    }
    if (error?.type === 'entity.parse.failed') {
      response.status(400).json({ error: 'Request body must contain valid JSON.' })
      return
    }
    if (error?.type === 'entity.too.large') {
      response.status(413).json({ error: 'Request body exceeds the 32kb limit.' })
      return
    }
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      response.status(409).json({ error: 'A conflicting record already exists.' })
      return
    }
    if (error?.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      response.status(400).json({ error: 'A referenced record does not exist.' })
      return
    }
    console.error('Unhandled API error:', error)
    response.status(500).json({ error: 'An unexpected server error occurred.' })
  })

  return app
}
