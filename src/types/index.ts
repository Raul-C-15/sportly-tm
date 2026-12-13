export type SportCategory =
  | 'Fotbal Sintetic'
  | 'Baschet'
  | 'Padel'
  | 'Tenis'
  | 'Ping Pong'
  | 'Alergat'
  | 'Bicicletă'
  | 'Volei & Fitness';

export type SkillLevel =
  | 'Relaxat / Începător'
  | 'Intermediar'
  | 'Competitiv';

export type CostFilter = 'Toate' | 'Gratis' | 'Cu plată';

export type VenueCostFilter = 'all' | 'free' | 'paid';

export type CrowdLevel = 'Liber / Lejer' | 'Moderat' | 'Aglomerat seara';

export type AvatarColor =
  | 'emerald'
  | 'teal'
  | 'lime'
  | 'amber'
  | 'sky'
  | 'indigo'
  | 'rose'
  | 'violet';

export type ActiveTab = 'feed' | 'map' | 'players' | 'create' | 'profile';

export type BookingMode = 'none' | 'request' | 'live';

export type BookingStatus = 'pending' | 'confirmed' | 'rejected' | 'cancelled';

export interface PlayerSportSkill {
  sport: SportCategory;
  customLabel?: string;
  level: SkillLevel;
}

export interface PlayerProfile {
  id: string;
  email?: string;
  revolutTag?: string;
  name: string;
  age: number;
  neighborhood: string;
  avatarColor: AvatarColor;
  avatarUrl?: string;
  bio: string;
  preferredSports: PlayerSportSkill[];
  availability: string;
  vibeTag: string;
  matchesPlayedBase: number;
  favoriteSport: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  matchId?: string;
  openChat?: boolean;
  read: boolean;
  createdAt: number;
  kind:
    | 'join'
    | 'full'
    | 'spot_open'
    | 'chat'
    | 'calendar'
    | 'invite'
    | 'reminder'
    | 'booking'
    | 'system';
}

export interface VenueStatusReport {
  id: string;
  venueId: string;
  userId: string;
  authorName: string;
  statusTags: string[];
  crowdLevel: CrowdLevel;
  note: string;
  createdAt: number;
}

export interface Venue {
  id: string;
  name: string;
  neighborhood: string;
  address: string;
  lat: number;
  lng: number;
  isFree: boolean;
  hourlyRate: number;
  sports: SportCategory[];
  sportLabels?: string[];
  surface: string;
  hasLighting: boolean;
  lightingNote: string;
  hasParking: boolean;
  parkingNote: string;
  hasLockerRooms: boolean;
  lockerNote: string;
  extraPerks?: string[];
  description: string;
  phone?: string;
  whatsapp?: string;
  websiteUrl?: string;
  isPartner?: boolean;
  bookingMode?: BookingMode;
  isCustom?: boolean;
  source?: 'curated' | 'osm' | 'custom';
  osmId?: string;
}

export interface VenueBooking {
  id: string;
  venueId: string;
  venueName: string;
  venueAddress: string;
  matchId?: string | null;
  organizerId: string;
  sport: SportCategory;
  playersCount: number;
  startTimeISO: string;
  endTimeISO: string;
  status: BookingStatus;
  source: 'app' | 'phone_manual';
  proposedNote?: string | null;
  respondedAtISO?: string | null;
  createdAtISO: string;
  /** Stored only locally in organizer's session or fetched on-demand via get_organizer_booking_secret */
  confirmToken?: string;
  organizerPhone?: string;
}

export interface BookingTokenDetails {
  found: boolean;
  bookingId?: string;
  venueId?: string;
  venueName?: string;
  venueAddress?: string;
  matchId?: string | null;
  matchTitle?: string | null;
  sport?: SportCategory;
  playersCount?: number;
  totalSpots?: number;
  startTimeISO?: string;
  endTimeISO?: string;
  status?: BookingStatus;
  proposedNote?: string | null;
  respondedAtISO?: string | null;
  createdAtISO?: string;
  organizerName?: string;
  organizerPhone?: string;
  isExpired?: boolean;
  isReadonly?: boolean;
}

export interface CreateBookingRequestInput {
  venueId: string;
  matchId?: string | null;
  sport: SportCategory;
  playersCount: number;
  dateISO: string;
  time: string;
  durationMinutes: number;
  organizerPhone: string;
}

export interface MatchMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt: number;
}

export interface EquipmentItem {
  id: string;
  matchId: string;
  label: string;
  claimedByUserId?: string;
  claimedByName?: string;
  createdAt: number;
}

export interface MatchKudosVote {
  matchId: string;
  voterId: string;
  targetUserId: string;
}

export interface Match {
  id: string;
  sport: SportCategory;
  sportSubLabel?: string;
  skillLevel: SkillLevel;
  title: string;
  venueId: string;
  venueName: string;
  neighborhood: string;
  address: string;
  isFree: boolean;
  totalCost: number;
  revolutTag?: string;
  dateISO: string;
  time: string;
  displayDayHint?: string;
  totalSpots: number;
  hostId: string;
  playerIds: string[];
  paidPlayerIds?: string[];
  guestFriendsCount: number;
  hostNote: string;
  finalScore?: string;
  equipment?: EquipmentItem[];
  messages?: MatchMessage[];
  createdAt: number;
}

export interface UpdateMatchInput {
  title: string;
  skillLevel: SkillLevel;
  dateISO: string;
  time: string;
  totalSpots: number;
  guestFriendsCount: number;
  isFree: boolean;
  totalCost: number;
  revolutTag?: string;
  hostNote: string;
}

export interface UserGeoLocation {
  lat: number;
  lng: number;
  label: string;
  isFallbackNeighborhood?: boolean;
}

export interface CustomPinDraft {
  lat: number;
  lng: number;
  neighborhood: string;
}

export interface CreateMatchInput {
  sport: SportCategory;
  sportSubLabel?: string;
  skillLevel: SkillLevel;
  title: string;
  venueId: string;
  customVenue?: {
    name: string;
    neighborhood: string;
    address: string;
    isFree: boolean;
    lat?: number;
    lng?: number;
  };
  isFree: boolean;
  totalCost: number;
  revolutTag?: string;
  equipmentLabels?: string[];
  dateISO: string;
  time: string;
  totalSpots: number;
  alreadyJoinedCount: number;
  hostNote: string;
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'info' | 'warning';
}

export interface SportlyPersistedState {
  version: number;
  currentUserId: string;
  users: Record<string, PlayerProfile>;
  venues: Venue[];
  venueReports?: VenueStatusReport[];
  matches: Match[];
}
