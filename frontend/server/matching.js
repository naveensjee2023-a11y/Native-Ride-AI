const FESTIVALS = new Set(['pongal', 'diwali'])

function normalizeLocation(location) {
  return location.trim().normalize('NFKC').toLocaleLowerCase('en-IN')
}

export function calculateSharedCost({ fuel, tolls, parking }, passengerSeats) {
  if (!Number.isSafeInteger(passengerSeats) || passengerSeats < 1 || passengerSeats > 8) {
    throw new RangeError('passengerSeats must be a whole number between 1 and 8.')
  }
  const expenses = { fuel, tolls, parking }
  for (const [name, amount] of Object.entries(expenses)) {
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
      throw new RangeError(`${name} must be a number between 0 and 1000000.`)
    }
    if (Number(amount.toFixed(2)) !== amount) {
      throw new RangeError(`${name} may have at most two decimal places.`)
    }
  }
  const total = fuel + tolls + parking
  const totalCents = Math.round(total * 100)
  return {
    fuel,
    tolls,
    parking,
    total: totalCents / 100,
    perPassenger: Math.round(totalCents / passengerSeats) / 100,
  }
}

export function matchRoute({ route, origin, destination, pickup = origin, dropoff = destination }) {
  const requestedStart = normalizeLocation(pickup)
  const requestedEnd = normalizeLocation(dropoff)
  const routeLocations = route.map(normalizeLocation)
  const startIndex = routeLocations.indexOf(requestedStart)
  if (startIndex < 0) return null
  const endIndex = routeLocations.findIndex((location, index) => index > startIndex && location === requestedEnd)
  if (endIndex < 0 || requestedStart === requestedEnd) return null
  return {
    matched_pickup: route[startIndex],
    matched_dropoff: route[endIndex],
    overlap_stops: route.slice(startIndex, endIndex + 1),
    overlap_stop_count: endIndex - startIndex + 1,
    requested_origin: origin,
    requested_destination: destination,
  }
}

export function matchTrips(trips, { origin, destination, pickup = origin, dropoff = destination, departureAt, toleranceMinutes = 120 }) {
  if (typeof origin !== 'string' || !origin.trim() || typeof destination !== 'string' || !destination.trim()) {
    throw new TypeError('origin and destination are required.')
  }
  if (typeof pickup !== 'string' || !pickup.trim() || typeof dropoff !== 'string' || !dropoff.trim()) {
    throw new TypeError('pickup and dropoff must be non-empty locations.')
  }
  if (!Number.isSafeInteger(toleranceMinutes) || toleranceMinutes < 0 || toleranceMinutes > 1440) {
    throw new RangeError('toleranceMinutes must be between 0 and 1440.')
  }
  const requestedTime = departureAt === undefined ? null : Date.parse(departureAt)
  if (departureAt !== undefined && !Number.isFinite(requestedTime)) {
    throw new TypeError('departureAt must be a valid date-time.')
  }
  return trips.flatMap((trip) => {
    const routeMatch = matchRoute({
      route: [trip.origin, ...(trip.stops ?? []).map((stop) => stop.location), trip.destination],
      origin,
      destination,
      pickup,
      dropoff,
    })
    if (!routeMatch) return []
    const tripTime = Date.parse(trip.departure_at)
    if (!Number.isFinite(tripTime)) return []
    const timeDifferenceMinutes = requestedTime === null
      ? null
      : Math.abs(tripTime - requestedTime) / 60_000
    if (timeDifferenceMinutes !== null && timeDifferenceMinutes > toleranceMinutes) return []
    return [{
      ...trip,
      ...routeMatch,
      time_difference_minutes: timeDifferenceMinutes === null ? null : Math.round(timeDifferenceMinutes),
    }]
  }).sort((left, right) => {
    if (left.time_difference_minutes !== right.time_difference_minutes) {
      if (left.time_difference_minutes === null) return 1
      if (right.time_difference_minutes === null) return -1
      return left.time_difference_minutes - right.time_difference_minutes
    }
    return right.overlap_stop_count - left.overlap_stop_count
  })
}

export function festivalFilter(value) {
  if (value === undefined || value === '') return null
  if (typeof value !== 'string' || !FESTIVALS.has(value.toLocaleLowerCase('en-IN'))) {
    throw new TypeError('festival must be pongal or diwali.')
  }
  return value.toLocaleLowerCase('en-IN')
}
