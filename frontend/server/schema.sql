CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 100),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'passenger' CHECK (role IN ('passenger', 'driver')),
  is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS driver_profiles (
  driver_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  bio TEXT NOT NULL DEFAULT '' CHECK (length(bio) <= 500),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS vehicles (
  vehicle_id TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES driver_profiles(driver_id) ON DELETE CASCADE,
  make TEXT NOT NULL CHECK (length(trim(make)) BETWEEN 1 AND 60),
  model TEXT NOT NULL CHECK (length(trim(model)) BETWEEN 1 AND 60),
  color TEXT NOT NULL CHECK (length(trim(color)) BETWEEN 1 AND 40),
  registration_number TEXT NOT NULL COLLATE NOCASE UNIQUE,
  passenger_seats INTEGER NOT NULL CHECK (passenger_seats BETWEEN 1 AND 8),
  is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trips (
  trip_id TEXT PRIMARY KEY,
  driver_id TEXT NOT NULL REFERENCES driver_profiles(driver_id),
  origin TEXT NOT NULL CHECK (length(trim(origin)) BETWEEN 1 AND 120),
  destination TEXT NOT NULL CHECK (length(trim(destination)) BETWEEN 1 AND 120),
  departure_at TEXT NOT NULL,
  total_seats INTEGER NOT NULL CHECK (total_seats BETWEEN 1 AND 8),
  available_seats INTEGER NOT NULL CHECK (available_seats BETWEEN 0 AND total_seats),
  estimated_cost_per_passenger REAL NOT NULL CHECK (estimated_cost_per_passenger >= 0),
  fuel_cost REAL NOT NULL DEFAULT 0 CHECK (fuel_cost >= 0),
  toll_cost REAL NOT NULL DEFAULT 0 CHECK (toll_cost >= 0),
  parking_cost REAL NOT NULL DEFAULT 0 CHECK (parking_cost >= 0),
  cost_details_available INTEGER NOT NULL DEFAULT 0 CHECK (cost_details_available IN (0, 1)),
  festival TEXT CHECK (festival IS NULL OR festival IN ('pongal', 'diwali')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'cancelled', 'completed')),
  is_sample INTEGER NOT NULL DEFAULT 0 CHECK (is_sample IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS trip_stops (
  stop_id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(trip_id) ON DELETE CASCADE,
  stop_order INTEGER NOT NULL CHECK (stop_order BETWEEN 1 AND 20),
  location TEXT NOT NULL CHECK (length(trim(location)) BETWEEN 1 AND 120),
  estimated_arrival_at TEXT,
  UNIQUE (trip_id, stop_order)
);

CREATE TABLE IF NOT EXISTS bookings (
  booking_id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(trip_id),
  passenger_id TEXT NOT NULL REFERENCES users(user_id),
  seats INTEGER NOT NULL CHECK (seats BETWEEN 1 AND 8),
  pickup_location TEXT,
  dropoff_location TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
  created_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_passenger_and_trip
  ON bookings (trip_id, passenger_id)
  WHERE status = 'confirmed';

CREATE INDEX IF NOT EXISTS trips_search_idx
  ON trips (status, departure_at, origin, destination);

CREATE INDEX IF NOT EXISTS bookings_passenger_idx
  ON bookings (passenger_id, created_at);

CREATE TABLE IF NOT EXISTS notifications (
  notification_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  notification_type TEXT NOT NULL CHECK (notification_type IN ('booking', 'cancellation', 'trip_status')),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 240),
  related_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  read_at TEXT
);

CREATE INDEX IF NOT EXISTS notifications_user_idx
  ON notifications (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS reviews (
  review_id TEXT PRIMARY KEY,
  booking_id TEXT NOT NULL UNIQUE REFERENCES bookings(booking_id),
  trip_id TEXT NOT NULL REFERENCES trips(trip_id),
  passenger_id TEXT NOT NULL REFERENCES users(user_id),
  driver_id TEXT NOT NULL REFERENCES driver_profiles(driver_id),
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '' CHECK (length(comment) <= 1000),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS reviews_driver_idx
  ON reviews (driver_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trip_reports (
  report_id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(trip_id),
  reporter_id TEXT NOT NULL REFERENCES users(user_id),
  reason TEXT NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 80),
  details TEXT NOT NULL DEFAULT '' CHECK (length(details) <= 2000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'resolved', 'dismissed')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS trip_reports_status_idx
  ON trip_reports (status, created_at DESC);
