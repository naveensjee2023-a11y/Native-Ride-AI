import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateSharedCost, matchRoute, matchTrips } from './matching.js'

test('matches ordered route overlap through published stops, case-insensitively', () => {
  const match = matchRoute({
    route: ['Chennai', 'Vellore', 'Salem', 'Coimbatore'],
    origin: 'Vellore',
    destination: 'Coimbatore',
  })
  assert.deepEqual(match.overlap_stops, ['Vellore', 'Salem', 'Coimbatore'])
  assert.equal(match.matched_pickup, 'Vellore')
  assert.equal(matchRoute({
    route: ['Chennai', 'Vellore', 'Salem'],
    origin: 'Salem',
    destination: 'Vellore',
  }), null)
})

test('filters route matches by departure-time tolerance and ranks closest departures', () => {
  const requestedAt = '2030-01-01T09:00:00Z'
  const candidates = [
    { trip_id: 'later', origin: 'Chennai', destination: 'Salem', departure_at: '2030-01-01T10:00:00Z', stops: [{ location: 'Vellore' }] },
    { trip_id: 'closest', origin: 'Madurai', destination: 'Coimbatore', departure_at: '2030-01-01T09:15:00Z', stops: [{ location: 'Vellore' }, { location: 'Salem' }] },
    { trip_id: 'too-late', origin: 'Chennai', destination: 'Salem', departure_at: '2030-01-01T12:00:01Z', stops: [{ location: 'Vellore' }] },
  ]
  const result = matchTrips(candidates, {
    origin: 'Vellore',
    destination: 'Salem',
    departureAt: requestedAt,
    toleranceMinutes: 120,
  })
  assert.deepEqual(result.map((trip) => trip.trip_id), ['closest', 'later'])
  assert.equal(result[0].time_difference_minutes, 15)
})

test('calculates a transparent rounded share of fuel, toll, and parking expenses', () => {
  assert.deepEqual(calculateSharedCost({ fuel: 1000, tolls: 125.5, parking: 24.5 }, 3), {
    fuel: 1000,
    tolls: 125.5,
    parking: 24.5,
    total: 1150,
    perPassenger: 383.33,
  })
  assert.throws(() => calculateSharedCost({ fuel: -1, tolls: 0, parking: 0 }, 2), /fuel/)
  assert.throws(() => calculateSharedCost({ fuel: 1, tolls: 0, parking: 0 }, 0), /passengerSeats/)
})
