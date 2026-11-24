import type {
  BookingCancellationReason,
  BookingStatus,
  DayOfWeek,
  RideOfferStatus,
  TripStatus,
  VehicleType,
} from './enums.js';

export interface LabelledPoint {
  label: string;
  lat: number;
  lng: number;
}

/** A human label for a raw GPS point, so other members never see "Current location". */
export interface ReverseGeocode {
  label: string;
  locality: string | null;
}

export interface PlaceSuggestion {
  placeId: string;
  title: string;
  subtitle: string;
}

export interface Place {
  placeId: string;
  name: string;
  address: string;
  locality: string;
  lat: number;
  lng: number;
}

export interface RouteOption {
  index: number;
  polyline: string;
  distanceMeters: number;
  durationSeconds: number;
  summary: string;
}

export interface RoutePreview {
  provider: string;
  /** True when distances/times are estimates rather than road routing (development only). */
  approximate: boolean;
  routes: RouteOption[];
}

export interface RidePreferences {
  sameGenderOnly?: boolean;
  noSmoking?: boolean;
  music?: boolean;
  ac?: boolean;
}

/** What other members can see about a person. Never includes phone, email or addresses. */
export interface PublicMember {
  id: string;
  firstName: string;
  lastInitial: string | null;
  photoUrl: string | null;
  /** Null until enough ratings exist that one rater's stars can't be inferred from it. */
  ratingAverage: number | null;
  ratingCount: number;
  reliabilityScore: number;
  completedTrips: number;
  verified: boolean;
  memberSince: string;
}

export interface VehicleSummary {
  type: VehicleType;
  make: string;
  model: string;
  colour: string;
  /** Full registration only once a booking is confirmed; masked otherwise. */
  registration: string;
}

export interface Contribution {
  amount: number;
  currency: string;
}

export interface RideOffer {
  id: string;
  status: RideOfferStatus;
  isRecurring: boolean;
  origin: LabelledPoint;
  destination: LabelledPoint;
  departureAt: string | null;
  recurrenceDays: DayOfWeek[];
  departureTime: string | null;
  startDate: string | null;
  endDate: string | null;
  departureWindowMinutes: number;
  seatsOffered: number;
  pickupRadiusMeters: number;
  maxDetourMinutes: number;
  contributionPerSeat: Contribution | null;
  preferences: RidePreferences;
  autoAccept: boolean;
  vehicle: VehicleSummary & { id: string };
  route: { polyline: string; distanceMeters: number; durationSeconds: number };
  upcomingTrips: DriverTripSummary[];
}

export interface DriverTripSummary {
  id: string;
  departureAt: string;
  status: TripStatus;
  seatsTotal: number;
  seatsBooked: number;
  pendingRequests: number;
}

export interface SearchResult {
  requestId: string;
  approximateRouting: boolean;
  results: MatchResult[];
}

export interface MatchResult {
  matchId: string;
  tripId: string;
  score: number;
  reasons: string[];
  departureAt: string;
  pickup: { lat: number; lng: number; walkMeters: number; eta: string };
  dropoff: { lat: number; lng: number; walkMeters: number; eta: string };
  contribution: Contribution | null;
  seatsAvailable: number;
  vehicle: VehicleSummary;
  driver: PublicMember;
  route: { polyline: string; origin: LabelledPoint; destination: LabelledPoint };
  preferences: RidePreferences;
}

export interface BookingEventView {
  status: BookingStatus;
  at: string;
  by: 'PASSENGER' | 'DRIVER' | 'SYSTEM' | 'ADMIN';
}

export interface Booking {
  id: string;
  /** Which side of the booking the viewer is on. */
  viewerRole: 'PASSENGER' | 'DRIVER';
  status: BookingStatus;
  seats: number;
  pickup: LabelledPoint & { eta: string };
  dropoff: LabelledPoint & { eta: string };
  contribution: (Contribution & { breakdown: Record<string, number> | null }) | null;
  messageToDriver: string | null;
  expiresAt: string | null;
  cancellation: { by: string; reason: BookingCancellationReason; note: string | null; at: string } | null;
  trip: {
    id: string;
    status: TripStatus;
    departureAt: string;
    origin: LabelledPoint;
    destination: LabelledPoint;
    polyline: string;
    vehicle: VehicleSummary;
    driver: PublicMember;
  };
  passenger: PublicMember;
  events: BookingEventView[];
  conversationId: string | null;
  canRate: boolean;
}

export interface TripPassenger {
  bookingId: string;
  status: BookingStatus;
  seats: number;
  passenger: PublicMember;
  pickup: LabelledPoint & { eta: string };
  dropoff: LabelledPoint & { eta: string };
  contribution: Contribution | null;
  messageToDriver: string | null;
  expiresAt: string | null;
}

/** The driver's view of one dated trip. */
export interface DriverTrip {
  id: string;
  rideOfferId: string;
  status: TripStatus;
  departureAt: string;
  origin: LabelledPoint;
  destination: LabelledPoint;
  polyline: string;
  seatsTotal: number;
  seatsBooked: number;
  vehicle: VehicleSummary;
  passengers: TripPassenger[];
  requests: TripPassenger[];
}

export interface LocationSample {
  lat: number;
  lng: number;
  headingDegrees: number | null;
  speedMps: number | null;
  recordedAt: string;
}

export interface ChatMessage {
  id: string;
  senderId: string | null;
  kind: 'TEXT' | 'QUICK_REPLY' | 'SYSTEM';
  body: string;
  createdAt: string;
}
