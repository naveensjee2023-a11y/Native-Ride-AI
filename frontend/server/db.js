import Database from 'better-sqlite3'
import bcrypt from 'bcryptjs'
import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'

const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url))

export const sampleIds = {
  driverUser: '00000000-0000-4000-8000-000000000001',
  passenger: '00000000-0000-4000-8000-000000000002',
  secondPassenger: '00000000-0000-4000-8000-000000000003',
  driver: '00000000-0000-4000-8000-000000000011',
  vehicle: '00000000-0000-4000-8000-000000000021',
  trips: [
    '00000000-0000-4000-8000-000000000031',
    '00000000-0000-4000-8000-000000000032',
    '00000000-0000-4000-8000-000000000033',
  ],
}

export const demoAuth = {
  driverEmail: 'driver@sample.invalid',
  driverPassword: 'DemoPass!123',
  passengerEmail: 'passenger-one@sample.invalid',
  passengerPassword: 'DemoPass!123',
  secondPassengerEmail: 'passenger-two@sample.invalid',
  secondPassengerPassword: 'DemoPass!123',
}

function futureDeparture(daysFromNow) {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + daysFromNow)
  date.setUTCHours(8, 0, 0, 0)
  return date.toISOString()
}

function ensureUserAuthColumns(db) {
  const columns = db.prepare('PRAGMA table_info(users)').all()
  const names = new Set(columns.map((column) => column.name))

  if (!names.has('password_hash')) {
    db.exec('ALTER TABLE users ADD COLUMN password_hash TEXT')
  }
  if (!names.has('role')) {
    db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'driver'))")
  }

  const updateSamplePassword = db.prepare(`
    UPDATE users SET password_hash = ?
    WHERE user_id = ? AND (password_hash IS NULL OR password_hash = '')
  `)
  for (const [userId, password] of [
    [sampleIds.driverUser, demoAuth.driverPassword],
    [sampleIds.passenger, demoAuth.passengerPassword],
    [sampleIds.secondPassenger, demoAuth.secondPassengerPassword],
  ]) {
    updateSamplePassword.run(bcrypt.hashSync(password, 12), userId)
  }
}

function ensureFeatureColumns(db) {
  const tripColumns = new Set(db.prepare('PRAGMA table_info(trips)').all().map((column) => column.name))
  const tripAdditions = [
    ['fuel_cost', 'REAL NOT NULL DEFAULT 0'],
    ['toll_cost', 'REAL NOT NULL DEFAULT 0'],
    ['parking_cost', 'REAL NOT NULL DEFAULT 0'],
    ['cost_details_available', 'INTEGER NOT NULL DEFAULT 0'],
    ['festival', 'TEXT'],
  ]
  for (const [name, definition] of tripAdditions) {
    if (!tripColumns.has(name)) db.exec(`ALTER TABLE trips ADD COLUMN ${name} ${definition}`)
  }

  const bookingColumns = new Set(db.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name))
  for (const name of ['pickup_location', 'dropoff_location']) {
    if (!bookingColumns.has(name)) db.exec(`ALTER TABLE bookings ADD COLUMN ${name} TEXT`)
  }
}

export function createDatabase(
  databasePath = process.env.DATABASE_PATH ?? './data/nativeride.sqlite',
  { seedSamples = process.env.NODE_ENV !== 'production' } = {},
) {
  if (databasePath !== ':memory:') {
    mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true })
  }

  const db = new Database(databasePath)
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')
  db.pragma('journal_mode = WAL')
  db.exec(readFileSync(schemaPath, 'utf8'))
  ensureUserAuthColumns(db)
  ensureFeatureColumns(db)
  if (seedSamples) seedDemoData(db)
  return db
}

function seedDemoData(db) {
  const seededAt = new Date().toISOString()
  const seed = db.transaction(() => {
    const addUser = db.prepare(`
      INSERT OR IGNORE INTO users (user_id, display_name, email, phone, password_hash, role, is_sample, created_at)
      VALUES (?, ?, ?, NULL, ?, ?, 1, ?)
    `)

    addUser.run(sampleIds.driverUser, 'Sample NativeRide Driver', demoAuth.driverEmail, bcrypt.hashSync(demoAuth.driverPassword, 12), 'driver', seededAt)
    addUser.run(sampleIds.passenger, 'Sample Passenger One', demoAuth.passengerEmail, bcrypt.hashSync(demoAuth.passengerPassword, 12), 'passenger', seededAt)
    addUser.run(sampleIds.secondPassenger, 'Sample Passenger Two', demoAuth.secondPassengerEmail, bcrypt.hashSync(demoAuth.secondPassengerPassword, 12), 'passenger', seededAt)

    db.prepare(`
      INSERT OR IGNORE INTO driver_profiles (driver_id, user_id, bio, created_at)
      VALUES (?, ?, ?, ?)
    `).run(sampleIds.driver, sampleIds.driverUser, 'Demo profile for local API testing; not a real driver.', seededAt)

    db.prepare(`
      INSERT OR IGNORE INTO vehicles
        (vehicle_id, driver_id, make, model, color, registration_number, passenger_seats, is_sample, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
    `).run(sampleIds.vehicle, sampleIds.driver, 'Sample', 'Demo car', 'Green', 'SAMPLE-NOT-REAL', 4, seededAt)

    const insertTrip = db.prepare(`
      INSERT OR IGNORE INTO trips
        (trip_id, driver_id, origin, destination, departure_at, total_seats, available_seats,
         estimated_cost_per_passenger, status, is_sample, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', 1, ?)
    `)
    const routes = [
      ['Chennai', 'Madurai', 7, 3, 650],
      ['Chennai', 'Coimbatore', 14, 3, 550],
      ['Chennai', 'Trichy', 21, 3, 400],
    ]
    routes.forEach(([origin, destination, days, seats, cost], index) => {
      insertTrip.run(
        sampleIds.trips[index],
        sampleIds.driver,
        origin,
        destination,
        futureDeparture(days),
        seats,
        seats,
        cost,
        seededAt,
      )
    })
  })

  seed.immediate()
}

export function newId() {
  return randomUUID()
}
