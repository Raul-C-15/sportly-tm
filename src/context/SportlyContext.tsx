import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  buildInitialState,
  CURRENT_USER_ID,
  INITIAL_ALL_VENUES,
  INITIAL_CURATED_VENUES,
  INITIAL_VENUE_REPORTS,
  STATE_VERSION,
  STORAGE_KEY,
} from '../data/mockData';
import {
  clearRuntimeSupabaseConfig,
  getSupabaseClient,
  resolveSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../lib/supabaseClient';
import type {
  ActiveTab,
  AppNotification,
  AvatarColor,
  CreateMatchInput,
  CrowdLevel,
  EquipmentItem,
  Match,
  MatchMessage,
  PlayerProfile,
  SportCategory,
  SportlyPersistedState,
  ToastMessage,
  UpdateMatchInput,
  UserGeoLocation,
  Venue,
  VenueStatusReport,
} from '../types';
import {
  NEIGHBORHOOD_COORDS,
  calculateCostPerPlayer,
  detectNearestNeighborhood,
  formatMatchDateTime,
  formatRON,
  haversineMeters,
  normalizeRevolutTag,
} from '../utils/sportConfig';
import {
  ALL_VENUES_STORAGE_KEY,
  fetchTimisoaraOsmVenues,
  loadSavedAllVenues,
  mergeAndDeduplicateVenues,
  purgeLegacyStorageKeys,
  saveAllVenuesToStorage,
} from '../utils/overpassService';

export interface AddVenueOnMapInput {
  name: string;
  lat: number;
  lng: number;
  neighborhood?: string;
  address?: string;
  sports: SportCategory[];
  isFree: boolean;
  hourlyRate?: number;
  surface?: string;
  hasLighting?: boolean;
}

export interface RegisterAccountInput {
  email: string;
  password?: string;
  name: string;
  age: number;
  neighborhood: string;
  favoriteSport: SportCategory;
  avatarColor: AvatarColor;
}

interface RealtimeBroadcastPayload {
  senderTabId: string;
  actorName: string;
  actorId: string;
  eventType:
    | 'join'
    | 'leave'
    | 'chat'
    | 'create_match'
    | 'update_match'
    | 'delete_match'
    | 'add_venue'
    | 'profile_update'
    | 'venue_report'
    | 'equipment_update'
    | 'payment_update';
  matchId?: string;
  matchTitle?: string;
  spotsLeftAfter?: number;
  chatPreview?: string;
}

const TIMISOARA_CITY_CENTER = { lat: 45.7537, lng: 21.2257 };
const TAB_USER_SESSION_KEY = 'sportlytm_tab_user_id_v1';
const WELCOME_DISMISSED_SESSION_KEY = 'sportlytm_welcome_dismissed_v1';
const NOTIFICATIONS_STORAGE_PREFIX = 'sportlytm_notifs_v1_';
const REALTIME_CHANNEL_NAME = 'sportlytm_realtime_v1';

const GUEST_VISITOR_PROFILE: PlayerProfile = {
  id: '__guest__',
  name: 'Vizitator SportlyTM',
  age: 25,
  neighborhood: 'Centru / Cetate',
  avatarColor: 'emerald',
  bio: 'Creează-ți contul gratuit în 20 de secunde pentru a te înscrie la meciuri, a crea jocuri noi și a discuta în chat cu jucătorii din Timișoara.',
  preferredSports: [{ sport: 'Fotbal Sintetic', level: 'Intermediar' }],
  availability: 'Seara & Weekend',
  vibeTag: 'Hai la mișcare în Timișoara!',
  matchesPlayedBase: 0,
  favoriteSport: 'Fotbal Sintetic',
};

const TAB_INSTANCE_ID = `tab-${Date.now()}-${Math.random()
  .toString(36)
  .slice(2, 7)}`;

function getTabSessionUserId(users: Record<string, PlayerProfile>): string {
  try {
    const saved = window.sessionStorage.getItem(TAB_USER_SESSION_KEY);
    if (saved && users[saved]) {
      return saved;
    }
  } catch {
    // ignore
  }
  return users[CURRENT_USER_ID] ? CURRENT_USER_ID : Object.keys(users)[0];
}

function loadNotificationsForUser(userId: string): AppNotification[] {
  try {
    const raw = window.localStorage.getItem(
      `${NOTIFICATIONS_STORAGE_PREFIX}${userId}`
    );
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed as AppNotification[];
    }
  } catch {
    // ignore
  }
  return [
    {
      id: 'welcome-notif-1',
      title: 'Bine ai venit pe SportlyTM! 🎾⚽',
      body: 'Primești aici notificări live când se ocupă locurile, când se eliberează un loc sau când cineva scrie în chatul meciurilor tale.',
      matchId: 'match-upt-fotbal-5v5',
      read: false,
      createdAt: Date.now() - 1000 * 60 * 18,
      kind: 'system',
    },
  ];
}

function saveNotificationsForUser(
  userId: string,
  items: AppNotification[]
): void {
  try {
    window.localStorage.setItem(
      `${NOTIFICATIONS_STORAGE_PREFIX}${userId}`,
      JSON.stringify(items.slice(0, 35))
    );
  } catch {
    // ignore
  }
}

function loadPersistedState(): SportlyPersistedState {
  purgeLegacyStorageKeys();
  const savedAllVenues = loadSavedAllVenues();

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SportlyPersistedState>;
      if (
        parsed &&
        parsed.version === STATE_VERSION &&
        parsed.users &&
        Array.isArray(parsed.venues) &&
        Array.isArray(parsed.matches)
      ) {
        const resolvedUserId = getTabSessionUserId(parsed.users);
        return {
          ...(parsed as SportlyPersistedState),
          currentUserId: resolvedUserId,
          venueReports: Array.isArray(parsed.venueReports)
            ? parsed.venueReports
            : structuredClone(INITIAL_VENUE_REPORTS),
          venues:
            savedAllVenues && savedAllVenues.length >= parsed.venues.length
              ? savedAllVenues
              : (parsed.venues as Venue[]),
        };
      }
    }
  } catch {
    // Fallback cleanly
  }

  const initial = buildInitialState();
  initial.currentUserId = getTabSessionUserId(initial.users);
  if (savedAllVenues && savedAllVenues.length > initial.venues.length) {
    initial.venues = savedAllVenues;
  }
  return initial;
}

function getInitialMatchIdFromUrl(matches: Match[]): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('match');
    if (id && matches.some((m) => m.id === id)) {
      return id;
    }
  } catch {
    // Ignore
  }
  return null;
}

function syncMatchUrlParam(matchId: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (matchId) {
      url.searchParams.set('match', matchId);
    } else {
      url.searchParams.delete('match');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore
  }
}

interface SportlyContextValue {
  currentUser: PlayerProfile;
  currentUserId: string;
  users: Record<string, PlayerProfile>;
  venues: Venue[];
  venueReports: VenueStatusReport[];
  submitVenueReport: (input: {
    venueId: string;
    statusTags: string[];
    crowdLevel: CrowdLevel;
    note: string;
  }) => void;
  matches: Match[];
  // Cloud & Multi-User Auth
  isSupabaseCloudActive: boolean;
  isCloudAuthenticated: boolean;
  supabaseConfigSource: 'env' | 'runtime' | null;
  authModalOpen: boolean;
  authModalInitialTab: 'register' | 'login';
  openAuthModal: (defaultTab?: 'register' | 'login') => void;
  closeAuthModal: () => void;
  switchLocalUser: (userId: string) => void;
  registerAccount: (input: RegisterAccountInput) => Promise<boolean>;
  signInAccount: (email: string, password?: string) => Promise<boolean>;
  sendMagicLinkEmail: (email: string) => Promise<boolean>;
  signInWithGoogleOAuth: () => Promise<void>;
  signOutCloudSession: () => Promise<void>;
  connectRuntimeSupabase: (url: string, anonKey: string) => Promise<boolean>;
  disconnectRuntimeSupabase: () => void;
  seedSupabaseDemoMatches: () => Promise<void>;
  // Notifications
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  pushNotification: (
    item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>
  ) => void;
  // Venues & Geolocation
  isFetchingVenues: boolean;
  refreshVenuesFromMap: () => Promise<void>;
  addVenueOnMap: (input: AddVenueOnMapInput) => Venue | null;
  userLocation: UserGeoLocation | null;
  isLocatingUser: boolean;
  requestUserLocation: () => void;
  clearUserLocation: () => void;
  // Navigation & Modals
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  selectedMatchId: string | null;
  openMatchDetails: (matchId: string, defaultSection?: 'details' | 'chat') => void;
  initialModalSection: 'details' | 'chat';
  closeMatchDetails: () => void;
  inspectedPlayerId: string | null;
  openPlayerProfile: (playerId: string) => void;
  closePlayerProfile: () => void;
  focusedVenueId: string | null;
  setFocusedVenueId: (venueId: string | null) => void;
  navigateToVenueOnMap: (venueId: string) => void;
  prefilledVenueId: string | null;
  clearPrefilledVenue: () => void;
  startCreateMatchAtVenue: (venueId: string) => void;
  feedResetSignal: number;
  // Match Actions
  toggleJoinMatch: (matchId: string) => void;
  toggleMatchPaymentStatus: (matchId: string) => void;
  toggleClaimEquipment: (matchId: string, itemId: string) => void;
  addEquipmentItem: (matchId: string, label: string) => void;
  createMatch: (input: CreateMatchInput) => void;
  updateMatch: (matchId: string, updates: UpdateMatchInput) => void;
  deleteMatch: (matchId: string) => void;
  addMatchMessage: (matchId: string, text: string) => void;
  buildMatchShareData: (matchId: string) => {
    shareUrl: string;
    shareText: string;
    whatsappUrl: string;
  } | null;
  copyMatchInvite: (matchId: string) => Promise<void>;
  updateCurrentUserProfile: (updates: Partial<PlayerProfile>) => void;
  resetDemoData: () => void;
  toasts: ToastMessage[];
  addToast: (
    title: string,
    description?: string,
    variant?: ToastMessage['variant']
  ) => void;
  dismissToast: (id: string) => void;
}

const SportlyContext = createContext<SportlyContextValue | undefined>(undefined);

export const SportlyProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [state, setState] = useState<SportlyPersistedState>(loadPersistedState);
  const [supabaseConnVersion, setSupabaseConnVersion] = useState<number>(0);
  const [cloudAuthUserId, setCloudAuthUserId] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalInitialTab, setAuthModalInitialTab] = useState<
    'register' | 'login'
  >('register');
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    loadNotificationsForUser(state.currentUserId)
  );
  const [isFetchingVenues, setIsFetchingVenues] = useState<boolean>(false);
  const [userLocation, setUserLocation] = useState<UserGeoLocation | null>(null);
  const [isLocatingUser, setIsLocatingUser] = useState<boolean>(false);
  const [activeTab, setActiveTabState] = useState<ActiveTab>('feed');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(() =>
    getInitialMatchIdFromUrl(state.matches)
  );
  const [initialModalSection, setInitialModalSection] = useState<
    'details' | 'chat'
  >('details');
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(null);
  const [focusedVenueId, setFocusedVenueId] = useState<string | null>(null);
  const [prefilledVenueId, setPrefilledVenueId] = useState<string | null>(null);
  const [feedResetSignal, setFeedResetSignal] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const stateRef = useRef<SportlyPersistedState>(state);
  stateRef.current = state;

  const supabaseCfg = useMemo(
    () => resolveSupabaseConfig(),
    [supabaseConnVersion]
  );
  const supabase = useMemo(() => getSupabaseClient(), [supabaseConnVersion]);
  const isSupabaseCloudActive = Boolean(supabase);

  // Reload per-user notifications whenever currentUserId switches
  useEffect(() => {
    setNotifications(loadNotificationsForUser(state.currentUserId));
  }, [state.currentUserId]);

  // Persist shared state to localStorage (preserving per-tab session user)
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      saveAllVenuesToStorage(state.venues);
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const pushNotification = useCallback(
    (item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
      const notif: AppNotification = {
        ...item,
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        read: false,
        createdAt: Date.now(),
      };
      setNotifications((prev) => {
        const next = [notif, ...prev].slice(0, 35);
        saveNotificationsForUser(stateRef.current.currentUserId, next);
        return next;
      });
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      saveNotificationsForUser(stateRef.current.currentUserId, next);
      return next;
    });
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => {
      const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
      saveNotificationsForUser(stateRef.current.currentUserId, next);
      return next;
    });
  }, []);

  const emitBroadcastEvent = useCallback((payload: RealtimeBroadcastPayload) => {
    try {
      broadcastRef.current?.postMessage(payload);
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  // Cross-tab instant synchronization via BroadcastChannel + storage listener
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(REALTIME_CHANNEL_NAME);
    broadcastRef.current = channel;

    const syncFromLocalStorage = (incoming?: RealtimeBroadcastPayload) => {
      if (incoming && incoming.senderTabId === TAB_INSTANCE_ID) return;

      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as SportlyPersistedState;
        if (!parsed?.users || !Array.isArray(parsed.matches)) return;

        const myId = stateRef.current.currentUserId;
        setState((prev) => ({
          ...parsed,
          currentUserId: parsed.users[myId] ? myId : prev.currentUserId,
        }));

        if (incoming && incoming.actorId !== myId && incoming.matchId) {
          const affectedMatch = parsed.matches.find(
            (m) => m.id === incoming.matchId
          );
          const amInvolved =
            affectedMatch &&
            (affectedMatch.hostId === myId ||
              affectedMatch.playerIds.includes(myId));

          if (incoming.eventType === 'join' && amInvolved) {
            const isNowFull = incoming.spotsLeftAfter === 0;
            pushNotification({
              title: isNowFull
                ? `Echipă completă la „${incoming.matchTitle}”! 🎉`
                : `${incoming.actorName} s-a înscris la meci!`,
              body: isNowFull
                ? 'Toate locurile au fost ocupate în timp real.'
                : `Au mai rămas ${incoming.spotsLeftAfter} locuri libere.`,
              matchId: incoming.matchId,
              kind: isNowFull ? 'full' : 'join',
            });
          } else if (incoming.eventType === 'leave' && amInvolved) {
            pushNotification({
              title: `Loc eliberat la „${incoming.matchTitle}”`,
              body: `${incoming.actorName} s-a retras — s-a eliberat un loc.`,
              matchId: incoming.matchId,
              kind: 'spot_open',
            });
          } else if (incoming.eventType === 'chat' && amInvolved) {
            pushNotification({
              title: `Mesaj nou de la ${incoming.actorName}`,
              body: incoming.chatPreview || 'Deschide chatul meciului.',
              matchId: incoming.matchId,
              openChat: true,
              kind: 'chat',
            });
          }
        }
      } catch {
        // Ignore malformed storage
      }
    };

    channel.onmessage = (ev: MessageEvent<RealtimeBroadcastPayload>) => {
      syncFromLocalStorage(ev.data);
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        syncFromLocalStorage();
      }
    };
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('storage', handleStorage);
      channel.close();
      broadcastRef.current = null;
    };
  }, [pushNotification]);

  // Supabase Cloud Real-Time Sync & Auth Listener (active automatically when configured)
  const pullSupabaseSnapshot = useCallback(async () => {
    if (!supabase) return;
    try {
      const [
        { data: profRows },
        { data: venueRows },
        { data: reportRows },
        { data: matchRows },
        { data: partRows },
        { data: equipRows },
        { data: msgRows },
      ] = await Promise.all([
        supabase.from('profiles').select('*'),
        supabase.from('custom_venues').select('*'),
        supabase
          .from('venue_reports')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('matches')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.from('match_participants').select('*'),
        supabase
          .from('match_equipment')
          .select('*')
          .order('created_at', { ascending: true }),
        supabase
          .from('match_messages')
          .select('*')
          .order('created_at', { ascending: true }),
      ]);

      setState((prev) => {
        const mergedUsers: Record<string, PlayerProfile> = { ...prev.users };
        if (Array.isArray(profRows)) {
          for (const r of profRows) {
            mergedUsers[String(r.id)] = {
              id: String(r.id),
              email: r.email || undefined,
              revolutTag: r.revolut_tag || undefined,
              name: r.name || 'Jucător Timișoara',
              age: Number(r.age) || 25,
              neighborhood: r.neighborhood || 'Centru / Cetate',
              avatarColor: (r.avatar_color as AvatarColor) || 'emerald',
              bio: r.bio || 'Pasionat de sport în Timișoara.',
              preferredSports: Array.isArray(r.preferred_sports)
                ? r.preferred_sports
                : [{ sport: 'Fotbal Sintetic', level: 'Intermediar' }],
              availability: r.availability || 'Seara & Weekend',
              vibeTag: r.vibe_tag || 'Fair-play & spirit de echipă',
              matchesPlayedBase: Number(r.matches_played_base) || 1,
              favoriteSport: r.favorite_sport || 'Fotbal Sintetic',
            };
          }
        }

        const cloudCustomVenues: Venue[] = Array.isArray(venueRows)
          ? venueRows.map((v) => ({
              id: String(v.id),
              source: 'custom' as const,
              isCustom: true,
              name: String(v.name),
              neighborhood: String(v.neighborhood),
              address: String(v.address),
              lat: Number(v.lat),
              lng: Number(v.lng),
              isFree: Boolean(v.is_free),
              hourlyRate: Number(v.hourly_rate) || 0,
              sports: Array.isArray(v.sports)
                ? (v.sports as SportCategory[])
                : ['Fotbal Sintetic'],
              sportLabels: Array.isArray(v.sports) ? v.sports : undefined,
              surface: String(v.surface || 'Teren sportiv'),
              hasLighting: Boolean(v.has_lighting),
              lightingNote: v.has_lighting
                ? 'Iluminat / Nocturnă disponibilă'
                : 'Fără nocturnă dedicată',
              hasParking: true,
              parkingNote: 'Parcare în apropiere',
              hasLockerRooms: !v.is_free,
              lockerNote: v.is_free
                ? 'Fără vestiare (acces liber)'
                : 'Vestiare la baza sportivă',
              extraPerks: ['Sincronizat Supabase Cloud'],
              description: `Teren comunitar în ${v.neighborhood}.`,
            }))
          : [];

        const baseVerified = prev.venues.filter((v) => v.source !== 'custom');
        const nextVenues = [...cloudCustomVenues, ...baseVerified];

        const nextVenueReports: VenueStatusReport[] =
          Array.isArray(reportRows) && reportRows.length > 0
            ? reportRows.map((rep) => ({
                id: String(rep.id),
                venueId: String(rep.venue_id),
                userId: String(rep.user_id),
                authorName: String(rep.author_name || 'Jucător'),
                statusTags: Array.isArray(rep.status_tags)
                  ? (rep.status_tags as string[])
                  : [],
                crowdLevel:
                  (rep.crowd_level as CrowdLevel) || 'Liber / Lejer',
                note: String(rep.note || ''),
                createdAt: Number(rep.created_at) || Date.now(),
              }))
            : prev.venueReports || INITIAL_VENUE_REPORTS;

        let nextMatches = prev.matches;
        if (Array.isArray(matchRows) && matchRows.length > 0) {
          const partsByMatch: Record<string, string[]> = {};
          const paidByMatch: Record<string, string[]> = {};
          if (Array.isArray(partRows)) {
            for (const p of partRows) {
              const mid = String(p.match_id);
              const uid = String(p.user_id);
              if (!partsByMatch[mid]) partsByMatch[mid] = [];
              partsByMatch[mid].push(uid);
              if (p.has_paid) {
                if (!paidByMatch[mid]) paidByMatch[mid] = [];
                paidByMatch[mid].push(uid);
              }
            }
          }

          const equipByMatch: Record<string, EquipmentItem[]> = {};
          if (Array.isArray(equipRows)) {
            for (const eq of equipRows) {
              const mid = String(eq.match_id);
              if (!equipByMatch[mid]) equipByMatch[mid] = [];
              equipByMatch[mid].push({
                id: String(eq.id),
                matchId: mid,
                label: String(eq.label),
                claimedByUserId: eq.claimed_by_user_id
                  ? String(eq.claimed_by_user_id)
                  : undefined,
                claimedByName: eq.claimed_by_name
                  ? String(eq.claimed_by_name)
                  : undefined,
                createdAt: Number(eq.created_at) || Date.now(),
              });
            }
          }

          const msgsByMatch: Record<string, MatchMessage[]> = {};
          if (Array.isArray(msgRows)) {
            for (const m of msgRows) {
              const mid = String(m.match_id);
              if (!msgsByMatch[mid]) msgsByMatch[mid] = [];
              msgsByMatch[mid].push({
                id: String(m.id),
                senderId: String(m.sender_id),
                text: String(m.text),
                createdAt: Number(m.created_at) || Date.now(),
              });
            }
          }

          nextMatches = matchRows.map((m) => {
            const mid = String(m.id);
            return {
              id: mid,
              sport: m.sport as SportCategory,
              sportSubLabel: m.sport_sub_label || undefined,
              skillLevel: m.skill_level,
              title: String(m.title),
              venueId: String(m.venue_id),
              venueName: String(m.venue_name),
              neighborhood: String(m.neighborhood),
              address: String(m.address),
              isFree: Boolean(m.is_free),
              totalCost: Number(m.total_cost) || 0,
              revolutTag: m.revolut_tag ? String(m.revolut_tag) : undefined,
              dateISO: String(m.date_iso),
              time: String(m.time),
              totalSpots: Number(m.total_spots) || 10,
              hostId: String(m.host_id),
              playerIds: partsByMatch[mid]?.length
                ? partsByMatch[mid]
                : [String(m.host_id)],
              paidPlayerIds: paidByMatch[mid] || [],
              guestFriendsCount: Number(m.guest_friends_count) || 0,
              hostNote: String(m.host_note || ''),
              equipment: equipByMatch[mid] || [],
              messages: msgsByMatch[mid] || [],
              createdAt: Number(m.created_at) || Date.now(),
            };
          });
        }

        try {
          const urlMatchId = new URLSearchParams(window.location.search).get(
            'match'
          );
          if (urlMatchId && nextMatches.some((m) => m.id === urlMatchId)) {
            setSelectedMatchId((curr) => curr || urlMatchId);
          }
        } catch {
          // ignore
        }

        return {
          ...prev,
          users: mergedUsers,
          venues: nextVenues,
          venueReports: nextVenueReports,
          matches: nextMatches,
        };
      });
    } catch {
      // Keep local state gracefully if tables aren't created yet
    }
  }, [supabase]);

  useEffect(() => {
    if (!supabase) {
      setCloudAuthUserId(null);
      return;
    }

    void pullSupabaseSnapshot();

    void supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user?.id ?? null;
      setCloudAuthUserId(uid);
      if (uid) {
        setState((prev) => ({
          ...prev,
          currentUserId: uid,
        }));
      } else {
        let hasMatchInviteParam = false;
        let alreadyDismissedWelcome = false;
        try {
          const params = new URLSearchParams(window.location.search);
          hasMatchInviteParam = Boolean(params.get('match'));
          alreadyDismissedWelcome =
            window.sessionStorage.getItem(WELCOME_DISMISSED_SESSION_KEY) === '1';
        } catch {
          // ignore
        }
        if (!hasMatchInviteParam && !alreadyDismissedWelcome) {
          setAuthModalInitialTab('register');
          setAuthModalOpen(true);
        }
      }
    });

    const { data: authSub } = supabase.auth.onAuthStateChange(
      async (_event, session) => {
        setCloudAuthUserId(session?.user?.id ?? null);
        if (session?.user) {
          const uid = session.user.id;
          const email = session.user.email || '';
          const metaName =
            (session.user.user_metadata?.name as string | undefined) ||
            email.split('@')[0] ||
            'Jucător SportlyTM';
          const metaZone =
            (session.user.user_metadata?.neighborhood as string | undefined) ||
            'Centru / Cetate';

          setState((prev) => {
            const existing = prev.users[uid];
            const ensuredProfile: PlayerProfile = existing || {
              id: uid,
              email,
              name: metaName,
              age: 26,
              neighborhood: metaZone,
              avatarColor: 'emerald',
              bio: 'Membru autentificat în comunitatea SportlyTM Timișoara!',
              preferredSports: [
                { sport: 'Fotbal Sintetic', level: 'Intermediar' },
              ],
              availability: 'Seara după 18:30 & Weekend',
              vibeTag: 'Fair-play & spirit de echipă',
              matchesPlayedBase: 1,
              favoriteSport: 'Fotbal Sintetic',
            };
            return {
              ...prev,
              currentUserId: uid,
              users: {
                ...prev.users,
                [uid]: ensuredProfile,
              },
            };
          });
          await pullSupabaseSnapshot();
        }
      }
    );

    const realtimeChannel = supabase
      .channel('sportlytm-live-db')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        () => void pullSupabaseSnapshot()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_participants' },
        () => void pullSupabaseSnapshot()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_messages' },
        () => void pullSupabaseSnapshot()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'custom_venues' },
        () => void pullSupabaseSnapshot()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venue_reports' },
        () => void pullSupabaseSnapshot()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_equipment' },
        () => void pullSupabaseSnapshot()
      )
      .subscribe();

    return () => {
      authSub.subscription.unsubscribe();
      void supabase.removeChannel(realtimeChannel);
    };
  }, [supabase, pullSupabaseSnapshot]);

  // Auth & Multi-Account Operations
  const openAuthModal = useCallback(
    (defaultTab?: 'register' | 'login') => {
      setAuthModalInitialTab(
        defaultTab ?? (cloudAuthUserId ? 'login' : 'register')
      );
      setAuthModalOpen(true);
    },
    [cloudAuthUserId]
  );

  const closeAuthModal = useCallback(() => {
    try {
      window.sessionStorage.setItem(WELCOME_DISMISSED_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setAuthModalOpen(false);
  }, []);

  const switchLocalUser = useCallback(
    (userId: string) => {
      const targetUser = stateRef.current.users[userId];
      if (!targetUser) return;
      try {
        window.sessionStorage.setItem(TAB_USER_SESSION_KEY, userId);
      } catch {
        // ignore
      }
      setState((prev) => ({
        ...prev,
        currentUserId: userId,
      }));
      addToast(
        `Conectat ca ${targetUser.name}`,
        `Cartier: ${targetUser.neighborhood} • Mod multi-user activ în acest tab.`,
        'success'
      );
    },
    [addToast]
  );

  const registerAccount = useCallback(
    async (input: RegisterAccountInput): Promise<boolean> => {
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanName = input.name.trim();

      if (supabase && input.password) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: {
            data: {
              name: cleanName,
              neighborhood: input.neighborhood,
              age: String(input.age),
              avatar_color: input.avatarColor,
              favorite_sport: input.favoriteSport,
            },
          },
        });

        if (error) {
          const lower = error.message.toLowerCase();
          const msg = lower.includes('already registered')
            ? 'Acest email are deja cont! Apasă pe tab-ul „Am deja cont” și introdu parola.'
            : lower.includes('rate limit')
            ? 'Prea multe cereri de email într-un timp scurt. Așteaptă câteva minute sau verifică dacă ai deja cont.'
            : lower.includes('password')
            ? 'Parola trebuie să aibă cel puțin 6 caractere.'
            : error.message;
          addToast('Nu am putut crea contul', msg, 'warning');
          return false;
        }

        // Auto-sign-in immediately if Postgres trigger auto-confirmed the account
        let activeSession = data.session;
        if (!activeSession && data.user) {
          const signInRes = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password: input.password,
          });
          activeSession = signInRes.data.session;
        }

        if (data.user && activeSession) {
          await supabase.from('profiles').upsert({
            id: data.user.id,
            email: cleanEmail,
            name: cleanName,
            age: input.age,
            neighborhood: input.neighborhood,
            avatar_color: input.avatarColor,
            favorite_sport: input.favoriteSport,
            preferred_sports: [
              { sport: input.favoriteSport, level: 'Intermediar' },
            ],
          });
        }

        addToast(
          activeSession
            ? `Bun venit pe teren, ${cleanName}! ✓`
            : 'Cont creat! Te poți autentifica acum.',
          activeSession
            ? 'Ești conectat live în Supabase Cloud.'
            : 'Intră în cont cu emailul și parola aleasă.',
          'success'
        );
        return Boolean(activeSession);
      }

      // Local Multi-Account Registration
      const existingByEmail = Object.values(stateRef.current.users).find(
        (u) => u.email?.toLowerCase() === cleanEmail
      );
      if (existingByEmail) {
        addToast(
          'Există deja un cont cu acest email',
          'Folosește tab-ul „Intră în cont” pentru a te autentifica.',
          'warning'
        );
        return false;
      }

      const newId = `user-${Date.now().toString(36)}`;
      const newProfile: PlayerProfile = {
        id: newId,
        email: cleanEmail,
        name: cleanName,
        age: input.age,
        neighborhood: input.neighborhood,
        avatarColor: input.avatarColor,
        bio: `Jucător din ${input.neighborhood}, pasionat de ${input.favoriteSport} și mișcare în Timișoara!`,
        preferredSports: [{ sport: input.favoriteSport, level: 'Intermediar' }],
        availability: 'Luni – Vineri după 18:30 & Weekend',
        vibeTag: 'Fair-play & energie bună',
        matchesPlayedBase: 1,
        favoriteSport: input.favoriteSport,
      };

      try {
        window.sessionStorage.setItem(TAB_USER_SESSION_KEY, newId);
      } catch {
        // ignore
      }

      setState((prev) => ({
        ...prev,
        currentUserId: newId,
        users: {
          ...prev.users,
          [newId]: newProfile,
        },
      }));

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: newId,
        actorName: cleanName,
        eventType: 'profile_update',
      });

      addToast(
        `Bun venit în SportlyTM, ${cleanName}! ✓`,
        'Contul tău este activ — te poți înscrie la meciuri sau organiza jocuri.',
        'success'
      );
      return true;
    },
    [supabase, addToast, emitBroadcastEvent]
  );

  const signInAccount = useCallback(
    async (email: string, password?: string): Promise<boolean> => {
      const cleanEmail = email.trim().toLowerCase();

      if (supabase && password) {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          const roMsg = error.message
            .toLowerCase()
            .includes('invalid login credentials')
            ? 'Emailul sau parola sunt incorecte. Verifică datele introduse.'
            : error.message.toLowerCase().includes('email not confirmed')
            ? 'Emailul nu era confirmat încă — încearcă din nou acum!'
            : error.message;
          addToast('Autentificare eșuată', roMsg, 'warning');
          return false;
        }
        addToast('Autentificat cu succes în Supabase Cloud! ✓', undefined, 'success');
        return true;
      }

      const matchedUser = Object.values(stateRef.current.users).find(
        (u) =>
          u.email?.toLowerCase() === cleanEmail ||
          u.name.toLowerCase() === cleanEmail
      );

      if (!matchedUser) {
        addToast(
          'Contul nu a fost găsit local',
          'Creează un cont nou în 10 secunde sau alege unul dintre conturile demo.',
          'warning'
        );
        return false;
      }

      switchLocalUser(matchedUser.id);
      return true;
    },
    [supabase, addToast, switchLocalUser]
  );

  const sendMagicLinkEmail = useCallback(
    async (email: string): Promise<boolean> => {
      if (!supabase) {
        addToast(
          'Magic Link necesită conexiune Supabase Cloud',
          'Configurează URL-ul și cheia Supabase sau autentifică-te direct local.',
          'info'
        );
        return false;
      }
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) {
        addToast('Nu am putut trimite Magic Link-ul', error.message, 'warning');
        return false;
      }
      addToast(
        'Magic Link trimis pe email! ✉️',
        `Verifică inbox-ul pentru ${email.trim()}.`,
        'success'
      );
      return true;
    },
    [supabase, addToast]
  );

  const signInWithGoogleOAuth = useCallback(async () => {
    if (!supabase) {
      addToast(
        'Google Login necesită proiect Supabase conectat',
        'Adaugă cheile Supabase în panoul Cloud sau folosește înregistrarea rapidă.',
        'info'
      );
      return;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      addToast('Eroare Google OAuth', error.message, 'warning');
    }
  }, [supabase, addToast]);

  const signOutCloudSession = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setCloudAuthUserId(null);
      addToast(
        'Te-ai deconectat din cont',
        'Poți intra oricând înapoi sau crea un cont nou.',
        'info'
      );
      return;
    }
    switchLocalUser(CURRENT_USER_ID);
  }, [supabase, switchLocalUser, addToast]);

  const connectRuntimeSupabase = useCallback(
    async (url: string, anonKey: string): Promise<boolean> => {
      try {
        saveRuntimeSupabaseConfig(url, anonKey);
        setSupabaseConnVersion((n) => n + 1);
        addToast(
          'Supabase Cloud conectat!',
          'Sincronizarea multi-user în timp real a fost activată.',
          'success'
        );
        return true;
      } catch {
        addToast('Configurație invalidă', 'Verifică URL-ul și cheia anon.', 'warning');
        return false;
      }
    },
    [addToast]
  );

  const disconnectRuntimeSupabase = useCallback(() => {
    clearRuntimeSupabaseConfig();
    setSupabaseConnVersion((n) => n + 1);
    addToast(
      'Deconectat de la Supabase runtime',
      'Aplicația rulează acum în modul Local Multi-Tab.',
      'info'
    );
  }, [addToast]);

  const seedSupabaseDemoMatches = useCallback(async () => {
    if (!supabase) return;
    try {
      const demoProfiles = Object.values(stateRef.current.users).map((u) => ({
        id: u.id,
        email: u.email || null,
        name: u.name,
        age: u.age,
        neighborhood: u.neighborhood,
        avatar_color: u.avatarColor,
        bio: u.bio,
        preferred_sports: u.preferredSports,
        availability: u.availability,
        vibe_tag: u.vibeTag,
        matches_played_base: u.matchesPlayedBase,
        favorite_sport: u.favoriteSport,
      }));
      await supabase.from('profiles').upsert(demoProfiles);

      const demoMatches = stateRef.current.matches.map((m) => ({
        id: m.id,
        sport: m.sport,
        sport_sub_label: m.sportSubLabel || null,
        skill_level: m.skillLevel,
        title: m.title,
        venue_id: m.venueId,
        venue_name: m.venueName,
        neighborhood: m.neighborhood,
        address: m.address,
        is_free: m.isFree,
        total_cost: m.totalCost,
        date_iso: m.dateISO,
        time: m.time,
        total_spots: m.totalSpots,
        host_id: m.hostId,
        guest_friends_count: m.guestFriendsCount,
        host_note: m.hostNote,
        created_at: m.createdAt,
      }));
      await supabase.from('matches').upsert(demoMatches);

      await pullSupabaseSnapshot();
      addToast(
        'Datele Timișoara au fost sincronizate în Supabase!',
        'Meciurile și profilurile sunt acum vizibile în baza de date cloud.',
        'success'
      );
    } catch {
      addToast(
        'Verifică politicile RLS / schema.sql în Supabase',
        'Rulează mai întâi supabase/schema.sql în Supabase SQL Editor.',
        'warning'
      );
    }
  }, [supabase, pullSupabaseSnapshot, addToast]);

  // Geolocation
  const requestUserLocation = useCallback(() => {
    const profileNeighborhood =
      state.users[state.currentUserId]?.neighborhood || 'Complex Studențesc';
    const fallbackCoords =
      NEIGHBORHOOD_COORDS[profileNeighborhood] ?? TIMISOARA_CITY_CENTER;

    const applyNeighborhoodFallback = (reason: string) => {
      setUserLocation({
        lat: fallbackCoords.lat,
        lng: fallbackCoords.lng,
        label: profileNeighborhood,
        isFallbackNeighborhood: true,
      });
      setIsLocatingUser(false);
      addToast(`Reper activat: ${profileNeighborhood}`, reason, 'info');
    };

    if (!('geolocation' in navigator)) {
      applyNeighborhoodFallback(
        `Browserul nu oferă GPS direct — calculăm distanțele față de cartierul tău (${profileNeighborhood}).`
      );
      return;
    }

    setIsLocatingUser(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const distFromTimisoara = haversineMeters(
          latitude,
          longitude,
          TIMISOARA_CITY_CENTER.lat,
          TIMISOARA_CITY_CENTER.lng
        );

        if (distFromTimisoara <= 30000) {
          const nearestZone = detectNearestNeighborhood(latitude, longitude);
          setUserLocation({
            lat: latitude,
            lng: longitude,
            label: `GPS (${nearestZone})`,
            isFallbackNeighborhood: false,
          });
          setIsLocatingUser(false);
          addToast(
            'Poziția ta GPS a fost detectată!',
            `Afișăm distanțele reale față de tine (${nearestZone}).`,
            'success'
          );
        } else {
          applyNeighborhoodFallback(
            `Poziția GPS pare în afara Timișoarei — am centrat distanțele pe cartierul tău din profil (${profileNeighborhood}).`
          );
        }
      },
      () => {
        applyNeighborhoodFallback(
          `Permisiunea GPS este oprită — calculăm distanțele față de cartierul tău din profil (${profileNeighborhood}).`
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 60000,
      }
    );
  }, [state.users, state.currentUserId, addToast]);

  const clearUserLocation = useCallback(() => {
    setUserLocation(null);
    addToast(
      'Filtrul „Lângă mine” a fost oprit',
      'Lista a revenit la ordinea standard.',
      'info'
    );
  }, [addToast]);

  const performOsmVenueSync = useCallback(
    async (notifyUser: boolean, signal?: AbortSignal) => {
      setIsFetchingVenues(true);
      try {
        const liveOsmVenues = await fetchTimisoaraOsmVenues(signal);
        let mergedCount = 0;

        setState((prev) => {
          const customVenues = prev.venues.filter((v) => v.source === 'custom');
          const priorityList = [...customVenues, ...INITIAL_CURATED_VENUES];
          const merged = mergeAndDeduplicateVenues(
            priorityList,
            liveOsmVenues,
            42
          );
          mergedCount = merged.length;
          saveAllVenuesToStorage(merged);
          return {
            ...prev,
            venues: merged,
          };
        });

        if (notifyUser) {
          addToast(
            'Harta terenurilor a fost sincronizată!',
            `${mergedCount} terenuri și locații sportive exacte din Timișoara sunt acum pe hartă.`,
            'success'
          );
        }
      } catch {
        if (notifyUser) {
          addToast(
            'Toate cele 215+ terenuri verificate sunt deja încărcate',
            'Serverul extern Overpass este ocupat momentan, dar baza completă de terenuri din Timișoara este activă pe hartă.',
            'info'
          );
        }
      } finally {
        setIsFetchingVenues(false);
      }
    },
    [addToast]
  );

  const refreshVenuesFromMap = useCallback(async () => {
    await performOsmVenueSync(true);
  }, [performOsmVenueSync]);

  const requireCloudAuthIfActive = useCallback(
    (actionLabel: string): boolean => {
      if (supabase && !cloudAuthUserId) {
        setAuthModalInitialTab('register');
        setAuthModalOpen(true);
        addToast(
          'Creează-ți contul în 20 de secunde! ⚽',
          `Ai nevoie de un cont gratuit pe SportlyTM pentru ${actionLabel}.`,
          'info'
        );
        return false;
      }
      return true;
    },
    [supabase, cloudAuthUserId, addToast]
  );

  const addVenueOnMap = useCallback(
    (input: AddVenueOnMapInput): Venue | null => {
      if (!requireCloudAuthIfActive('a adăuga un teren nou pe hartă')) {
        return null;
      }
      const resolvedZone =
        input.neighborhood?.trim() ||
        detectNearestNeighborhood(input.lat, input.lng);
      const cleanRate = input.isFree
        ? 0
        : Math.max(10, Math.round(input.hourlyRate || 120));

      const newVenue: Venue = {
        id: `venue-user-${Date.now()}`,
        source: 'custom',
        isCustom: true,
        name: input.name.trim(),
        neighborhood: resolvedZone,
        address:
          input.address?.trim() ||
          `${resolvedZone}, Timișoara (${input.lat.toFixed(5)}, ${input.lng.toFixed(5)})`,
        lat: Number(input.lat.toFixed(6)),
        lng: Number(input.lng.toFixed(6)),
        isFree: input.isFree,
        hourlyRate: cleanRate,
        sports: input.sports,
        sportLabels: input.sports,
        surface:
          input.surface?.trim() ||
          (input.isFree ? 'Teren public outdoor' : 'Teren sportiv amenajat'),
        hasLighting: input.hasLighting ?? true,
        lightingNote:
          input.hasLighting === false
            ? 'Fără nocturnă dedicată'
            : 'Iluminat / Nocturnă disponibilă',
        hasParking: true,
        parkingNote: 'Parcare în apropierea terenului',
        hasLockerRooms: !input.isFree,
        lockerNote: input.isFree
          ? 'Fără vestiare (teren cu acces liber)'
          : 'Vestiare la baza sportivă',
        extraPerks: ['Adăugat pe hartă de comunitate'],
        description: `Teren adăugat direct pe harta Timișoarei în zona ${resolvedZone} (${input.sports.join(
          ', '
        )}).`,
      };

      setState((prev) => {
        const updatedVenues = [newVenue, ...prev.venues];
        saveAllVenuesToStorage(updatedVenues);
        return {
          ...prev,
          venues: updatedVenues,
        };
      });

      if (supabase) {
        void supabase.from('custom_venues').insert({
          id: newVenue.id,
          created_by: state.currentUserId,
          name: newVenue.name,
          neighborhood: newVenue.neighborhood,
          address: newVenue.address,
          lat: newVenue.lat,
          lng: newVenue.lng,
          is_free: newVenue.isFree,
          hourly_rate: newVenue.hourlyRate,
          sports: newVenue.sports,
          surface: newVenue.surface,
          has_lighting: newVenue.hasLighting,
        });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: state.currentUserId,
        actorName: state.users[state.currentUserId]?.name || 'Jucător',
        eventType: 'add_venue',
      });

      addToast(
        'Teren nou salvat pe hartă!',
        `„${newVenue.name}” (${resolvedZone}) a fost adăugat permanent.`,
        'success'
      );

      return newVenue;
    },
    [
      requireCloudAuthIfActive,
      supabase,
      state.currentUserId,
      state.users,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const openMatchDetails = useCallback(
    (matchId: string, defaultSection: 'details' | 'chat' = 'details') => {
      setInitialModalSection(defaultSection);
      setSelectedMatchId(matchId);
      syncMatchUrlParam(matchId);
    },
    []
  );

  const closeMatchDetails = useCallback(() => {
    setSelectedMatchId(null);
    syncMatchUrlParam(null);
  }, []);

  const openPlayerProfile = useCallback((playerId: string) => {
    setInspectedPlayerId(playerId);
  }, []);

  const closePlayerProfile = useCallback(() => {
    setInspectedPlayerId(null);
  }, []);

  const navigateToVenueOnMap = useCallback((venueId: string) => {
    setSelectedMatchId(null);
    syncMatchUrlParam(null);
    setInspectedPlayerId(null);
    setFocusedVenueId(venueId);
    setActiveTabState('map');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const startCreateMatchAtVenue = useCallback((venueId: string) => {
    setSelectedMatchId(null);
    syncMatchUrlParam(null);
    setPrefilledVenueId(venueId);
    setActiveTabState('create');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const clearPrefilledVenue = useCallback(() => {
    setPrefilledVenueId(null);
  }, []);

  const toggleJoinMatch = useCallback(
    (matchId: string) => {
      if (!requireCloudAuthIfActive('a te înscrie live la meci')) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;

      const userId = state.currentUserId;
      const actorName = state.users[userId]?.name || 'Un jucător';
      const isAlreadyJoined = target.playerIds.includes(userId);
      const currentCount = target.playerIds.length + target.guestFriendsCount;

      if (!isAlreadyJoined && currentCount >= target.totalSpots) {
        addToast(
          'Meciul este deja complet',
          'Toate locurile au fost ocupate între timp.',
          'warning'
        );
        return;
      }

      const nextSpotsLeft = isAlreadyJoined
        ? Math.max(0, target.totalSpots - (currentCount - 1))
        : Math.max(0, target.totalSpots - (currentCount + 1));

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          const currentlyIn = m.playerIds.includes(prev.currentUserId);
          return {
            ...m,
            playerIds: currentlyIn
              ? m.playerIds.filter((id) => id !== prev.currentUserId)
              : [...m.playerIds, prev.currentUserId],
            paidPlayerIds: currentlyIn
              ? (m.paidPlayerIds ?? []).filter((id) => id !== prev.currentUserId)
              : m.paidPlayerIds,
            equipment: currentlyIn
              ? (m.equipment ?? []).map((eq) =>
                  eq.claimedByUserId === prev.currentUserId
                    ? { ...eq, claimedByUserId: undefined, claimedByName: undefined }
                    : eq
                )
              : m.equipment,
          };
        }),
      }));

      if (supabase) {
        if (isAlreadyJoined) {
          void supabase
            .from('match_participants')
            .delete()
            .match({ match_id: matchId, user_id: userId });
          void supabase
            .from('match_equipment')
            .update({ claimed_by_user_id: null, claimed_by_name: null })
            .match({ match_id: matchId, claimed_by_user_id: userId });
        } else {
          void supabase
            .from('match_participants')
            .upsert({ match_id: matchId, user_id: userId, has_paid: false });
        }
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: userId,
        actorName,
        eventType: isAlreadyJoined ? 'leave' : 'join',
        matchId,
        matchTitle: target.title,
        spotsLeftAfter: nextSpotsLeft,
      });

      if (isAlreadyJoined) {
        addToast(
          'Te-ai retras din meci',
          `Locul tău la „${target.title}” a fost eliberat.`,
          'info'
        );
      } else {
        pushNotification({
          title: `Înscris la „${target.title}” ✓`,
          body: `${formatMatchDateTime(
            target.dateISO,
            target.time,
            target.displayDayHint
          )} la ${target.venueName}. Poți adăuga acum meciul în Google Calendar sau .ics!`,
          matchId: target.id,
          kind: nextSpotsLeft === 0 ? 'full' : 'calendar',
        });
        addToast(
          'Înscris cu succes! Adaugă meciul în Calendar ✓',
          `Ești pe listă la ${target.venueName} (${target.time}).`,
          'success'
        );
      }
    },
    [
      requireCloudAuthIfActive,
      state.matches,
      state.currentUserId,
      state.users,
      supabase,
      addToast,
      pushNotification,
      emitBroadcastEvent,
    ]
  );

  const createMatch = useCallback(
    (input: CreateMatchInput) => {
      if (!requireCloudAuthIfActive('a publica un meci nou în Cloud')) return;
      let resolvedVenue: Venue | undefined = state.venues.find(
        (v) => v.id === input.venueId
      );
      let newlyCreatedVenue: Venue | null = null;

      if (!resolvedVenue && input.customVenue) {
        const coords =
          typeof input.customVenue.lat === 'number' &&
          typeof input.customVenue.lng === 'number'
            ? { lat: input.customVenue.lat, lng: input.customVenue.lng }
            : NEIGHBORHOOD_COORDS[input.customVenue.neighborhood] ?? {
                lat: 45.7537,
                lng: 21.2257,
              };
        newlyCreatedVenue = {
          id: `venue-custom-${Date.now()}`,
          source: 'custom',
          isCustom: true,
          name: input.customVenue.name.trim(),
          neighborhood: input.customVenue.neighborhood,
          address:
            input.customVenue.address.trim() ||
            `${input.customVenue.neighborhood}, Timișoara`,
          lat: coords.lat,
          lng: coords.lng,
          isFree: input.isFree,
          hourlyRate: input.isFree ? 0 : input.totalCost,
          sports: [input.sport],
          sportLabels: [input.sportSubLabel || input.sport],
          surface: input.isFree
            ? 'Teren outdoor comunitar'
            : 'Teren sportiv amenajat',
          hasLighting: true,
          lightingNote: 'Verifică detaliile cu organizatorul',
          hasParking: true,
          parkingNote: 'Parcare în apropiere',
          hasLockerRooms: !input.isFree,
          lockerNote: input.isFree
            ? 'Fără vestiare (locație publică)'
            : 'Facilități la locație',
          extraPerks: ['Adăugat de comunitate'],
          description: `Locație adăugată de comunitatea SportlyTM în zona ${input.customVenue.neighborhood}.`,
        };
        resolvedVenue = newlyCreatedVenue;
      }

      if (!resolvedVenue) return;

      const guestCount = Math.max(0, input.alreadyJoinedCount - 1);
      const matchId = `match-${Date.now()}`;
      const cleanRevolut = input.isFree
        ? undefined
        : normalizeRevolutTag(
            input.revolutTag ?? state.users[state.currentUserId]?.revolutTag
          ) || undefined;
      const nowTs = Date.now();
      const initialEquip: EquipmentItem[] = (input.equipmentLabels || [])
        .map((l) => l.trim())
        .filter(Boolean)
        .map((label, idx) => ({
          id: `eq-${nowTs}-${idx}`,
          matchId,
          label,
          createdAt: nowTs + idx,
        }));

      const newMatch: Match = {
        id: matchId,
        sport: input.sport,
        sportSubLabel: input.sportSubLabel?.trim() || undefined,
        skillLevel: input.skillLevel,
        title: input.title.trim(),
        venueId: resolvedVenue.id,
        venueName: resolvedVenue.name,
        neighborhood: resolvedVenue.neighborhood,
        address: resolvedVenue.address,
        isFree: input.isFree,
        totalCost: input.isFree ? 0 : input.totalCost,
        revolutTag: cleanRevolut,
        dateISO: input.dateISO,
        time: input.time,
        totalSpots: input.totalSpots,
        hostId: state.currentUserId,
        playerIds: [state.currentUserId],
        paidPlayerIds: input.isFree ? [] : [state.currentUserId],
        guestFriendsCount: guestCount,
        hostNote:
          input.hostNote.trim() ||
          'Veniți cu 10 minute înainte de start și mult chef de joc! Fair-play înainte de toate.',
        equipment: initialEquip,
        messages: [],
        createdAt: nowTs,
      };

      setState((prev) => ({
        ...prev,
        venues: newlyCreatedVenue
          ? [newlyCreatedVenue, ...prev.venues]
          : prev.venues,
        matches: [newMatch, ...prev.matches],
      }));

      if (supabase) {
        void (async () => {
          await supabase.from('matches').insert({
            id: newMatch.id,
            sport: newMatch.sport,
            sport_sub_label: newMatch.sportSubLabel || null,
            skill_level: newMatch.skillLevel,
            title: newMatch.title,
            venue_id: newMatch.venueId,
            venue_name: newMatch.venueName,
            neighborhood: newMatch.neighborhood,
            address: newMatch.address,
            is_free: newMatch.isFree,
            total_cost: newMatch.totalCost,
            revolut_tag: cleanRevolut || null,
            date_iso: newMatch.dateISO,
            time: newMatch.time,
            total_spots: newMatch.totalSpots,
            host_id: newMatch.hostId,
            guest_friends_count: newMatch.guestFriendsCount,
            host_note: newMatch.hostNote,
            created_at: newMatch.createdAt,
          });
          await supabase.from('match_participants').insert({
            match_id: newMatch.id,
            user_id: state.currentUserId,
            has_paid: !newMatch.isFree,
          });
          if (initialEquip.length > 0) {
            await supabase.from('match_equipment').insert(
              initialEquip.map((eq) => ({
                id: eq.id,
                match_id: newMatch.id,
                label: eq.label,
                created_at: eq.createdAt,
              }))
            );
          }
        })();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: state.currentUserId,
        actorName: state.users[state.currentUserId]?.name || 'Organizator',
        eventType: 'create_match',
        matchId: newMatch.id,
        matchTitle: newMatch.title,
      });

      setPrefilledVenueId(null);
      setFeedResetSignal((n) => n + 1);
      setActiveTabState('feed');
      window.scrollTo({ top: 0, behavior: 'smooth' });

      addToast(
        'Meciul a fost publicat în Feed!',
        `„${newMatch.title}” este acum vizibil în timp real pentru jucătorii din Timișoara.`,
        'success'
      );
    },
    [
      requireCloudAuthIfActive,
      state.venues,
      state.currentUserId,
      state.users,
      supabase,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const updateMatch = useCallback(
    (matchId: string, updates: UpdateMatchInput) => {
      const cleanRevolut = updates.isFree
        ? undefined
        : normalizeRevolutTag(updates.revolutTag) || undefined;

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          const minAllowedSpots = Math.max(
            2,
            m.playerIds.length + updates.guestFriendsCount
          );
          return {
            ...m,
            title: updates.title.trim(),
            skillLevel: updates.skillLevel,
            dateISO: updates.dateISO,
            time: updates.time,
            totalSpots: Math.max(minAllowedSpots, updates.totalSpots),
            guestFriendsCount: Math.max(0, updates.guestFriendsCount),
            isFree: updates.isFree,
            totalCost: updates.isFree ? 0 : Math.max(0, updates.totalCost),
            revolutTag: cleanRevolut,
            displayDayHint: undefined,
            hostNote:
              updates.hostNote.trim() ||
              'Veniți cu 10 minute înainte de start și mult chef de joc!',
          };
        }),
      }));

      if (supabase) {
        void supabase
          .from('matches')
          .update({
            title: updates.title.trim(),
            skill_level: updates.skillLevel,
            date_iso: updates.dateISO,
            time: updates.time,
            total_spots: updates.totalSpots,
            guest_friends_count: updates.guestFriendsCount,
            is_free: updates.isFree,
            total_cost: updates.isFree ? 0 : updates.totalCost,
            revolut_tag: cleanRevolut || null,
            host_note: updates.hostNote.trim(),
          })
          .eq('id', matchId);
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: state.currentUserId,
        actorName: state.users[state.currentUserId]?.name || 'Organizator',
        eventType: 'update_match',
        matchId,
      });

      addToast(
        'Meciul a fost actualizat!',
        'Noile detalii (oră, locuri, cost și reguli) au fost salvate.',
        'success'
      );
    },
    [supabase, state.currentUserId, state.users, addToast, emitBroadcastEvent]
  );

  const deleteMatch = useCallback(
    (matchId: string) => {
      const target = state.matches.find((m) => m.id === matchId);
      setState((prev) => ({
        ...prev,
        matches: prev.matches.filter((m) => m.id !== matchId),
      }));

      if (supabase) {
        void supabase.from('matches').delete().eq('id', matchId);
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: state.currentUserId,
        actorName: state.users[state.currentUserId]?.name || 'Organizator',
        eventType: 'delete_match',
        matchId,
        matchTitle: target?.title,
      });

      if (selectedMatchId === matchId) {
        setSelectedMatchId(null);
        syncMatchUrlParam(null);
      }
      addToast(
        'Meciul a fost anulat',
        target
          ? `„${target.title}” a fost șters din lista meciurilor deschise.`
          : 'Meciul a fost eliminat din Feed.',
        'info'
      );
    },
    [
      state.matches,
      state.currentUserId,
      state.users,
      selectedMatchId,
      supabase,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const addMatchMessage = useCallback(
    (matchId: string, text: string) => {
      if (!requireCloudAuthIfActive('a trimite mesaje în chat')) return;
      const clean = text.trim();
      if (!clean) return;

      const newMessage: MatchMessage = {
        id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        senderId: state.currentUserId,
        text: clean,
        createdAt: Date.now(),
      };

      const target = state.matches.find((m) => m.id === matchId);

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          return {
            ...m,
            messages: [...(m.messages || []), newMessage],
          };
        }),
      }));

      if (supabase) {
        void supabase.from('match_messages').insert({
          id: newMessage.id,
          match_id: matchId,
          sender_id: newMessage.senderId,
          text: newMessage.text,
          created_at: newMessage.createdAt,
        });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: state.currentUserId,
        actorName: state.users[state.currentUserId]?.name || 'Jucător',
        eventType: 'chat',
        matchId,
        matchTitle: target?.title,
        chatPreview: clean,
      });
    },
    [
      requireCloudAuthIfActive,
      state.currentUserId,
      state.matches,
      state.users,
      supabase,
      emitBroadcastEvent,
    ]
  );

  const buildMatchShareData = useCallback(
    (matchId: string) => {
      const match = state.matches.find((m) => m.id === matchId);
      if (!match) return null;

      const urlObj = new URL(window.location.origin + window.location.pathname);
      urlObj.searchParams.set('match', match.id);
      const shareUrl = urlObj.toString();

      const joined = match.playerIds.length + match.guestFriendsCount;
      const spotsLeft = Math.max(0, match.totalSpots - joined);
      const dateStr = formatMatchDateTime(
        match.dateISO,
        match.time,
        match.displayDayHint
      );
      const costStr = match.isFree
        ? 'GRATIS (teren public)'
        : `${formatRON(match.totalCost)} total (~${formatRON(
            calculateCostPerPlayer(match.totalCost, match.totalSpots)
          )}/pers. la capacitate maximă)`;
      const spotsStr =
        spotsLeft === 0
          ? 'Meci complet'
          : spotsLeft === 1
          ? 'Mai avem nevoie de 1 singur om!'
          : `Mai sunt ${spotsLeft} locuri libere (${joined}/${match.totalSpots})!`;

      const shareText = `Hai la ${match.sport} în Timișoara pe SportlyTM!\n🏆 ${match.title}\n📍 ${match.venueName} (${match.neighborhood})\n🗓️ ${dateStr}\n💸 ${costStr}\n🙌 ${spotsStr}\n👉 Intră aici: ${shareUrl}`;

      const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;

      return { shareUrl, shareText, whatsappUrl };
    },
    [state.matches]
  );

  const copyMatchInvite = useCallback(
    async (matchId: string) => {
      const data = buildMatchShareData(matchId);
      if (!data) return;

      try {
        await navigator.clipboard.writeText(data.shareText);
        addToast(
          'Invitație copiată în clipboard! ✓',
          'Poți da Paste direct pe WhatsApp, Messenger sau grupuri.',
          'success'
        );
      } catch {
        addToast('Link pregătit în bara browserului', data.shareUrl, 'info');
      }
    },
    [buildMatchShareData, addToast]
  );

  const updateCurrentUserProfile = useCallback(
    (updates: Partial<PlayerProfile>) => {
      const uid = state.currentUserId;
      const current = state.users[uid];
      if (!current) return;
      const nextProfile: PlayerProfile = { ...current, ...updates };

      setState((prev) => ({
        ...prev,
        users: {
          ...prev.users,
          [uid]: nextProfile,
        },
      }));

      if (supabase) {
        void supabase.from('profiles').upsert({
          id: uid,
          email: nextProfile.email || null,
          revolut_tag: normalizeRevolutTag(nextProfile.revolutTag) || null,
          name: nextProfile.name,
          age: nextProfile.age,
          neighborhood: nextProfile.neighborhood,
          avatar_color: nextProfile.avatarColor,
          bio: nextProfile.bio,
          preferred_sports: nextProfile.preferredSports,
          availability: nextProfile.availability,
          vibe_tag: nextProfile.vibeTag,
          matches_played_base: nextProfile.matchesPlayedBase,
          favorite_sport: nextProfile.favoriteSport,
        });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName: nextProfile.name,
        eventType: 'profile_update',
      });

      addToast(
        'Profil actualizat!',
        'Modificările tale au fost salvate automat.',
        'success'
      );
    },
    [state.currentUserId, state.users, supabase, addToast, emitBroadcastEvent]
  );

  const resetDemoData = useCallback(() => {
    const fresh = buildInitialState();
    fresh.venues = structuredClone(INITIAL_ALL_VENUES);
    try {
      purgeLegacyStorageKeys();
      window.sessionStorage.removeItem(TAB_USER_SESSION_KEY);
      window.localStorage.removeItem(ALL_VENUES_STORAGE_KEY);
      saveAllVenuesToStorage(fresh.venues);
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore
    }
    setState(fresh);
    setSelectedMatchId(null);
    syncMatchUrlParam(null);
    setInspectedPlayerId(null);
    setFocusedVenueId(null);
    setPrefilledVenueId(null);
    setFeedResetSignal((n) => n + 1);
    addToast(
      'Datele demo au fost resetate',
      `Toate cele ${fresh.venues.length} terenuri verificate din Timișoara, meciurile și profilul au revenit la starea inițială.`,
      'info'
    );
  }, [addToast]);

  const submitVenueReport = useCallback(
    (input: {
      venueId: string;
      statusTags: string[];
      crowdLevel: CrowdLevel;
      note: string;
    }) => {
      if (!requireCloudAuthIfActive('a confirma statusul terenului')) return;
      const cleanNote = input.note.trim();
      if (input.statusTags.length === 0 && !cleanNote) {
        addToast(
          'Selectează cel puțin un detaliu',
          'Alege o etichetă de status sau scrie o scurtă notă despre teren.',
          'warning'
        );
        return;
      }

      const uid = state.currentUserId;
      const authorName = state.users[uid]?.name || 'Jucător Timișoara';
      const newReport: VenueStatusReport = {
        id: `vrep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        venueId: input.venueId,
        userId: uid,
        authorName,
        statusTags: input.statusTags,
        crowdLevel: input.crowdLevel,
        note: cleanNote,
        createdAt: Date.now(),
      };

      setState((prev) => ({
        ...prev,
        venueReports: [
          newReport,
          ...(prev.venueReports ?? INITIAL_VENUE_REPORTS),
        ],
      }));

      if (supabase) {
        void supabase.from('venue_reports').insert({
          id: newReport.id,
          venue_id: newReport.venueId,
          user_id: newReport.userId,
          author_name: newReport.authorName,
          status_tags: newReport.statusTags,
          crowd_level: newReport.crowdLevel,
          note: newReport.note,
          created_at: newReport.createdAt,
        });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName: authorName,
        eventType: 'venue_report',
      });

      addToast(
        'Status teren confirmat! ✓',
        'Mulțumim! Comunitatea din Timișoara vede acum raportul tău pe hartă.',
        'success'
      );
    },
    [
      requireCloudAuthIfActive,
      state.currentUserId,
      state.users,
      supabase,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const toggleMatchPaymentStatus = useCallback(
    (matchId: string) => {
      if (!requireCloudAuthIfActive('a confirma plata terenului')) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target || target.isFree) return;

      const uid = state.currentUserId;
      if (!target.playerIds.includes(uid)) {
        addToast(
          'Înscrie-te mai întâi la meci',
          'Doar jucătorii înscriși pe listă pot marca plata părții lor.',
          'info'
        );
        return;
      }

      const alreadyPaid = (target.paidPlayerIds ?? []).includes(uid);
      const nextPaid = !alreadyPaid;

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          const existing = m.paidPlayerIds ?? [];
          return {
            ...m,
            paidPlayerIds: nextPaid
              ? Array.from(new Set([...existing, uid]))
              : existing.filter((id) => id !== uid),
          };
        }),
      }));

      if (supabase) {
        void supabase
          .from('match_participants')
          .update({ has_paid: nextPaid })
          .match({ match_id: matchId, user_id: uid });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName: state.users[uid]?.name || 'Jucător',
        eventType: 'payment_update',
        matchId,
      });

      addToast(
        nextPaid ? 'Plată marcată ca achitată ✓' : 'Status plată resetat',
        nextPaid
          ? 'Organizatorul și colegii văd acum că ai trimis partea ta.'
          : 'Ai debifat confirmarea plății pentru acest meci.',
        nextPaid ? 'success' : 'info'
      );
    },
    [
      requireCloudAuthIfActive,
      state.matches,
      state.currentUserId,
      state.users,
      supabase,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const toggleClaimEquipment = useCallback(
    (matchId: string, itemId: string) => {
      if (!requireCloudAuthIfActive('a bifa echipamentul pe care îl aduci')) {
        return;
      }
      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;

      const uid = state.currentUserId;
      if (!target.playerIds.includes(uid) && target.hostId !== uid) {
        addToast(
          'Înscrie-te la meci mai întâi',
          'Intră pe lista jucătorilor ca să poți prelua un echipament.',
          'info'
        );
        return;
      }

      const item = (target.equipment ?? []).find((eq) => eq.id === itemId);
      if (!item) return;

      if (item.claimedByUserId && item.claimedByUserId !== uid) {
        addToast(
          'Echipament deja asumat',
          `${item.claimedByName || 'Un coleg'} a bifat deja „${item.label}”.`,
          'info'
        );
        return;
      }

      const actorName = state.users[uid]?.name || 'Jucător';
      const isClaiming = !item.claimedByUserId;

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) => {
          if (m.id !== matchId) return m;
          return {
            ...m,
            equipment: (m.equipment ?? []).map((eq) =>
              eq.id === itemId
                ? {
                    ...eq,
                    claimedByUserId: isClaiming ? uid : undefined,
                    claimedByName: isClaiming ? actorName : undefined,
                  }
                : eq
            ),
          };
        }),
      }));

      if (supabase) {
        void supabase
          .from('match_equipment')
          .update({
            claimed_by_user_id: isClaiming ? uid : null,
            claimed_by_name: isClaiming ? actorName : null,
          })
          .eq('id', itemId);
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName,
        eventType: 'equipment_update',
        matchId,
      });

      addToast(
        isClaiming ? `Aduci tu: ${item.label} ✓` : `Ai eliberat: ${item.label}`,
        isClaiming
          ? 'Colegii de meci văd acum că te ocupi de acest echipament.'
          : 'Un alt coleg poate prelua acum acest articol.',
        isClaiming ? 'success' : 'info'
      );
    },
    [
      requireCloudAuthIfActive,
      state.matches,
      state.currentUserId,
      state.users,
      supabase,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const addEquipmentItem = useCallback(
    (matchId: string, label: string) => {
      if (!requireCloudAuthIfActive('a adăuga un articol în checklist')) return;
      const cleanLabel = label.trim();
      if (!cleanLabel) return;

      const target = state.matches.find((m) => m.id === matchId);
      if (!target) return;

      const uid = state.currentUserId;
      if (!target.playerIds.includes(uid) && target.hostId !== uid) {
        addToast(
          'Înscrie-te la meci mai întâi',
          'Doar participanții sau organizatorul pot adăuga articole în checklist.',
          'info'
        );
        return;
      }

      const duplicate = (target.equipment ?? []).some(
        (eq) => eq.label.toLowerCase() === cleanLabel.toLowerCase()
      );
      if (duplicate) {
        addToast(
          'Articol deja existent',
          `„${cleanLabel}” este deja pe lista meciului.`,
          'warning'
        );
        return;
      }

      const newItem: EquipmentItem = {
        id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        matchId,
        label: cleanLabel,
        createdAt: Date.now(),
      };

      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId
            ? { ...m, equipment: [...(m.equipment ?? []), newItem] }
            : m
        ),
      }));

      if (supabase) {
        void supabase.from('match_equipment').insert({
          id: newItem.id,
          match_id: matchId,
          label: newItem.label,
          claimed_by_user_id: null,
          claimed_by_name: null,
          created_at: newItem.createdAt,
        });
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName: state.users[uid]?.name || 'Jucător',
        eventType: 'equipment_update',
        matchId,
      });

      addToast(
        `Adăugat în checklist: ${cleanLabel}`,
        'Oricare jucător înscris poate apăsa „Aduc eu” pentru a-l prelua.',
        'success'
      );
    },
    [
      requireCloudAuthIfActive,
      state.matches,
      state.currentUserId,
      state.users,
      supabase,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const isCloudGuest = isSupabaseCloudActive && !cloudAuthUserId;
  const effectiveCurrentUserId = isCloudGuest ? '__guest__' : state.currentUserId;

  const currentUser = isCloudGuest
    ? GUEST_VISITOR_PROFILE
    : state.users[state.currentUserId] ?? Object.values(state.users)[0];

  const venueReports = state.venueReports ?? INITIAL_VENUE_REPORTS;

  const unreadNotificationsCount = useMemo(
    () => (isCloudGuest ? 0 : notifications.filter((n) => !n.read).length),
    [notifications, isCloudGuest]
  );

  const value = useMemo<SportlyContextValue>(
    () => ({
      currentUser,
      currentUserId: effectiveCurrentUserId,
      users: state.users,
      venues: state.venues,
      venueReports,
      submitVenueReport,
      matches: state.matches,
      isSupabaseCloudActive,
      isCloudAuthenticated: Boolean(cloudAuthUserId),
      supabaseConfigSource: supabaseCfg?.source ?? null,
      authModalOpen,
      authModalInitialTab,
      openAuthModal,
      closeAuthModal,
      switchLocalUser,
      registerAccount,
      signInAccount,
      sendMagicLinkEmail,
      signInWithGoogleOAuth,
      signOutCloudSession,
      connectRuntimeSupabase,
      disconnectRuntimeSupabase,
      seedSupabaseDemoMatches,
      notifications,
      unreadNotificationsCount,
      markAllNotificationsRead,
      markNotificationRead,
      pushNotification,
      isFetchingVenues,
      refreshVenuesFromMap,
      addVenueOnMap,
      userLocation,
      isLocatingUser,
      requestUserLocation,
      clearUserLocation,
      activeTab,
      setActiveTab,
      selectedMatchId,
      openMatchDetails,
      initialModalSection,
      closeMatchDetails,
      inspectedPlayerId,
      openPlayerProfile,
      closePlayerProfile,
      focusedVenueId,
      setFocusedVenueId,
      navigateToVenueOnMap,
      prefilledVenueId,
      clearPrefilledVenue,
      startCreateMatchAtVenue,
      feedResetSignal,
      toggleJoinMatch,
      toggleMatchPaymentStatus,
      toggleClaimEquipment,
      addEquipmentItem,
      createMatch,
      updateMatch,
      deleteMatch,
      addMatchMessage,
      buildMatchShareData,
      copyMatchInvite,
      updateCurrentUserProfile,
      resetDemoData,
      toasts,
      addToast,
      dismissToast,
    }),
    [
      currentUser,
      effectiveCurrentUserId,
      state.users,
      state.venues,
      venueReports,
      submitVenueReport,
      state.matches,
      isSupabaseCloudActive,
      cloudAuthUserId,
      supabaseCfg,
      authModalOpen,
      authModalInitialTab,
      openAuthModal,
      closeAuthModal,
      switchLocalUser,
      registerAccount,
      signInAccount,
      sendMagicLinkEmail,
      signInWithGoogleOAuth,
      signOutCloudSession,
      connectRuntimeSupabase,
      disconnectRuntimeSupabase,
      seedSupabaseDemoMatches,
      notifications,
      unreadNotificationsCount,
      markAllNotificationsRead,
      markNotificationRead,
      pushNotification,
      isFetchingVenues,
      refreshVenuesFromMap,
      addVenueOnMap,
      userLocation,
      isLocatingUser,
      requestUserLocation,
      clearUserLocation,
      activeTab,
      setActiveTab,
      selectedMatchId,
      openMatchDetails,
      initialModalSection,
      closeMatchDetails,
      inspectedPlayerId,
      openPlayerProfile,
      closePlayerProfile,
      focusedVenueId,
      navigateToVenueOnMap,
      prefilledVenueId,
      clearPrefilledVenue,
      startCreateMatchAtVenue,
      feedResetSignal,
      toggleJoinMatch,
      toggleMatchPaymentStatus,
      toggleClaimEquipment,
      addEquipmentItem,
      createMatch,
      updateMatch,
      deleteMatch,
      addMatchMessage,
      buildMatchShareData,
      copyMatchInvite,
      updateCurrentUserProfile,
      resetDemoData,
      toasts,
      addToast,
      dismissToast,
    ]
  );

  return (
    <SportlyContext.Provider value={value}>{children}</SportlyContext.Provider>
  );
};

export function useSportly(): SportlyContextValue {
  const ctx = useContext(SportlyContext);
  if (!ctx) {
    throw new Error('useSportly must be used inside <SportlyProvider>');
  }
  return ctx;
}
