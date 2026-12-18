import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, test } from 'node:test'
import request from 'supertest'
import { createApp } from './app.js'
import { createDatabase, demoAuth, sampleIds } from './db.js'

let db
let api
let driverAgent
let passengerAgent
let secondPassengerAgent
const TEST_SESSION_SECRET = 'native-ride-test-session-secret-that-is-at-least-32-bytes'

function createTestApp() {
  return createApp(db, { sessionSecret: TEST_SESSION_SECRET })
}

beforeEach(async () => {
  db = createDatabase(':memory:')
  const app = createTestApp()
  api = request(app)
  driverAgent = request.agent(app)
  passengerAgent = request.agent(app)
  secondPassengerAgent = request.agent(app)
  await login(driverAgent, demoAuth.driverEmail, demoAuth.driverPassword)
  await login(passengerAgent, demoAuth.passengerEmail, demoAuth.passengerPassword)
  await login(secondPassengerAgent, demoAuth.secondPassengerEmail, demoAuth.secondPassengerPassword)
})

afterEach(() => {
  db.close()
})

async function registerPassenger(agent, overrides = {}) {
  return agent.post('/api/auth/register/passenger').send({
    display_name: 'Test Passenger',
    email: 'passenger@example.com',
    password: 'StrongPass!123',
    phone: '+1-555-0101',
    ...overrides,
  })
}

async function registerDriver(agent, overrides = {}) {
  return agent.post('/api/auth/register/driver').send({
    display_name: 'Test Driver',
    email: 'driver@example.com',
    password: 'StrongPass!123',
    phone: '+1-555-0102',
    bio: 'Local driver',
    make: 'Toyota',
    model: 'Innova',
    color: 'Silver',
    registration_number: 'TN-01-TEST-1234',
    passenger_seats: 4,
    ...overrides,
  })
}

async function login(agent, email, password) {
  return agent.post('/api/auth/login').send({ email, password })
}

function futureDateTime(days = 4) {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + days)
  date.setUTCHours(9, 0, 0, 0)
  return date.toISOString()
}

async function createTrip({ seats = 2, departureAt = futureDateTime(), ...overrides } = {}) {
  const trip = {
    origin: 'Chennai',
    destination: 'Salem',
    departure_at: departureAt,
    total_seats: seats,
    estimated_cost_per_passenger: 325.5,
    ...overrides,
  }
  if (['fuel_cost', 'toll_cost', 'parking_cost'].some((field) => Object.hasOwn(overrides, field))) {
    delete trip.estimated_cost_per_passenger
  }
  return driverAgent.post('/api/trips').send(trip)
}

async function createBooking(tripId, passengerId = sampleIds.passenger, seats = 1) {
  const agent = passengerId === sampleIds.secondPassenger ? secondPassengerAgent : passengerAgent
  return agent.post('/api/bookings').send({
    trip_id: tripId,
    seats,
  })
}

test('health endpoint reports database readiness', async () => {
  const response = await api.get('/api/health')
  assert.equal(response.status, 200)
  assert.deepEqual(response.body, { status: 'ok', database: 'ok' })
})

test('seeds clearly identified sample trips and supports route filters', async () => {
  const allTrips = await api.get('/api/trips/')
  assert.equal(allTrips.status, 200)
  assert.equal(allTrips.body.trips.length, 3)
  assert.ok(allTrips.body.trips.every((trip) => trip.is_sample === 1))
  assert.ok(allTrips.body.trips.every((trip) => trip.available_seats > 0))

  const trip = allTrips.body.trips[0]
  const date = trip.departure_at.slice(0, 10)
  const filtered = await api.get('/api/trips').query({
    origin: trip.origin.toLowerCase(),
    destination: trip.destination.toLowerCase(),
    date,
    seats: 2,
  })
  assert.equal(filtered.status, 200)
  assert.deepEqual(filtered.body.trips.map((item) => item.trip_id), [trip.trip_id])
})

test('reads trip details and returns useful not-found and validation errors', async () => {
  const sample = await api.get('/api/trips')
  const id = sample.body.trips[0].trip_id
  assert.equal((await api.get(`/api/trips/${id}`)).status, 200)
  assert.equal((await api.get('/api/trips/not-a-uuid')).status, 400)
  assert.equal((await api.get('/api/trips/00000000-0000-4000-8000-000000000099')).status, 404)
  assert.equal((await api.get('/api/trips').query({ seats: 0 })).status, 400)
  assert.equal((await api.get('/api/trips').query({ date: '2030-02-31' })).status, 400)
  assert.equal((await api.get('/api/trips').query({ origin: "' OR 1=1 --" })).body.trips.length, 0)
})

test('creates trips, initializes available seats, and stores ordered stops atomically', async () => {
  const departureAt = futureDateTime()
  const response = await createTrip({
    departure_at: departureAt,
    stops: [
      { location: 'Vellore', estimated_arrival_at: new Date(Date.parse(departureAt) + 60 * 60_000).toISOString() },
      { location: 'Dharmapuri' },
    ],
  })
  assert.equal(response.status, 201)
  assert.equal(response.body.trip.total_seats, 2)
  assert.equal(response.body.trip.available_seats, 2)
  assert.equal(response.body.trip.status, 'open')
  assert.equal(response.body.trip.is_sample, 0)
  assert.deepEqual(response.body.trip.stops.map((stop) => stop.stop_order), [1, 2])
})

test('protects trip and booking writes from unauthenticated requests', async () => {
  const departureAt = futureDateTime()
  assert.equal((await api.post('/api/trips').send({
    origin: 'Chennai',
    destination: 'Salem',
    departure_at: departureAt,
    total_seats: 1,
    estimated_cost_per_passenger: 100,
  })).status, 401)
  assert.equal((await api.post('/api/bookings').send({
    trip_id: sampleIds.trips[0],
    seats: 1,
  })).status, 401)
  assert.equal((await api.post('/api/bookings')
    .set('Origin', 'https://attacker.example')
    .send({ trip_id: sampleIds.trips[0], seats: 1 })).status, 403)
  assert.equal((await api.get('/api/users/me/trips')).status, 401)
})

test('rejects invalid trip payloads and unknown driver profiles', async () => {
  assert.equal((await createTrip({ total_seats: 0 })).status, 400)
  assert.equal((await createTrip({ total_seats: 5 })).status, 400)
  assert.equal((await createTrip({ estimated_cost_per_passenger: 10.123 })).status, 400)
  assert.equal((await createTrip({ origin: 'Same', destination: 'same' })).status, 400)
  assert.equal((await createTrip({ departure_at: 'yesterday' })).status, 400)
  assert.equal((await createTrip({ departure_at: '2030-02-31T09:00:00Z' })).status, 400)
  assert.equal((await createTrip({
    stops: [{ location: 'Vellore', estimated_arrival_at: futureDateTime(3) }],
  })).status, 400)
  assert.equal((await createTrip({ driver_id: '00000000-0000-4000-8000-000000000099' })).status, 400)
  assert.equal((await createTrip({ unexpected: true })).status, 400)
})

test('creates bookings, exposes booking reads, and restores seats on cancellation', async () => {
  const tripResponse = await createTrip({ seats: 2 })
  const tripId = tripResponse.body.trip.trip_id
  const created = await createBooking(tripId, sampleIds.passenger, 2)
  assert.equal(created.status, 201)
  assert.equal(created.body.booking.status, 'confirmed')
  assert.equal((await api.get(`/api/trips/${tripId}`)).body.trip.available_seats, 0)

  const bookingId = created.body.booking.booking_id
  assert.equal((await passengerAgent.get(`/api/bookings/${bookingId}`)).status, 200)
  const passengerBookings = await passengerAgent.get(`/api/users/${sampleIds.passenger}/bookings`)
  assert.equal(passengerBookings.status, 200)
  assert.equal(passengerBookings.body.bookings.length, 1)

  const cancelled = await passengerAgent.patch(`/api/bookings/${bookingId}/cancel`)
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.booking.status, 'cancelled')
  assert.equal((await api.get(`/api/trips/${tripId}`)).body.trip.available_seats, 2)
  assert.equal((await passengerAgent.patch(`/api/bookings/${bookingId}/cancel`)).status, 409)
})

test('rejects duplicate bookings, invalid requests, and requests exceeding available seats', async () => {
  const trip = (await createTrip({ seats: 2 })).body.trip
  assert.equal((await createBooking(trip.trip_id, sampleIds.passenger, 2)).status, 201)
  assert.equal((await createBooking(trip.trip_id, sampleIds.passenger, 1)).status, 409)
  assert.equal((await createBooking(trip.trip_id, sampleIds.secondPassenger, 1)).status, 409)
  assert.equal((await secondPassengerAgent.post('/api/bookings').send({
    trip_id: trip.trip_id,
    seats: 0,
  })).status, 400)
  assert.equal((await passengerAgent.post('/api/bookings').send({
    trip_id: trip.trip_id,
    passenger_id: sampleIds.secondPassenger,
    seats: 1,
  })).status, 400)
})

test('prevents booking on cancelled trips and prevents drivers booking their own trips', async () => {
  const trip = (await createTrip()).body.trip
  db.prepare("UPDATE trips SET status = 'cancelled' WHERE trip_id = ?").run(trip.trip_id)
  const cancelledBooking = await createBooking(trip.trip_id)
  assert.equal(cancelledBooking.status, 409)

  const sampleTripId = sampleIds.trips[0]
  const driverPassenger = await driverAgent.post('/api/bookings').send({
    trip_id: sampleTripId,
    seats: 1,
  })
  assert.equal(driverPassenger.status, 403)
})

test('serializes competing requests for the final available seat', async () => {
  const trip = (await createTrip({ seats: 1 })).body.trip
  const responses = await Promise.all([
    createBooking(trip.trip_id, sampleIds.passenger, 1),
    createBooking(trip.trip_id, sampleIds.secondPassenger, 1),
  ])
  assert.deepEqual(responses.map((response) => response.status).sort(), [201, 409])
  assert.equal((await api.get(`/api/trips/${trip.trip_id}`)).body.trip.available_seats, 0)
  const bookings = await passengerAgent.get(`/api/users/${sampleIds.passenger}/bookings`)
  const secondBookings = await secondPassengerAgent.get(`/api/users/${sampleIds.secondPassenger}/bookings`)
  assert.equal(bookings.body.bookings.length + secondBookings.body.bookings.length, 1)
})

test('registers, logs in, and logs out users with secure session cookies', async () => {
  const agent = request.agent(createTestApp())
  const register = await registerPassenger(agent)
  assert.equal(register.status, 201)
  assert.equal(register.body.user.role, 'passenger')
  assert.ok(register.body.user.user_id)
  assert.equal(register.body.user.password_hash, undefined)
  assert.match(db.prepare('SELECT password_hash FROM users WHERE user_id = ?')
    .get(register.body.user.user_id).password_hash, /^\$2[aby]\$/)
  assert.match(register.headers['set-cookie'][0], /HttpOnly/)
  assert.match(register.headers['set-cookie'][0], /SameSite=Lax/)
  assert.match(register.headers['cache-control'], /no-store/)

  const registrationCookie = register.headers['set-cookie'][0].split(';')[0]
  const signedIn = await login(agent, 'passenger@example.com', 'StrongPass!123')
  assert.equal(signedIn.status, 200)
  assert.equal(signedIn.body.user.email, 'passenger@example.com')
  assert.equal(signedIn.body.user.role, 'passenger')
  assert.notEqual(signedIn.headers['set-cookie'][0].split(';')[0], registrationCookie)

  const me = await agent.get('/api/auth/me')
  assert.equal(me.status, 200)
  assert.equal(me.body.user.email, 'passenger@example.com')

  const logout = await agent.post('/api/auth/logout')
  assert.equal(logout.status, 200)
  assert.equal(logout.body.message, 'Logged out successfully.')

  const meAfterLogout = await agent.get('/api/auth/me')
  assert.equal(meAfterLogout.status, 401)
})

test('registers drivers with a private user profile and vehicle details', async () => {
  const agent = request.agent(createTestApp())
  const response = await registerDriver(agent, {
    email: 'new-driver@example.com',
    registration_number: 'TN-02-TEST-1234',
  })
  assert.equal(response.status, 201)
  assert.equal(response.body.user.role, 'driver')
  assert.equal(response.body.user.password_hash, undefined)

  const profile = await agent.get('/api/users/me')
  assert.equal(profile.status, 200)
  assert.equal(profile.body.user.driver_profile.bio, 'Local driver')
  assert.equal(profile.body.user.vehicle.make, 'Toyota')
  assert.equal(profile.body.user.vehicle.registration_number, 'TN-02-TEST-1234')
  assert.equal(profile.body.user.password_hash, undefined)
})

test('persists production accounts and can restore them from a SQLite backup', async () => {
  const directory = mkdtempSync(path.join(tmpdir(), 'nativeride-persistence-'))
  const databasePath = path.join(directory, 'production.sqlite')
  const backupPath = path.join(directory, 'backup.sqlite')
  let persistentDb

  try {
    persistentDb = createDatabase(databasePath, { seedSamples: false })
    assert.equal(persistentDb.prepare('SELECT count(*) AS count FROM users').get().count, 0)

    const registrationAgent = request.agent(createApp(persistentDb, { sessionSecret: TEST_SESSION_SECRET }))
    const registration = await registerPassenger(registrationAgent, {
      email: 'persistent@example.com',
    })
    assert.equal(registration.status, 201)
    await persistentDb.backup(backupPath)
    persistentDb.close()
    persistentDb = undefined

    const restoredDb = createDatabase(backupPath, { seedSamples: false })
    try {
      const restoredAgent = request.agent(createApp(restoredDb, { sessionSecret: TEST_SESSION_SECRET }))
      const signedIn = await login(restoredAgent, 'persistent@example.com', 'StrongPass!123')
      assert.equal(signedIn.status, 200)
      assert.equal(signedIn.body.user.email, 'persistent@example.com')
      assert.equal(restoredDb.prepare('SELECT count(*) AS count FROM users WHERE is_sample = 1').get().count, 0)
    } finally {
      restoredDb.close()
    }
  } finally {
    persistentDb?.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('allows only the owning driver to modify and list their trips', async () => {
  assert.throws(() => createApp(db, { sessionSecret: 'too-short' }), /SESSION_SECRET/)
  const otherDriver = request.agent(createTestApp())
  const registration = await registerDriver(otherDriver, {
    email: 'other-driver@example.com',
    registration_number: 'TN-03-TEST-1234',
  })
  assert.equal(registration.status, 201)

  const trip = (await createTrip({ seats: 2 })).body.trip
  const forbidden = await otherDriver.patch(`/api/trips/${trip.trip_id}`).send({ origin: 'Vellore' })
  assert.equal(forbidden.status, 403)

  const updated = await driverAgent.patch(`/api/trips/${trip.trip_id}`).send({
    origin: 'Vellore',
    total_seats: 3,
  })
  assert.equal(updated.status, 200)
  assert.equal(updated.body.trip.origin, 'Vellore')
  assert.equal(updated.body.trip.total_seats, 3)
  assert.equal(updated.body.trip.available_seats, 3)

  assert.equal((await passengerAgent.patch(`/api/trips/${trip.trip_id}`).send({ origin: 'Trichy' })).status, 403)
  const booking = await createBooking(trip.trip_id)
  assert.equal(booking.status, 201)
  assert.equal((await driverAgent.get(`/api/bookings/${booking.body.booking.booking_id}`)).status, 200)
  assert.equal((await otherDriver.get(`/api/bookings/${booking.body.booking.booking_id}`)).status, 403)
  const trips = await driverAgent.get('/api/users/me/trips')
  assert.ok(trips.body.trips.some((item) => item.trip_id === trip.trip_id))
  assert.equal((await otherDriver.get('/api/users/me/trips')).body.trips.length, 0)
})

test('rejects invalid credentials and unauthorized access', async () => {
  const alphaAgent = request.agent(createTestApp())
  await registerPassenger(alphaAgent, { email: 'alpha@example.com' })
  const betaAgent = request.agent(createTestApp())
  const beta = await registerPassenger(betaAgent, { email: 'beta@example.com' })

  const badPassword = await login(alphaAgent, 'alpha@example.com', 'WrongPass987')
  assert.equal(badPassword.status, 401)
  assert.equal(badPassword.body.error, 'Invalid email or password.')

  const firstLogin = await login(alphaAgent, 'alpha@example.com', 'StrongPass!123')
  assert.equal(firstLogin.status, 200)

  const otherUserBookings = await alphaAgent.get(`/api/users/${beta.body.user.user_id}/bookings`)
  assert.equal(otherUserBookings.status, 403)
})

test('prevents passengers from modifying other users booking records', async () => {
  const passengerA = request.agent(createTestApp())
  const passengerB = request.agent(createTestApp())

  const owner = await registerPassenger(passengerA, { email: 'owner@example.com' })
  const rival = await registerPassenger(passengerB, { email: 'rival@example.com' })
  assert.equal(owner.status, 201)
  assert.equal(rival.status, 201)

  const trip = (await createTrip({ seats: 3 })).body.trip
  const booking = await passengerB.post('/api/bookings').send({
    trip_id: trip.trip_id,
    seats: 1,
  })
  assert.equal(booking.status, 201)

  const readAsOther = await passengerA.get(`/api/bookings/${booking.body.booking.booking_id}`)
  assert.equal(readAsOther.status, 403)
  const cancelAsOther = await passengerA.patch(`/api/bookings/${booking.body.booking.booking_id}/cancel`)
  assert.equal(cancelAsOther.status, 403)
})

test('returns JSON errors for malformed JSON and unknown API routes', async () => {
  const malformed = await api.post('/api/bookings').set('Content-Type', 'application/json').send('{"')
  assert.equal(malformed.status, 400)
  assert.equal(typeof malformed.body.error, 'string')

  const missing = await api.get('/api/unknown')
  assert.equal(missing.status, 404)
  assert.equal(typeof missing.body.error, 'string')
})

test('matches suitable ordered route portions by time and festival and calculates shared expenses', async () => {
  const departureAt = futureDateTime()
  const response = await createTrip({
    seats: 3,
    departure_at: departureAt,
    fuel_cost: 900,
    toll_cost: 120,
    parking_cost: 30,
    festival: 'pongal',
    stops: [{ location: 'Vellore' }, { location: 'Salem' }],
  })
  assert.equal(response.status, 201)
  assert.equal(response.body.trip.estimated_cost_per_passenger, 350)
  assert.deepEqual([
    response.body.trip.fuel_cost,
    response.body.trip.toll_cost,
    response.body.trip.parking_cost,
    response.body.trip.cost_details_available,
  ], [900, 120, 30, 1])

  const matches = await api.get('/api/trips/matches').query({
    origin: 'Vellore',
    destination: 'Salem',
    departure_at: departureAt,
    tolerance_minutes: 120,
    festival: 'pongal',
  })
  assert.equal(matches.status, 200)
  assert.ok(matches.body.trips.some((trip) => trip.trip_id === response.body.trip.trip_id))
  assert.deepEqual(matches.body.trips.find((trip) => trip.trip_id === response.body.trip.trip_id).overlap_stops, [
    'Vellore',
    'Salem',
  ])
  assert.equal((await api.get('/api/trips').query({ festival: 'holi' })).status, 400)
})

test('stores pickup/drop-off preferences and sends private booking/cancellation notifications', async () => {
  const departureAt = futureDateTime()
  const trip = await createTrip({
    departure_at: departureAt,
    stops: [{ location: 'Vellore' }, { location: 'Salem' }],
  })
  assert.equal(trip.status, 201)
  const booked = await passengerAgent.post('/api/bookings').send({
    trip_id: trip.body.trip.trip_id,
    seats: 1,
    pickup_location: 'Vellore',
    dropoff_location: 'Salem',
  })
  assert.equal(booked.status, 201)
  assert.equal(booked.body.booking.pickup_location, 'Vellore')
  assert.equal(booked.body.booking.dropoff_location, 'Salem')
  assert.equal((await driverAgent.get('/api/notifications')).body.notifications[0].notification_type, 'booking')
  const passengerNotification = await passengerAgent.get('/api/notifications')
  assert.equal(passengerNotification.body.notifications[0].notification_type, 'booking')

  const invalid = await secondPassengerAgent.patch(
    `/api/notifications/${(await driverAgent.get('/api/notifications')).body.notifications[0].notification_id}/read`,
  )
  assert.equal(invalid.status, 404)
  assert.equal((await passengerAgent.patch(`/api/bookings/${booked.body.booking.booking_id}/cancel`)).status, 200)
  assert.ok((await driverAgent.get('/api/notifications')).body.notifications
    .some((notification) => notification.notification_type === 'cancellation'))
  assert.ok((await passengerAgent.get('/api/notifications')).body.notifications
    .some((notification) => notification.notification_type === 'cancellation'))
  assert.equal((await passengerAgent.get(`/api/bookings/${booked.body.booking.booking_id}`)).status, 200)
})

test('driver trip cancellation cancels confirmed bookings and notifies passengers', async () => {
  const trip = await createTrip()
  const booking = await createBooking(trip.body.trip.trip_id)
  assert.equal(booking.status, 201)

  const denied = await passengerAgent.patch(`/api/trips/${trip.body.trip.trip_id}/status`)
    .send({ status: 'cancelled' })
  assert.equal(denied.status, 403)

  const cancelled = await driverAgent.patch(`/api/trips/${trip.body.trip.trip_id}/status`)
    .send({ status: 'cancelled' })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.trip.status, 'cancelled')
  const passengerBooking = await passengerAgent.get(`/api/bookings/${booking.body.booking.booking_id}`)
  assert.equal(passengerBooking.body.booking.status, 'cancelled')
  const notifications = await passengerAgent.get('/api/notifications')
  assert.ok(notifications.body.notifications.some((item) => item.notification_type === 'cancellation'))
  assert.equal((await passengerAgent.get(`/api/trips/${trip.body.trip.trip_id}`)).body.trip.available_seats, 1)
})

test('allows reviews only after completion and restricts reports administration', async () => {
  const trip = await createTrip()
  const booking = await createBooking(trip.body.trip.trip_id)
  assert.equal(booking.status, 201)
  const bookingId = booking.body.booking.booking_id
  assert.equal((await passengerAgent.post(`/api/bookings/${bookingId}/reviews`).send({ rating: 5 })).status, 409)

  db.prepare('UPDATE trips SET departure_at = ? WHERE trip_id = ?')
    .run(new Date(Date.now() - 60_000).toISOString(), trip.body.trip.trip_id)
  const completed = await driverAgent.patch(`/api/trips/${trip.body.trip.trip_id}/status`).send({ status: 'completed' })
  assert.equal(completed.status, 200)
  assert.equal((await passengerAgent.patch(`/api/bookings/${bookingId}/cancel`)).status, 409)
  const review = await passengerAgent.post(`/api/bookings/${bookingId}/reviews`).send({
    rating: 5,
    comment: 'Clear communication and a comfortable ride.',
  })
  assert.equal(review.status, 201)
  const tripDetails = await api.get(`/api/trips/${trip.body.trip.trip_id}`)
  assert.equal(tripDetails.body.trip.driver_rating.average, 5)
  assert.equal(tripDetails.body.trip.driver_rating.review_count, 1)

  const report = await passengerAgent.post(`/api/trips/${trip.body.trip.trip_id}/reports`).send({
    reason: 'Unsafe behavior',
    details: 'A concise report for moderator follow-up.',
  })
  assert.equal(report.status, 201)
  assert.equal((await driverAgent.get('/api/admin/dashboard')).status, 403)
  const managedTrip = await createTrip()
  assert.equal(managedTrip.status, 201)
  const previousAdminEmails = process.env.ADMIN_EMAILS
  process.env.ADMIN_EMAILS = demoAuth.passengerEmail
  try {
    const dashboard = await passengerAgent.get('/api/admin/dashboard')
    assert.equal(dashboard.status, 200)
    assert.ok(dashboard.body.reports.some((item) => item.report_id === report.body.report_id))
    const reviewed = await passengerAgent.patch(`/api/admin/reports/${report.body.report_id}`).send({
      status: 'reviewed',
    })
    assert.equal(reviewed.status, 200)
    const managed = await passengerAgent.patch(`/api/admin/trips/${managedTrip.body.trip.trip_id}/status`)
      .send({ status: 'cancelled' })
    assert.equal(managed.status, 200)
    assert.equal(managed.body.trip.status, 'cancelled')
  } finally {
    if (previousAdminEmails === undefined) delete process.env.ADMIN_EMAILS
    else process.env.ADMIN_EMAILS = previousAdminEmails
  }
})
