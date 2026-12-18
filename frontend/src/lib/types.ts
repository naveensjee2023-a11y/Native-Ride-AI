export type Ride = {
  trip_id: string
  driver_id?: string
  origin: string
  destination: string
  departure_at: string
  total_seats?: number
  available_seats: number
  estimated_cost_per_passenger: number
  driver_name: string
  is_sample?: number
  status?: string
  festival?: 'pongal' | 'diwali' | null
  fuel_cost?: number
  toll_cost?: number
  parking_cost?: number
  cost_details_available?: number
  driver_rating?: { average: number | null; review_count: number }
  reviews?: TripReview[]
  matched_pickup?: string
  matched_dropoff?: string
  overlap_stops?: string[]
  time_difference_minutes?: number | null
  stops?: TripStop[]
}

export type TripStop = {
  stop_id?: string
  stop_order: number
  location: string
  estimated_arrival_at: string | null
}

export type Booking = {
  booking_id: string
  trip_id: string
  passenger_id: string
  seats: number
  status: 'confirmed' | 'cancelled'
  created_at: string
  origin?: string
  destination?: string
  departure_at?: string
  driver_id?: string
  pickup_location?: string | null
  dropoff_location?: string | null
  trip_status?: string
  has_review?: number
}

export type TripReview = {
  rating: number
  comment: string
  created_at: string
  passenger_name: string
}

export type Notification = {
  notification_id: string
  notification_type: 'booking' | 'cancellation' | 'trip_status'
  message: string
  related_id: string
  created_at: string
  read_at: string | null
}

export type TripReport = {
  report_id: string
  trip_id: string
  reason: string
  details: string
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed'
  created_at: string
  reporter_name: string
  origin: string
  destination: string
  departure_at: string
  trip_status: string
}

export type DemoIdentity = {
  passengerId: string
  driverUserId: string
  driverProfileId: string
}

export const DEMO_IDS: DemoIdentity = {
  passengerId: '00000000-0000-4000-8000-000000000002',
  driverUserId: '00000000-0000-4000-8000-000000000001',
  driverProfileId: '00000000-0000-4000-8000-000000000011',
}
