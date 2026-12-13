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
  consumeInitialRecoveryFlag,
  getSupabaseClient,
  resolveSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../lib/supabaseClient';
import type {
  ActiveTab,
  AppNotification,
  AvatarColor,
  BookingStatus,
  CreateBookingRequestInput,
  CreateMatchInput,
  CrowdLevel,
  EquipmentItem,
  Match,
  MatchKudosVote,
  MatchMessage,
  PlayerProfile,
  SportCategory,
  SportlyPersistedState,
  ToastMessage,
  UpdateMatchInput,
  UserGeoLocation,
  Venue,
  VenueBooking,
  VenueStatusReport,
} from '../types';
import {
  buildBucharestSlotTimestamps,
  saveOrganizerPhoneLocally,
} from '../utils/bookingHelpers';
import {
  NEIGHBORHOOD_COORDS,
  calculateCostPerPlayer,
  detectNearestNeighborhood,
  formatMatchDateTime,
  formatRON,
  haversineMeters,
  isMatchPast,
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
import {
  getActivePushSubscription,
  getPushCapabilityState,
  subscribeBrowserToWebPush,
  unsubscribeBrowserFromWebPush,
  type PushCapabilityState,
} from '../utils/pushNotifications';
import {
  processAvatarImageFile,
  removeUserAvatarFromSupabase,
  uploadProcessedAvatarToSupabase,
} from '../utils/avatarUpload';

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
  neighborhood?: string;
  favoriteSport: SportCategory;
  avatarColor: AvatarColor;
  avatarFile?: File;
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
const THEME_STORAGE_KEY = 'sportlytm_theme_v1';
const NOTIFICATIONS_STORAGE_PREFIX = 'sportlytm_notifs_v1_';
const REALTIME_CHANNEL_NAME = 'sportlytm_realtime_v1';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    // ignore
  }
  return 'light';
}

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
      title: 'Bine ai venit pe SportlyTM!',
      body: 'Primești aici notificări live când se ocupă locurile, când se eliberează un loc sau când cineva scrie în chatul meciurilor tale.',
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
  const isCloudMode = Boolean(resolveSupabaseConfig());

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
        if (isCloudMode) {
          const realUsers: Record<string, PlayerProfile> = {};
          for (const [uid, u] of Object.entries(parsed.users)) {
            if (!uid.startsWith('user-')) {
              realUsers[uid] = u;
            }
          }
          const realMatches = (parsed.matches as Match[]).filter(
            (m) => !m.hostId.startsWith('user-')
          );
          const realReports = Array.isArray(parsed.venueReports)
            ? parsed.venueReports.filter((r) => !r.userId.startsWith('user-'))
            : [];

          return {
            version: STATE_VERSION,
            currentUserId: '__guest__',
            users: realUsers,
            matches: realMatches,
            venueReports: realReports,
            venues:
              savedAllVenues && savedAllVenues.length >= parsed.venues.length
                ? savedAllVenues
                : (parsed.venues as Venue[]),
          };
        }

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

  if (isCloudMode) {
    return {
      version: STATE_VERSION,
      currentUserId: '__guest__',
      users: {},
      matches: [],
      venueReports: [],
      venues:
        savedAllVenues && savedAllVenues.length > INITIAL_ALL_VENUES.length
          ? savedAllVenues
          : structuredClone(INITIAL_ALL_VENUES),
    };
  }

  const initial = buildInitialState();
  initial.currentUserId = getTabSessionUserId(initial.users);
  if (savedAllVenues && savedAllVenues.length > initial.venues.length) {
    initial.venues = savedAllVenues;
  }
  return initial;
}

function getInitialTabFromUrl(): ActiveTab {
  try {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (
      t === 'feed' ||
      t === 'map' ||
      t === 'players' ||
      t === 'create' ||
      t === 'profile'
    ) {
      return t;
    }
  } catch {
    // ignore
  }
  return 'feed';
}

function getInitialPlayerIdFromUrl(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('player');
    return id && id.trim().length > 0 ? id.trim() : null;
  } catch {
    return null;
  }
}

function syncPlayerUrlParam(playerId: string | null): void {
  try {
    const url = new URL(window.location.href);
    if (playerId) {
      url.searchParams.set('player', playerId);
    } else {
      url.searchParams.delete('player');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Ignore
  }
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
  theme: 'light' | 'dark';
  toggleTheme: () => void;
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
  isPasswordRecoveryMode: boolean;
  openPasswordChangeModal: () => void;
  cancelPasswordRecoveryMode: () => void;
  requestPasswordResetEmail: (email: string) => Promise<boolean>;
  updateAccountPassword: (newPassword: string) => Promise<boolean>;
  sendMagicLinkEmail: (email: string) => Promise<boolean>;
  signInWithGoogleOAuth: () => Promise<void>;
  signOutCloudSession: () => Promise<void>;
  connectRuntimeSupabase: (url: string, anonKey: string) => Promise<boolean>;
  disconnectRuntimeSupabase: () => void;
  seedSupabaseDemoMatches: () => Promise<void>;
  // Notifications & Web Push
  notifications: AppNotification[];
  unreadNotificationsCount: number;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  pushNotification: (
    item: Omit<AppNotification, 'id' | 'createdAt' | 'read'>
  ) => void;
  pushCapability: PushCapabilityState;
  isPushEnabled: boolean;
  isPushBusy: boolean;
  enablePushNotifications: () => Promise<void>;
  disablePushNotifications: () => Promise<void>;
  sendTestPushNotification: () => Promise<void>;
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
  copyPlayerProfileLink: (playerId: string) => Promise<void>;
  focusedVenueId: string | null;
  setFocusedVenueId: (venueId: string | null) => void;
  navigateToVenueOnMap: (venueId: string) => void;
  prefilledVenueId: string | null;
  clearPrefilledVenue: () => void;
  startCreateMatchAtVenue: (venueId: string) => void;
  prefilledMatchTemplate: Match | null;
  clearPrefilledMatchTemplate: () => void;
  startReorganizeMatch: (matchId: string) => void;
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
  hasInvitedPlayerToMatch: (recipientId: string, matchId: string) => boolean;
  sendMatchInvite: (recipientId: string, matchId: string) => Promise<boolean>;
  kudosCountByUserId: Record<string, number>;
  hasVotedKudos: (matchId: string, targetUserId: string) => boolean;
  toggleMatchKudos: (matchId: string, targetUserId: string) => Promise<void>;
  saveMatchFinalScore: (matchId: string, finalScore: string) => Promise<boolean>;
  // Venue Bookings (Etapa 1 – Request-to-Book)
  bookings: VenueBooking[];
  bookingsByMatchId: Record<string, VenueBooking>;
  bookingModalState: {
    open: boolean;
    venueId: string | null;
    matchId: string | null;
  };
  openBookingModal: (venueId: string, matchId?: string | null) => void;
  closeBookingModal: () => void;
  createBookingRequest: (input: CreateBookingRequestInput) => Promise<{
    ok: boolean;
    booking?: VenueBooking;
    confirmToken?: string;
    error?: string;
  }>;
  fetchOrganizerBookingSecret: (bookingId: string) => Promise<{
    organizerPhone: string;
    confirmToken: string;
  } | null>;
  cancelBookingRequest: (bookingId: string) => Promise<boolean>;
  updateCurrentUserProfile: (updates: Partial<PlayerProfile>) => void;
  isUploadingAvatar: boolean;
  uploadCurrentUserAvatar: (file: File) => Promise<boolean>;
  removeCurrentUserAvatar: () => Promise<void>;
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
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [state, setState] = useState<SportlyPersistedState>(loadPersistedState);
  const [supabaseConnVersion, setSupabaseConnVersion] = useState<number>(0);
  const [cloudAuthUserId, setCloudAuthUserId] = useState<string | null>(null);
  const [isPasswordRecoveryMode, setIsPasswordRecoveryMode] = useState<boolean>(
    consumeInitialRecoveryFlag
  );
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
  const [activeTab, setActiveTabState] = useState<ActiveTab>(
    getInitialTabFromUrl
  );
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(() =>
    getInitialMatchIdFromUrl(state.matches)
  );
  const [initialModalSection, setInitialModalSection] = useState<
    'details' | 'chat'
  >(() => {
    try {
      return new URLSearchParams(window.location.search).get('chat') === '1'
        ? 'chat'
        : 'details';
    } catch {
      return 'details';
    }
  });
  const [pushCapability, setPushCapability] = useState<PushCapabilityState>(
    getPushCapabilityState
  );
  const [isPushEnabled, setIsPushEnabled] = useState<boolean>(false);
  const [isPushBusy, setIsPushBusy] = useState<boolean>(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState<boolean>(false);
  const [sentInviteKeys, setSentInviteKeys] = useState<string[]>([]);
  const [matchKudos, setMatchKudos] = useState<MatchKudosVote[]>([]);
  const [bookings, setBookings] = useState<VenueBooking[]>(() => {
    try {
      const raw = window.localStorage.getItem('sportlytm_local_bookings_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as VenueBooking[];
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [bookingModalState, setBookingModalState] = useState<{
    open: boolean;
    venueId: string | null;
    matchId: string | null;
  }>({
    open: false,
    venueId: null,
    matchId: null,
  });
  const organizerSecretCacheRef = useRef<
    Record<string, { organizerPhone: string; confirmToken: string }>
  >({});
  const [inspectedPlayerId, setInspectedPlayerId] = useState<string | null>(
    getInitialPlayerIdFromUrl
  );
  const [focusedVenueId, setFocusedVenueId] = useState<string | null>(null);
  const [prefilledVenueId, setPrefilledVenueId] = useState<string | null>(null);
  const [prefilledMatchTemplate, setPrefilledMatchTemplate] =
    useState<Match | null>(null);
  const [feedResetSignal, setFeedResetSignal] = useState<number>(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const stateRef = useRef<SportlyPersistedState>(state);
  stateRef.current = state;
  const cloudAuthUserIdRef = useRef<string | null>(cloudAuthUserId);
  cloudAuthUserIdRef.current = cloudAuthUserId;
  const mutationEpochRef = useRef<number>(0);
  const realtimePullTimerRef = useRef<number | null>(null);
  const pendingJoinMatchIdRef = useRef<string | null>(null);

  const supabaseCfg = useMemo(
    () => resolveSupabaseConfig(),
    [supabaseConnVersion]
  );
  const supabase = useMemo(() => getSupabaseClient(), [supabaseConnVersion]);
  const isSupabaseCloudActive = Boolean(supabase);
  const isCloudGuest = isSupabaseCloudActive && !cloudAuthUserId;
  const activeUserId = isSupabaseCloudActive
    ? cloudAuthUserId ?? '__guest__'
    : state.currentUserId;

  // Reload per-user notifications whenever activeUserId switches
  useEffect(() => {
    if (activeUserId === '__guest__') return;
    setNotifications(loadNotificationsForUser(activeUserId));
  }, [activeUserId]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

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
        const notifUid =
          cloudAuthUserIdRef.current ?? stateRef.current.currentUserId;
        saveNotificationsForUser(notifUid, next);
        return next;
      });
    },
    []
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      const notifUid =
        cloudAuthUserIdRef.current ?? stateRef.current.currentUserId;
      saveNotificationsForUser(notifUid, next);
      return next;
    });
    const cloudUid = cloudAuthUserIdRef.current;
    if (supabase && cloudUid) {
      void supabase
        .from('notifications')
        .update({ is_read: true })
        .eq('user_id', cloudUid)
        .eq('is_read', false);
    }
  }, [supabase]);

  const markNotificationRead = useCallback(
    (id: string) => {
      setNotifications((prev) => {
        const next = prev.map((n) => (n.id === id ? { ...n, read: true } : n));
        const notifUid =
          cloudAuthUserIdRef.current ?? stateRef.current.currentUserId;
        saveNotificationsForUser(notifUid, next);
        return next;
      });
      const cloudUid = cloudAuthUserIdRef.current;
      if (supabase && cloudUid && !id.startsWith('welcome-') && !id.startsWith('notif-')) {
        void supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', id)
          .eq('user_id', cloudUid);
      }
    },
    [supabase]
  );

  const pullCloudNotifications = useCallback(
    async (uid: string) => {
      if (!supabase || !uid || uid === '__guest__') return;
      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', uid)
        .order('created_at', { ascending: false })
        .limit(35);
      if (error || !Array.isArray(data)) return;
      if (data.length === 0) {
        setNotifications(loadNotificationsForUser(uid));
        return;
      }
      const mapped: AppNotification[] = data.map((r) => ({
        id: String(r.id),
        title: String(r.title),
        body: String(r.body),
        matchId: r.match_id ? String(r.match_id) : undefined,
        openChat: Boolean(r.open_chat),
        read: Boolean(r.is_read),
        createdAt: Number(r.created_at) || Date.now(),
        kind: (r.kind as AppNotification['kind']) || 'system',
      }));
      setNotifications(mapped);
      saveNotificationsForUser(uid, mapped);
    },
    [supabase]
  );

  // Sync Cloud Notifications + Realtime listener + Active Push Subscription state
  useEffect(() => {
    setPushCapability(getPushCapabilityState());
    if (!supabase || !cloudAuthUserId) {
      setIsPushEnabled(false);
      return;
    }

    void pullCloudNotifications(cloudAuthUserId);

    void supabase
      .from('match_invites')
      .select('match_id, recipient_id')
      .eq('sender_id', cloudAuthUserId)
      .then(({ data }) => {
        if (Array.isArray(data)) {
          setSentInviteKeys(
            data.map(
              (row) => `${String(row.match_id)}::${String(row.recipient_id)}`
            )
          );
        }
      });

    void getActivePushSubscription().then(async (existingSub) => {
      if (!existingSub) {
        setIsPushEnabled(false);
        return;
      }
      setIsPushEnabled(true);
      const json = existingSub.toJSON();
      const endpoint = json.endpoint || existingSub.endpoint;
      const p256dh = json.keys?.p256dh || '';
      const auth = json.keys?.auth || '';
      if (endpoint && p256dh && auth) {
        await supabase.from('push_subscriptions').upsert(
          {
            user_id: cloudAuthUserId,
            endpoint,
            p256dh,
            auth,
            user_agent: navigator.userAgent.slice(0, 200),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,endpoint' }
        );
      }
    });

    const notifChannel = supabase
      .channel(`sportlytm-notifs-${cloudAuthUserId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${cloudAuthUserId}`,
        },
        (payload) => {
          const r = payload.new as Record<string, unknown>;
          if (!r?.id) return;
          const incoming: AppNotification = {
            id: String(r.id),
            title: String(r.title || 'SportlyTM'),
            body: String(r.body || ''),
            matchId: r.match_id ? String(r.match_id) : undefined,
            openChat: Boolean(r.open_chat),
            read: Boolean(r.is_read),
            createdAt: Number(r.created_at) || Date.now(),
            kind: (r.kind as AppNotification['kind']) || 'system',
          };
          setNotifications((prev) => {
            if (prev.some((item) => item.id === incoming.id)) return prev;
            const next = [incoming, ...prev].slice(0, 35);
            saveNotificationsForUser(cloudAuthUserId, next);
            return next;
          });
          addToast(incoming.title, incoming.body, 'info');
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${cloudAuthUserId}`,
        },
        (payload) => {
          const r = payload.new as Record<string, unknown>;
          if (!r?.id) return;
          const updatedId = String(r.id);
          const isRead = Boolean(r.is_read);
          setNotifications((prev) =>
            prev.map((n) => (n.id === updatedId ? { ...n, read: isRead } : n))
          );
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(notifChannel);
    };
  }, [supabase, cloudAuthUserId, pullCloudNotifications, addToast]);

  const enablePushNotifications = useCallback(async () => {
    if (!supabase || !cloudAuthUserId) {
      setAuthModalInitialTab('register');
      setAuthModalOpen(true);
      return;
    }

    setIsPushBusy(true);
    try {
      const subData = await subscribeBrowserToWebPush();
      setPushCapability(getPushCapabilityState());

      const { error } = await supabase.from('push_subscriptions').upsert(
        {
          user_id: cloudAuthUserId,
          endpoint: subData.endpoint,
          p256dh: subData.p256dh,
          auth: subData.auth,
          user_agent: navigator.userAgent.slice(0, 200),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,endpoint' }
      );

      if (error) {
        addToast(
          'Nu s-a putut salva abonamentul Push',
          error.message,
          'warning'
        );
        return;
      }

      setIsPushEnabled(true);
      addToast(
        'Notificări Push activate! ✓',
        'Primești alerte pe ecran când cineva intră la meci sau scrie în chat.',
        'success'
      );
    } catch (err) {
      setPushCapability(getPushCapabilityState());
      addToast(
        'Permisiune notificări necesară',
        err instanceof Error
          ? err.message
          : 'Permite notificările din setările browserului.',
        'warning'
      );
    } finally {
      setIsPushBusy(false);
    }
  }, [supabase, cloudAuthUserId, addToast]);

  const disablePushNotifications = useCallback(async () => {
    setIsPushBusy(true);
    try {
      const endpoint = await unsubscribeBrowserFromWebPush();
      if (supabase && cloudAuthUserId && endpoint) {
        await supabase
          .from('push_subscriptions')
          .delete()
          .match({ user_id: cloudAuthUserId, endpoint });
      }
      setIsPushEnabled(false);
      addToast(
        'Notificările Push au fost oprite pe acest dispozitiv',
        undefined,
        'info'
      );
    } finally {
      setIsPushBusy(false);
    }
  }, [supabase, cloudAuthUserId, addToast]);

  const sendTestPushNotification = useCallback(async () => {
    if (!supabase || !cloudAuthUserId) return;
    setIsPushBusy(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;
      if (!accessToken) {
        addToast('Sesiune expirată', 'Reconectează-te în cont.', 'warning');
        return;
      }

      const { data, error } = await supabase.functions.invoke('push-notify', {
        body: { action: 'test' },
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      if (error) {
        addToast('Eroare la trimiterea testului Push', error.message, 'warning');
        return;
      }

      const delivered = Number((data as { delivered?: number })?.delivered || 0);
      if (delivered > 0) {
        addToast(
          'Notificare de test trimisă! 🔔',
          'Verifică bara de notificări a telefonului sau a sistemului.',
          'success'
        );
      } else {
        addToast(
          'Activează mai întâi Push pe acest dispozitiv',
          'Apasă pe „Activează” în meniul de notificări.',
          'info'
        );
      }
    } finally {
      setIsPushBusy(false);
    }
  }, [supabase, cloudAuthUserId, addToast]);

  const emitBroadcastEvent = useCallback((payload: RealtimeBroadcastPayload) => {
    try {
      broadcastRef.current?.postMessage(payload);
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  // Cross-tab instant synchronization via BroadcastChannel + storage listener (offline/local mode only)
  useEffect(() => {
    if (isSupabaseCloudActive) return;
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
  }, [pushNotification, isSupabaseCloudActive]);

  // Supabase Cloud Real-Time Sync & Auth Listener (active automatically when configured)
  const pullSupabaseSnapshot = useCallback(async () => {
    if (!supabase) return;
    const epochAtStart = mutationEpochRef.current;
    try {
      const [
        { data: profRows },
        { data: venueRows },
        { data: reportRows },
        { data: matchRows, error: matchErr },
        { data: partRows, error: partErr },
        { data: equipRows },
        { data: msgRows },
        { data: kudosRows },
        { data: bookingRows },
      ] = await Promise.all([
        supabase
          .from('profiles')
          .select(
            'id, revolut_tag, name, age, neighborhood, avatar_color, avatar_url, bio, preferred_sports, availability, vibe_tag, matches_played_base, favorite_sport'
          )
          .not('id', 'like', 'user-%'),
        supabase.from('custom_venues').select('*'),
        supabase
          .from('venue_reports')
          .select('*')
          .not('user_id', 'like', 'user-%')
          .order('created_at', { ascending: false }),
        supabase
          .from('matches')
          .select('*')
          .not('host_id', 'like', 'user-%')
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
        supabase
          .from('match_kudos')
          .select('match_id, voter_id, target_user_id'),
        supabase
          .from('bookings')
          .select(
            'id, venue_id, venue_name, venue_address, match_id, organizer_id, sport, players_count, start_time, end_time, status, source, proposed_note, responded_at, created_at'
          )
          .order('created_at', { ascending: false }),
      ]);

      // Discard stale snapshot if a local mutation began after this fetch started
      if (epochAtStart !== mutationEpochRef.current) {
        return;
      }
      if (matchErr || partErr) {
        return;
      }

      if (Array.isArray(kudosRows)) {
        setMatchKudos(
          kudosRows.map((k) => ({
            matchId: String(k.match_id),
            voterId: String(k.voter_id),
            targetUserId: String(k.target_user_id),
          }))
        );
      }

      if (Array.isArray(bookingRows)) {
        setBookings(
          bookingRows.map((b) => {
            const bid = String(b.id);
            const cachedSecret = organizerSecretCacheRef.current[bid];
            return {
              id: bid,
              venueId: String(b.venue_id),
              venueName: String(b.venue_name),
              venueAddress: String(b.venue_address || ''),
              matchId: b.match_id ? String(b.match_id) : null,
              organizerId: String(b.organizer_id),
              sport: (b.sport as SportCategory) || 'Fotbal Sintetic',
              playersCount: Number(b.players_count) || 10,
              startTimeISO: String(b.start_time),
              endTimeISO: String(b.end_time),
              status: (b.status as BookingStatus) || 'pending',
              source: b.source === 'phone_manual' ? 'phone_manual' : 'app',
              proposedNote: b.proposed_note ? String(b.proposed_note) : null,
              respondedAtISO: b.responded_at ? String(b.responded_at) : null,
              createdAtISO: String(b.created_at),
              confirmToken: cachedSecret?.confirmToken,
              organizerPhone: cachedSecret?.organizerPhone,
            };
          })
        );
      }

      setState((prev) => {
        const mergedUsers: Record<string, PlayerProfile> = {};
        const selfUid = cloudAuthUserIdRef.current;
        if (selfUid && prev.users[selfUid]) {
          mergedUsers[selfUid] = prev.users[selfUid];
        }
        if (Array.isArray(profRows)) {
          for (const r of profRows) {
            const pid = String(r.id);
            if (pid.startsWith('user-')) continue;
            mergedUsers[pid] = {
              id: pid,
              email: prev.users[pid]?.email,
              revolutTag: r.revolut_tag || undefined,
              name: r.name || 'Jucător Timișoara',
              age: Number(r.age) || 25,
              neighborhood: r.neighborhood || 'Centru / Cetate',
              avatarColor: (r.avatar_color as AvatarColor) || 'emerald',
              avatarUrl: r.avatar_url ? String(r.avatar_url) : undefined,
              bio: r.bio || 'Pasionat de sport în Timișoara.',
              preferredSports: Array.isArray(r.preferred_sports)
                ? r.preferred_sports
                : [{ sport: 'Fotbal Sintetic', level: 'Intermediar' }],
              availability: r.availability || 'Seara & Weekend',
              vibeTag: r.vibe_tag || 'Fair-play & spirit de echipă',
              matchesPlayedBase: Number(r.matches_played_base) || 0,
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

        const nextVenueReports: VenueStatusReport[] = Array.isArray(reportRows)
          ? reportRows
              .filter((rep) => !String(rep.user_id).startsWith('user-'))
              .map((rep) => ({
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
          : prev.venueReports ?? [];

        let nextMatches: Match[] = [];
        if (Array.isArray(matchRows)) {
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
            const hostIdStr = String(m.host_id);
            const rawParticipants = partsByMatch[mid]
              ? Array.from(new Set(partsByMatch[mid]))
              : [hostIdStr];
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
              hostId: hostIdStr,
              playerIds: rawParticipants,
              paidPlayerIds: paidByMatch[mid] || [],
              guestFriendsCount: Number(m.guest_friends_count) || 0,
              hostNote: String(m.host_note || ''),
              finalScore: m.final_score ? String(m.final_score) : undefined,
              equipment: equipByMatch[mid] || [],
              messages: msgsByMatch[mid] || [],
              createdAt: Number(m.created_at) || Date.now(),
            };
          });
        }

        try {
          const params = new URLSearchParams(window.location.search);
          const urlMatchId = params.get('match');
          if (urlMatchId && nextMatches.some((m) => m.id === urlMatchId)) {
            setSelectedMatchId((curr) => curr || urlMatchId);
          }
          const urlPlayerId = params.get('player');
          if (urlPlayerId && mergedUsers[urlPlayerId]) {
            setInspectedPlayerId((curr) => curr || urlPlayerId);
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

    if (isPasswordRecoveryMode) {
      setAuthModalOpen(true);
    }

    try {
      const searchParams = new URLSearchParams(window.location.search);
      const tokenHash = searchParams.get('token_hash');
      const otpType = searchParams.get('type');
      if (tokenHash && otpType === 'recovery') {
        void supabase.auth
          .verifyOtp({
            type: 'recovery',
            token_hash: tokenHash,
          })
          .then(({ error }) => {
            const cleanedUrl = new URL(window.location.href);
            cleanedUrl.searchParams.delete('token_hash');
            cleanedUrl.searchParams.delete('type');
            window.history.replaceState({}, '', cleanedUrl.toString());
            if (!error) {
              setIsPasswordRecoveryMode(true);
              setAuthModalOpen(true);
            }
          });
      }
    } catch {
      // ignore URL parsing issues
    }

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
          hasMatchInviteParam = Boolean(
            params.get('match') || params.get('player')
          );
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
      async (event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          setIsPasswordRecoveryMode(true);
          setAuthModalOpen(true);
        }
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

    const scheduleRealtimePull = () => {
      if (realtimePullTimerRef.current !== null) {
        window.clearTimeout(realtimePullTimerRef.current);
      }
      realtimePullTimerRef.current = window.setTimeout(() => {
        realtimePullTimerRef.current = null;
        void pullSupabaseSnapshot();
      }, 150);
    };

    const realtimeChannel = supabase
      .channel('sportlytm-live-db')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'matches' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_participants' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_messages' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'custom_venues' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'venue_reports' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_equipment' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'match_kudos' },
        scheduleRealtimePull
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings' },
        scheduleRealtimePull
      )
      .subscribe();

    return () => {
      if (realtimePullTimerRef.current !== null) {
        window.clearTimeout(realtimePullTimerRef.current);
        realtimePullTimerRef.current = null;
      }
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
    pendingJoinMatchIdRef.current = null;
    setIsPasswordRecoveryMode(false);
    try {
      window.sessionStorage.setItem(WELCOME_DISMISSED_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setAuthModalOpen(false);
  }, []);

  const openPasswordChangeModal = useCallback(() => {
    setIsPasswordRecoveryMode(true);
    setAuthModalOpen(true);
  }, []);

  const cancelPasswordRecoveryMode = useCallback(() => {
    setIsPasswordRecoveryMode(false);
  }, []);

  const completePendingJoinIfAny = useCallback(
    async (authenticatedUid: string) => {
      const pendingMatchId = pendingJoinMatchIdRef.current;
      if (!pendingMatchId || !supabase) return;
      pendingJoinMatchIdRef.current = null;

      const target = stateRef.current.matches.find(
        (m) => m.id === pendingMatchId
      );
      if (!target) return;
      if (target.playerIds.includes(authenticatedUid)) return;
      const currentCount = target.playerIds.length + target.guestFriendsCount;
      if (currentCount >= target.totalSpots) return;

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === pendingMatchId && !m.playerIds.includes(authenticatedUid)
            ? { ...m, playerIds: [...m.playerIds, authenticatedUid] }
            : m
        ),
      }));

      const { error } = await supabase
        .from('match_participants')
        .upsert(
          {
            match_id: pendingMatchId,
            user_id: authenticatedUid,
            has_paid: false,
          },
          { onConflict: 'match_id,user_id' }
        );

      if (error) {
        await pullSupabaseSnapshot();
        addToast(
          'Cont activat — apasă încă o dată „Alătură-te”',
          error.message,
          'warning'
        );
        return;
      }

      await pullSupabaseSnapshot();
      addToast(
        `Înscris automat la „${target.title}” ✓`,
        `Locul tău la ${target.venueName} (${target.time}) a fost salvat!`,
        'success'
      );
    },
    [supabase, pullSupabaseSnapshot, addToast]
  );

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
        'Mod multi-user activ în acest tab.',
        'success'
      );
    },
    [addToast]
  );

  const registerAccount = useCallback(
    async (input: RegisterAccountInput): Promise<boolean> => {
      const cleanEmail = input.email.trim().toLowerCase();
      const cleanName = input.name.trim();
      const resolvedZone = input.neighborhood?.trim() || 'Timișoara';

      if (supabase && input.password) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password: input.password,
          options: {
            data: {
              name: cleanName,
              neighborhood: resolvedZone,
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
          const uid = data.user.id;
          cloudAuthUserIdRef.current = uid;
          setCloudAuthUserId(uid);

          let uploadedAvatarUrl: string | undefined;
          if (input.avatarFile) {
            try {
              const processed = await processAvatarImageFile(input.avatarFile);
              uploadedAvatarUrl = await uploadProcessedAvatarToSupabase(
                supabase,
                uid,
                processed
              );
            } catch {
              uploadedAvatarUrl = undefined;
            }
          }

          const registeredProfile: PlayerProfile = {
            id: uid,
            email: cleanEmail,
            name: cleanName,
            age: input.age,
            neighborhood: resolvedZone,
            avatarColor: input.avatarColor,
            avatarUrl: uploadedAvatarUrl,
            bio: `Pasionat de ${input.favoriteSport} și mișcare în Timișoara!`,
            preferredSports: [
              { sport: input.favoriteSport, level: 'Intermediar' },
            ],
            availability: 'Luni – Vineri după 18:30 & Weekend',
            vibeTag: 'Fair-play & energie bună',
            matchesPlayedBase: 1,
            favoriteSport: input.favoriteSport,
          };

          mutationEpochRef.current += 1;
          setState((prev) => ({
            ...prev,
            currentUserId: uid,
            users: {
              ...prev.users,
              [uid]: registeredProfile,
            },
          }));

          await supabase.from('profiles').upsert({
            id: uid,
            email: cleanEmail,
            name: cleanName,
            age: input.age,
            neighborhood: resolvedZone,
            avatar_color: input.avatarColor,
            avatar_url: uploadedAvatarUrl || null,
            favorite_sport: input.favoriteSport,
            preferred_sports: [
              { sport: input.favoriteSport, level: 'Intermediar' },
            ],
          });

          await completePendingJoinIfAny(uid);
          await pullSupabaseSnapshot();
        }

        addToast(
          activeSession
            ? `Bun venit pe teren, ${cleanName}! ✓`
            : 'Cont creat! Te poți autentifica acum.',
          activeSession
            ? 'Ești conectat live pe SportlyTM.'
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

      let localAvatarDataUrl: string | undefined;
      if (input.avatarFile) {
        try {
          const processed = await processAvatarImageFile(input.avatarFile);
          localAvatarDataUrl = processed.dataUrl;
        } catch {
          localAvatarDataUrl = undefined;
        }
      }

      const newId = `user-${Date.now().toString(36)}`;
      const newProfile: PlayerProfile = {
        id: newId,
        email: cleanEmail,
        name: cleanName,
        age: input.age,
        neighborhood: resolvedZone,
        avatarColor: input.avatarColor,
        avatarUrl: localAvatarDataUrl,
        bio: `Pasionat de ${input.favoriteSport} și mișcare în Timișoara!`,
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
    [
      supabase,
      addToast,
      emitBroadcastEvent,
      completePendingJoinIfAny,
      pullSupabaseSnapshot,
    ]
  );

  const signInAccount = useCallback(
    async (email: string, password?: string): Promise<boolean> => {
      const cleanEmail = email.trim().toLowerCase();

      if (supabase && password) {
        const { data, error } = await supabase.auth.signInWithPassword({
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
        const uid = data.session?.user?.id ?? data.user?.id ?? null;
        if (uid) {
          cloudAuthUserIdRef.current = uid;
          setCloudAuthUserId(uid);
          setState((prev) => ({
            ...prev,
            currentUserId: uid,
          }));
          await completePendingJoinIfAny(uid);
          await pullSupabaseSnapshot();
        }
        addToast('Autentificat cu succes! ✓', undefined, 'success');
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
    [
      supabase,
      addToast,
      switchLocalUser,
      completePendingJoinIfAny,
      pullSupabaseSnapshot,
    ]
  );

  const requestPasswordResetEmail = useCallback(
    async (email: string): Promise<boolean> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        addToast(
          'Email invalid',
          'Introdu adresa de email asociată contului tău.',
          'warning'
        );
        return false;
      }

      if (!supabase) {
        addToast(
          'Mod local activ',
          'În modul local nu este necesară parolă — te poți conecta direct cu emailul.',
          'info'
        );
        return false;
      }

      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: window.location.origin,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        const roMsg = lower.includes('rate limit')
          ? 'Prea multe cereri într-un timp scurt. Așteaptă câteva minute și încearcă din nou.'
          : error.message;
        addToast('Nu am putut trimite linkul', roMsg, 'warning');
        return false;
      }

      addToast(
        'Link de resetare trimis pe email! ✉️',
        `Verifică inbox-ul (și Spam) pentru ${cleanEmail}.`,
        'success'
      );
      return true;
    },
    [supabase, addToast]
  );

  const updateAccountPassword = useCallback(
    async (newPassword: string): Promise<boolean> => {
      if (newPassword.length < 6) {
        addToast(
          'Parolă prea scurtă',
          'Alege o parolă de cel puțin 6 caractere.',
          'warning'
        );
        return false;
      }

      if (!supabase) {
        setIsPasswordRecoveryMode(false);
        return true;
      }

      const { error } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        const roMsg = lower.includes('different from the old password')
          ? 'Parola nouă trebuie să fie diferită de parola veche.'
          : lower.includes('session')
          ? 'Linkul de recuperare a expirat. Cere un link nou pe email.'
          : error.message;
        addToast('Nu s-a putut actualiza parola', roMsg, 'warning');
        return false;
      }

      setIsPasswordRecoveryMode(false);
      try {
        if (window.location.hash.includes('access_token')) {
          window.history.replaceState(
            {},
            '',
            window.location.pathname + window.location.search
          );
        }
      } catch {
        // ignore
      }

      addToast(
        'Parola a fost actualizată cu succes! ✓',
        'Ești conectat în contul tău SportlyTM.',
        'success'
      );
      return true;
    },
    [supabase, addToast]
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
    const applyCityCenterFallback = (reason: string) => {
      setUserLocation({
        lat: TIMISOARA_CITY_CENTER.lat,
        lng: TIMISOARA_CITY_CENTER.lng,
        label: 'Centru Timișoara',
        isFallbackNeighborhood: true,
      });
      setIsLocatingUser(false);
      addToast('Reper activat: Centru Timișoara', reason, 'info');
    };

    if (!('geolocation' in navigator)) {
      applyCityCenterFallback(
        'Browserul nu oferă GPS direct — am centrat distanțele pe Timișoara.'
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
            'Afișăm distanțele reale față de tine.',
            'success'
          );
        } else {
          applyCityCenterFallback(
            'Poziția GPS pare în afara Timișoarei — am centrat distanțele pe oraș.'
          );
        }
      },
      () => {
        applyCityCenterFallback(
          'Permisiunea GPS este oprită — am centrat distanțele pe Timișoara.'
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 6000,
        maximumAge: 60000,
      }
    );
  }, [addToast]);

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

      mutationEpochRef.current += 1;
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
          created_by: activeUserId,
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
        actorId: activeUserId,
        actorName: state.users[activeUserId]?.name || 'Jucător',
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
      activeUserId,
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

  // Navigate directly to match / chat when user taps an OS Web Push notification
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      return;
    }
    const handleSwMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; url?: string } | undefined;
      if (data?.type !== 'SPORTLYTM_PUSH_CLICK' || !data.url) return;
      try {
        const parsed = new URL(data.url, window.location.origin);
        const matchId = parsed.searchParams.get('match');
        const isChat = parsed.searchParams.get('chat') === '1';
        if (matchId) {
          openMatchDetails(matchId, isChat ? 'chat' : 'details');
        }
      } catch {
        // ignore
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [openMatchDetails]);

  const closeMatchDetails = useCallback(() => {
    setSelectedMatchId(null);
    syncMatchUrlParam(null);
  }, []);

  const openPlayerProfile = useCallback(
    (playerId: string) => {
      if (!playerId || playerId === '__guest__') return;
      setInspectedPlayerId(playerId);
      syncPlayerUrlParam(playerId);
      if (supabase && !stateRef.current.users[playerId]) {
        void pullSupabaseSnapshot();
      }
    },
    [supabase, pullSupabaseSnapshot]
  );

  const closePlayerProfile = useCallback(() => {
    setInspectedPlayerId(null);
    syncPlayerUrlParam(null);
  }, []);

  const copyPlayerProfileLink = useCallback(
    async (playerId: string) => {
      const player = stateRef.current.users[playerId];
      const urlObj = new URL(window.location.origin + window.location.pathname);
      urlObj.searchParams.set('player', playerId);
      const profileUrl = urlObj.toString();

      try {
        await navigator.clipboard.writeText(profileUrl);
        addToast(
          'Link profil copiat! ✓',
          player
            ? `Poți trimite profilul lui ${player.name} direct prietenilor.`
            : 'Link-ul profilului a fost copiat în clipboard.',
          'success'
        );
      } catch {
        addToast('Link profil pregătit', profileUrl, 'info');
      }
    },
    [addToast]
  );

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

  const clearPrefilledMatchTemplate = useCallback(() => {
    setPrefilledMatchTemplate(null);
  }, []);

  const startReorganizeMatch = useCallback(
    (matchId: string) => {
      const target = stateRef.current.matches.find((m) => m.id === matchId);
      if (!target) return;
      setSelectedMatchId(null);
      syncMatchUrlParam(null);
      setInspectedPlayerId(null);
      syncPlayerUrlParam(null);
      setPrefilledMatchTemplate(target);
      setActiveTabState('create');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      addToast(
        'Meci pregătit pentru reorganizare! ⚽',
        'Am păstrat terenul, ora și setările pentru săptămâna următoare.',
        'info'
      );
    },
    [addToast]
  );

  const toggleJoinMatch = useCallback(
    (matchId: string) => {
      void (async () => {
        let resolvedUid = activeUserId;

        if (supabase) {
          let cloudUid = cloudAuthUserIdRef.current;
          if (!cloudUid) {
            const { data } = await supabase.auth.getSession();
            cloudUid = data.session?.user?.id ?? null;
            if (cloudUid) {
              cloudAuthUserIdRef.current = cloudUid;
              setCloudAuthUserId(cloudUid);
            }
          }
          if (!cloudUid) {
            pendingJoinMatchIdRef.current = matchId;
            setAuthModalInitialTab('register');
            setAuthModalOpen(true);
            addToast(
              'Creează-ți contul în 20 de secunde! ⚽',
              'După ce intri sau îți creezi contul, te înscriem automat la acest meci.',
              'info'
            );
            return;
          }
          resolvedUid = cloudUid;
        }

        const latestMatches = stateRef.current.matches;
        const target = latestMatches.find((m) => m.id === matchId);
        if (!target) return;

        if (isMatchPast(target)) {
          addToast(
            'Acest meci s-a încheiat deja',
            'Nu se mai pot face înscrieri sau retrageri pentru meciurile trecute.',
            'info'
          );
          return;
        }

        const actorName =
          stateRef.current.users[resolvedUid]?.name || 'Un jucător';
        const isAlreadyJoined = target.playerIds.includes(resolvedUid);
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

        mutationEpochRef.current += 1;

        setState((prev) => ({
          ...prev,
          currentUserId: resolvedUid,
          matches: prev.matches.map((m) => {
            if (m.id !== matchId) return m;
            return {
              ...m,
              playerIds: isAlreadyJoined
                ? m.playerIds.filter((id) => id !== resolvedUid)
                : Array.from(new Set([...m.playerIds, resolvedUid])),
              paidPlayerIds: isAlreadyJoined
                ? (m.paidPlayerIds ?? []).filter((id) => id !== resolvedUid)
                : m.paidPlayerIds,
              equipment: isAlreadyJoined
                ? (m.equipment ?? []).map((eq) =>
                    eq.claimedByUserId === resolvedUid
                      ? {
                          ...eq,
                          claimedByUserId: undefined,
                          claimedByName: undefined,
                        }
                      : eq
                  )
                : m.equipment,
            };
          }),
        }));

        if (supabase) {
          let dbError: { message: string } | null = null;

          const runDbWrite = async () => {
            if (isAlreadyJoined) {
              const res = await supabase
                .from('match_participants')
                .delete()
                .match({ match_id: matchId, user_id: resolvedUid });
              await supabase
                .from('match_equipment')
                .update({ claimed_by_user_id: null, claimed_by_name: null })
                .match({ match_id: matchId, claimed_by_user_id: resolvedUid });
              return res.error;
            }
            const res = await supabase.from('match_participants').upsert(
              {
                match_id: matchId,
                user_id: resolvedUid,
                has_paid: false,
              },
              { onConflict: 'match_id,user_id' }
            );
            return res.error;
          };

          dbError = await runDbWrite();
          if (dbError) {
            const refreshed = await supabase.auth.refreshSession();
            if (refreshed.data.session?.user?.id === resolvedUid) {
              dbError = await runDbWrite();
            }
          }

          if (dbError) {
            await pullSupabaseSnapshot();
            addToast(
              'Nu s-a putut salva modificarea în Cloud',
              dbError.message ||
                'Verifică conexiunea la internet și încearcă din nou.',
              'warning'
            );
            return;
          }

          await pullSupabaseSnapshot();
        }

        emitBroadcastEvent({
          senderTabId: TAB_INSTANCE_ID,
          actorId: resolvedUid,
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
      })();
    },
    [
      activeUserId,
      supabase,
      pullSupabaseSnapshot,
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
            input.revolutTag ?? state.users[activeUserId]?.revolutTag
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
        hostId: activeUserId,
        playerIds: [activeUserId],
        paidPlayerIds: input.isFree ? [] : [activeUserId],
        guestFriendsCount: guestCount,
        hostNote:
          input.hostNote.trim() ||
          'Veniți cu 10 minute înainte de start și mult chef de joc! Fair-play înainte de toate.',
        equipment: initialEquip,
        messages: [],
        createdAt: nowTs,
      };

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        venues: newlyCreatedVenue
          ? [newlyCreatedVenue, ...prev.venues]
          : prev.venues,
        matches: [newMatch, ...prev.matches],
      }));

      if (supabase) {
        void (async () => {
          if (newlyCreatedVenue) {
            await supabase.from('custom_venues').insert({
              id: newlyCreatedVenue.id,
              created_by: activeUserId,
              name: newlyCreatedVenue.name,
              neighborhood: newlyCreatedVenue.neighborhood,
              address: newlyCreatedVenue.address,
              lat: newlyCreatedVenue.lat,
              lng: newlyCreatedVenue.lng,
              is_free: newlyCreatedVenue.isFree,
              hourly_rate: newlyCreatedVenue.hourlyRate,
              sports: newlyCreatedVenue.sports,
              surface: newlyCreatedVenue.surface,
              has_lighting: newlyCreatedVenue.hasLighting,
            });
          }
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
          await supabase.from('match_participants').upsert(
            {
              match_id: newMatch.id,
              user_id: activeUserId,
              has_paid: !newMatch.isFree,
            },
            { onConflict: 'match_id,user_id' }
          );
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
          await pullSupabaseSnapshot();
        })();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: activeUserId,
        actorName: state.users[activeUserId]?.name || 'Organizator',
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
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const updateMatch = useCallback(
    (matchId: string, updates: UpdateMatchInput) => {
      const cleanRevolut = updates.isFree
        ? undefined
        : normalizeRevolutTag(updates.revolutTag) || undefined;

      mutationEpochRef.current += 1;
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
        void (async () => {
          await supabase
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
          await pullSupabaseSnapshot();
        })();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: activeUserId,
        actorName: state.users[activeUserId]?.name || 'Organizator',
        eventType: 'update_match',
        matchId,
      });

      addToast(
        'Meciul a fost actualizat!',
        'Noile detalii (oră, locuri, cost și reguli) au fost salvate.',
        'success'
      );
    },
    [
      supabase,
      activeUserId,
      state.users,
      pullSupabaseSnapshot,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const deleteMatch = useCallback(
    (matchId: string) => {
      const target = state.matches.find((m) => m.id === matchId);
      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        matches: prev.matches.filter((m) => m.id !== matchId),
      }));

      if (supabase) {
        void (async () => {
          await supabase.from('matches').delete().eq('id', matchId);
          await pullSupabaseSnapshot();
        })();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: activeUserId,
        actorName: state.users[activeUserId]?.name || 'Organizator',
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
      activeUserId,
      state.users,
      selectedMatchId,
      supabase,
      pullSupabaseSnapshot,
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
        senderId: activeUserId,
        text: clean,
        createdAt: Date.now(),
      };

      const target = state.matches.find((m) => m.id === matchId);

      mutationEpochRef.current += 1;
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
        void (async () => {
          await supabase.from('match_messages').insert({
            id: newMessage.id,
            match_id: matchId,
            sender_id: newMessage.senderId,
            text: newMessage.text,
            created_at: newMessage.createdAt,
          });
          await pullSupabaseSnapshot();
        })();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: activeUserId,
        actorName: state.users[activeUserId]?.name || 'Jucător',
        eventType: 'chat',
        matchId,
        matchTitle: target?.title,
        chatPreview: clean,
      });
    },
    [
      requireCloudAuthIfActive,
      activeUserId,
      state.matches,
      state.users,
      supabase,
      pullSupabaseSnapshot,
      emitBroadcastEvent,
    ]
  );

  const hasInvitedPlayerToMatch = useCallback(
    (recipientId: string, matchId: string): boolean => {
      return sentInviteKeys.includes(`${matchId}::${recipientId}`);
    },
    [sentInviteKeys]
  );

  const sendMatchInvite = useCallback(
    async (recipientId: string, matchId: string): Promise<boolean> => {
      if (!requireCloudAuthIfActive('a invita un jucător la meci')) {
        return false;
      }

      const senderId = activeUserId;
      if (!recipientId || recipientId === senderId) return false;

      const match = stateRef.current.matches.find((m) => m.id === matchId);
      if (!match) {
        addToast('Meciul nu mai este disponibil', undefined, 'warning');
        return false;
      }

      if (isMatchPast(match)) {
        addToast('Acest meci s-a încheiat deja', undefined, 'info');
        return false;
      }

      if (
        match.hostId === recipientId ||
        match.playerIds.includes(recipientId)
      ) {
        addToast('Jucătorul este deja înscris la acest meci', undefined, 'info');
        return false;
      }

      const joinedCount = match.playerIds.length + match.guestFriendsCount;
      if (joinedCount >= match.totalSpots) {
        addToast('Meciul este deja complet', undefined, 'warning');
        return false;
      }

      const key = `${matchId}::${recipientId}`;
      const recipientName =
        stateRef.current.users[recipientId]?.name || 'Jucătorul';
      const senderName =
        stateRef.current.users[senderId]?.name || 'Un jucător';

      if (supabase) {
        const { error } = await supabase.from('match_invites').upsert(
          {
            match_id: matchId,
            sender_id: senderId,
            recipient_id: recipientId,
          },
          { onConflict: 'match_id,sender_id,recipient_id', ignoreDuplicates: true }
        );

        if (error) {
          addToast(
            'Nu s-a putut trimite invitația',
            error.message,
            'warning'
          );
          return false;
        }
      } else {
        const existingTargetNotifs = loadNotificationsForUser(recipientId);
        const newNotif: AppNotification = {
          id: `notif-inv-${Date.now()}`,
          title: `${senderName} te invită la ${match.sport}!`,
          body: `„${match.title}” · ${match.venueName} (${match.time}). Apasă pentru detalii!`,
          matchId: match.id,
          read: false,
          createdAt: Date.now(),
          kind: 'invite',
        };
        saveNotificationsForUser(recipientId, [
          newNotif,
          ...existingTargetNotifs,
        ]);
      }

      setSentInviteKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));

      addToast(
        `Invitație trimisă lui ${recipientName.split(' ')[0]}! ✓`,
        `A primit notificare pentru „${match.title}”.`,
        'success'
      );
      return true;
    },
    [requireCloudAuthIfActive, activeUserId, supabase, addToast]
  );

  const kudosCountByUserId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const k of matchKudos) {
      counts[k.targetUserId] = (counts[k.targetUserId] || 0) + 1;
    }
    return counts;
  }, [matchKudos]);

  const hasVotedKudos = useCallback(
    (matchId: string, targetUserId: string): boolean => {
      return matchKudos.some(
        (k) =>
          k.matchId === matchId &&
          k.voterId === activeUserId &&
          k.targetUserId === targetUserId
      );
    },
    [matchKudos, activeUserId]
  );

  const toggleMatchKudos = useCallback(
    async (matchId: string, targetUserId: string): Promise<void> => {
      if (!requireCloudAuthIfActive('a acorda un vot Fair-Play')) return;
      const voterId = activeUserId;
      if (!targetUserId || targetUserId === voterId) return;

      const alreadyVoted = matchKudos.some(
        (k) =>
          k.matchId === matchId &&
          k.voterId === voterId &&
          k.targetUserId === targetUserId
      );

      setMatchKudos((prev) =>
        alreadyVoted
          ? prev.filter(
              (k) =>
                !(
                  k.matchId === matchId &&
                  k.voterId === voterId &&
                  k.targetUserId === targetUserId
                )
            )
          : [...prev, { matchId, voterId, targetUserId }]
      );

      if (supabase) {
        if (alreadyVoted) {
          await supabase.from('match_kudos').delete().match({
            match_id: matchId,
            voter_id: voterId,
            target_user_id: targetUserId,
          });
        } else {
          const { error } = await supabase.from('match_kudos').upsert(
            {
              match_id: matchId,
              voter_id: voterId,
              target_user_id: targetUserId,
            },
            {
              onConflict: 'match_id,voter_id,target_user_id',
              ignoreDuplicates: true,
            }
          );
          if (error) {
            await pullSupabaseSnapshot();
            addToast(
              'Nu s-a putut salva votul Fair-Play',
              error.message,
              'warning'
            );
            return;
          }
        }
        await pullSupabaseSnapshot();
      }

      if (!alreadyVoted) {
        const targetName =
          stateRef.current.users[targetUserId]?.name || 'Jucătorul';
        addToast(
          `Fair-Play acordat lui ${targetName.split(' ')[0]}! 👏`,
          'Votul tău a fost adăugat pe profilul jucătorului.',
          'success'
        );
      }
    },
    [
      requireCloudAuthIfActive,
      activeUserId,
      matchKudos,
      supabase,
      pullSupabaseSnapshot,
      addToast,
    ]
  );

  const saveMatchFinalScore = useCallback(
    async (matchId: string, finalScore: string): Promise<boolean> => {
      if (!requireCloudAuthIfActive('a trece scorul final al meciului')) {
        return false;
      }

      const cleanScore = finalScore.trim().slice(0, 48);

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId
            ? { ...m, finalScore: cleanScore || undefined }
            : m
        ),
      }));

      if (supabase) {
        const { error } = await supabase
          .from('matches')
          .update({ final_score: cleanScore || null })
          .eq('id', matchId);

        if (error) {
          await pullSupabaseSnapshot();
          addToast(
            'Nu s-a putut salva scorul',
            error.message,
            'warning'
          );
          return false;
        }
        await pullSupabaseSnapshot();
      }

      addToast(
        cleanScore ? `Scor salvat: ${cleanScore} 🏆` : 'Scorul a fost șters',
        undefined,
        'success'
      );
      return true;
    },
    [requireCloudAuthIfActive, supabase, pullSupabaseSnapshot, addToast]
  );

  // Venue Bookings (Etapa 1 – Request-to-Book)
  const bookingsByMatchId = useMemo(() => {
    const map: Record<string, VenueBooking> = {};
    for (const b of bookings) {
      if (!b.matchId) continue;
      const existing = map[b.matchId];
      if (!existing) {
        map[b.matchId] = b;
      } else {
        const existingActive =
          existing.status === 'confirmed' || existing.status === 'pending';
        const candidateActive =
          b.status === 'confirmed' || b.status === 'pending';
        if (candidateActive && !existingActive) {
          map[b.matchId] = b;
        }
      }
    }
    return map;
  }, [bookings]);

  const openBookingModal = useCallback(
    (venueId: string, matchId?: string | null) => {
      if (!requireCloudAuthIfActive('a solicita rezervarea unui teren')) {
        return;
      }
      setBookingModalState({
        open: true,
        venueId,
        matchId: matchId ?? null,
      });
    },
    [requireCloudAuthIfActive]
  );

  const closeBookingModal = useCallback(() => {
    setBookingModalState({
      open: false,
      venueId: null,
      matchId: null,
    });
  }, []);

  const createBookingRequest = useCallback(
    async (
      input: CreateBookingRequestInput
    ): Promise<{
      ok: boolean;
      booking?: VenueBooking;
      confirmToken?: string;
      error?: string;
    }> => {
      if (!requireCloudAuthIfActive('a solicita rezervarea terenului')) {
        return { ok: false, error: 'Autentificare necesară.' };
      }

      const venue = stateRef.current.venues.find(
        (v) => v.id === input.venueId
      );
      const venueName = venue?.name || 'Bază sportivă Timișoara';
      const venueAddress = venue?.address || '';
      const cleanPhone = input.organizerPhone.trim();
      saveOrganizerPhoneLocally(cleanPhone);

      const { startTimeISO, endTimeISO } = buildBucharestSlotTimestamps(
        input.dateISO,
        input.time,
        input.durationMinutes
      );

      if (supabase) {
        const { data, error } = await supabase.rpc('create_booking_request', {
          p_venue_id: input.venueId,
          p_venue_name: venueName,
          p_venue_address: venueAddress,
          p_match_id: input.matchId ?? null,
          p_sport: input.sport,
          p_players_count: input.playersCount,
          p_start_time: startTimeISO,
          p_end_time: endTimeISO,
          p_organizer_phone: cleanPhone,
        });

        if (error || !data) {
          const msg =
            error?.message || 'Nu s-a putut înregistra cererea de rezervare.';
          addToast('Eroare la rezervare', msg, 'warning');
          return { ok: false, error: msg };
        }

        const res = data as {
          ok?: boolean;
          booking_id?: string;
          confirm_token?: string;
          status?: BookingStatus;
          start_time?: string;
          end_time?: string;
        };

        const bookingId = String(res.booking_id || '');
        const confirmToken = String(res.confirm_token || '');

        if (bookingId && confirmToken) {
          organizerSecretCacheRef.current[bookingId] = {
            organizerPhone: cleanPhone,
            confirmToken,
          };
        }

        const newBooking: VenueBooking = {
          id: bookingId,
          venueId: input.venueId,
          venueName,
          venueAddress,
          matchId: input.matchId ?? null,
          organizerId: activeUserId,
          sport: input.sport,
          playersCount: input.playersCount,
          startTimeISO: res.start_time || startTimeISO,
          endTimeISO: res.end_time || endTimeISO,
          status: res.status || 'pending',
          source: 'app',
          createdAtISO: new Date().toISOString(),
          confirmToken,
          organizerPhone: cleanPhone,
        };

        setBookings((prev) => [
          newBooking,
          ...prev.filter((b) => b.id !== bookingId),
        ]);

        await pullSupabaseSnapshot();
        addToast(
          'Cerere de rezervare creată!',
          'Trimite acum linkul de confirmare către baza sportivă.',
          'success'
        );

        return {
          ok: true,
          booking: newBooking,
          confirmToken,
        };
      }

      // Offline / local mode fallback
      const localToken = Array.from({ length: 32 }, () =>
        Math.floor(Math.random() * 16).toString(16)
      ).join('');
      const localBooking: VenueBooking = {
        id: `local-booking-${Date.now()}`,
        venueId: input.venueId,
        venueName,
        venueAddress,
        matchId: input.matchId ?? null,
        organizerId: activeUserId,
        sport: input.sport,
        playersCount: input.playersCount,
        startTimeISO,
        endTimeISO,
        status: 'pending',
        source: 'app',
        createdAtISO: new Date().toISOString(),
        confirmToken: localToken,
        organizerPhone: cleanPhone,
      };

      setBookings((prev) => {
        const next = [localBooking, ...prev];
        try {
          window.localStorage.setItem(
            'sportlytm_local_bookings_v1',
            JSON.stringify(next)
          );
        } catch {
          // ignore
        }
        return next;
      });

      addToast(
        'Cerere de rezervare pregătită!',
        'Trimite mesajul către baza sportivă.',
        'success'
      );

      return {
        ok: true,
        booking: localBooking,
        confirmToken: localToken,
      };
    },
    [
      requireCloudAuthIfActive,
      supabase,
      activeUserId,
      pullSupabaseSnapshot,
      addToast,
    ]
  );

  const fetchOrganizerBookingSecret = useCallback(
    async (
      bookingId: string
    ): Promise<{ organizerPhone: string; confirmToken: string } | null> => {
      const cached = organizerSecretCacheRef.current[bookingId];
      if (cached?.confirmToken) {
        return cached;
      }

      const localFound = bookings.find((b) => b.id === bookingId);
      if (localFound?.confirmToken && localFound?.organizerPhone) {
        return {
          organizerPhone: localFound.organizerPhone,
          confirmToken: localFound.confirmToken,
        };
      }

      if (!supabase) return null;

      const { data, error } = await supabase.rpc(
        'get_organizer_booking_secret',
        {
          p_booking_id: bookingId,
        }
      );

      if (error || !data) return null;
      const parsed = data as {
        organizer_phone?: string;
        confirm_token?: string;
      };
      if (!parsed.confirm_token) return null;

      const secret = {
        organizerPhone: String(parsed.organizer_phone || ''),
        confirmToken: String(parsed.confirm_token),
      };
      organizerSecretCacheRef.current[bookingId] = secret;
      return secret;
    },
    [bookings, supabase]
  );

  const cancelBookingRequest = useCallback(
    async (bookingId: string): Promise<boolean> => {
      if (!requireCloudAuthIfActive('a anula cererea de rezervare')) {
        return false;
      }

      if (supabase) {
        const { data, error } = await supabase.rpc('cancel_booking_request', {
          p_booking_id: bookingId,
        });
        if (error || !data || (data as { ok?: boolean }).ok === false) {
          addToast(
            'Nu s-a putut anula rezervarea',
            error?.message || 'Rezervarea este deja închisă sau expirată.',
            'warning'
          );
          return false;
        }
        await pullSupabaseSnapshot();
      } else {
        setBookings((prev) =>
          prev.map((b) =>
            b.id === bookingId ? { ...b, status: 'cancelled' } : b
          )
        );
      }

      addToast('Cererea de rezervare a fost anulată', undefined, 'info');
      return true;
    },
    [requireCloudAuthIfActive, supabase, pullSupabaseSnapshot, addToast]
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
      if (!requireCloudAuthIfActive('a edita profilul')) return;
      const uid = activeUserId;
      const current = state.users[uid];
      if (!current) return;
      const nextProfile: PlayerProfile = { ...current, ...updates };

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        users: {
          ...prev.users,
          [uid]: nextProfile,
        },
      }));

      if (supabase) {
        void (async () => {
          await supabase.from('profiles').upsert({
            id: uid,
            email: nextProfile.email || null,
            revolut_tag: normalizeRevolutTag(nextProfile.revolutTag) || null,
            name: nextProfile.name,
            age: nextProfile.age,
            neighborhood: nextProfile.neighborhood,
            avatar_color: nextProfile.avatarColor,
            avatar_url: nextProfile.avatarUrl || null,
            bio: nextProfile.bio,
            preferred_sports: nextProfile.preferredSports,
            availability: nextProfile.availability,
            vibe_tag: nextProfile.vibeTag,
            matches_played_base: nextProfile.matchesPlayedBase,
            favorite_sport: nextProfile.favoriteSport,
          });
          await pullSupabaseSnapshot();
        })();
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
    [
      requireCloudAuthIfActive,
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
      addToast,
      emitBroadcastEvent,
    ]
  );

  const uploadCurrentUserAvatar = useCallback(
    async (file: File): Promise<boolean> => {
      if (!requireCloudAuthIfActive('a încărca o poză de profil')) {
        return false;
      }

      const uid = activeUserId;
      const current = stateRef.current.users[uid];
      if (!current) return false;

      setIsUploadingAvatar(true);
      try {
        const processed = await processAvatarImageFile(file);

        let finalUrl = processed.dataUrl;
        if (supabase) {
          finalUrl = await uploadProcessedAvatarToSupabase(
            supabase,
            uid,
            processed
          );

          const { error: dbErr } = await supabase.from('profiles').upsert({
            id: uid,
            email: current.email || null,
            revolut_tag: normalizeRevolutTag(current.revolutTag) || null,
            name: current.name,
            age: current.age,
            neighborhood: current.neighborhood,
            avatar_color: current.avatarColor,
            avatar_url: finalUrl,
            bio: current.bio,
            preferred_sports: current.preferredSports,
            availability: current.availability,
            vibe_tag: current.vibeTag,
            matches_played_base: current.matchesPlayedBase,
            favorite_sport: current.favoriteSport,
            updated_at: new Date().toISOString(),
          });

          if (dbErr) {
            throw new Error(dbErr.message);
          }
        }

        mutationEpochRef.current += 1;
        setState((prev) => ({
          ...prev,
          users: {
            ...prev.users,
            [uid]: {
              ...(prev.users[uid] || current),
              avatarUrl: finalUrl,
            },
          },
        }));

        if (supabase) {
          await pullSupabaseSnapshot();
        }

        emitBroadcastEvent({
          senderTabId: TAB_INSTANCE_ID,
          actorId: uid,
          actorName: current.name,
          eventType: 'profile_update',
        });

        addToast(
          'Poză de profil actualizată! ✓',
          'Noua ta poză apare acum pe profil și în meciuri.',
          'success'
        );
        return true;
      } catch (err) {
        addToast(
          'Nu s-a putut încărca poza',
          err instanceof Error
            ? err.message
            : 'Încearcă altă imagine (JPG, PNG sau WebP).',
          'warning'
        );
        return false;
      } finally {
        setIsUploadingAvatar(false);
      }
    },
    [
      requireCloudAuthIfActive,
      activeUserId,
      supabase,
      pullSupabaseSnapshot,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const removeCurrentUserAvatar = useCallback(async (): Promise<void> => {
    if (!requireCloudAuthIfActive('a modifica poza de profil')) return;
    const uid = activeUserId;
    const current = stateRef.current.users[uid];
    if (!current || !current.avatarUrl) return;

    setIsUploadingAvatar(true);
    try {
      if (supabase) {
        await removeUserAvatarFromSupabase(supabase, uid);
        await supabase
          .from('profiles')
          .update({
            avatar_url: null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', uid);
      }

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        users: {
          ...prev.users,
          [uid]: {
            ...(prev.users[uid] || current),
            avatarUrl: undefined,
          },
        },
      }));

      if (supabase) {
        await pullSupabaseSnapshot();
      }

      emitBroadcastEvent({
        senderTabId: TAB_INSTANCE_ID,
        actorId: uid,
        actorName: current.name,
        eventType: 'profile_update',
      });

      addToast('Poza de profil a fost ștearsă', undefined, 'info');
    } catch (err) {
      addToast(
        'Nu s-a putut șterge poza',
        err instanceof Error ? err.message : undefined,
        'warning'
      );
    } finally {
      setIsUploadingAvatar(false);
    }
  }, [
    requireCloudAuthIfActive,
    activeUserId,
    supabase,
    pullSupabaseSnapshot,
    emitBroadcastEvent,
    addToast,
  ]);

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

      const uid = activeUserId;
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

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        venueReports: [
          newReport,
          ...(prev.venueReports ?? INITIAL_VENUE_REPORTS),
        ],
      }));

      if (supabase) {
        void (async () => {
          await supabase.from('venue_reports').insert({
            id: newReport.id,
            venue_id: newReport.venueId,
            user_id: newReport.userId,
            author_name: newReport.authorName,
            status_tags: newReport.statusTags,
            crowd_level: newReport.crowdLevel,
            note: newReport.note,
            created_at: newReport.createdAt,
          });
          await pullSupabaseSnapshot();
        })();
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
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const toggleMatchPaymentStatus = useCallback(
    (matchId: string) => {
      if (!requireCloudAuthIfActive('a confirma plata terenului')) return;
      const target = state.matches.find((m) => m.id === matchId);
      if (!target || target.isFree) return;

      const uid = activeUserId;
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

      mutationEpochRef.current += 1;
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
        void (async () => {
          await supabase
            .from('match_participants')
            .update({ has_paid: nextPaid })
            .match({ match_id: matchId, user_id: uid });
          await pullSupabaseSnapshot();
        })();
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
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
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

      const uid = activeUserId;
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

      mutationEpochRef.current += 1;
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
        void (async () => {
          await supabase
            .from('match_equipment')
            .update({
              claimed_by_user_id: isClaiming ? uid : null,
              claimed_by_name: isClaiming ? actorName : null,
            })
            .eq('id', itemId);
          await pullSupabaseSnapshot();
        })();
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
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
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

      const uid = activeUserId;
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

      mutationEpochRef.current += 1;
      setState((prev) => ({
        ...prev,
        matches: prev.matches.map((m) =>
          m.id === matchId
            ? { ...m, equipment: [...(m.equipment ?? []), newItem] }
            : m
        ),
      }));

      if (supabase) {
        void (async () => {
          await supabase.from('match_equipment').insert({
            id: newItem.id,
            match_id: matchId,
            label: newItem.label,
            claimed_by_user_id: null,
            claimed_by_name: null,
            created_at: newItem.createdAt,
          });
          await pullSupabaseSnapshot();
        })();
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
      activeUserId,
      state.users,
      supabase,
      pullSupabaseSnapshot,
      emitBroadcastEvent,
      addToast,
    ]
  );

  const currentUser = isCloudGuest
    ? GUEST_VISITOR_PROFILE
    : state.users[activeUserId] ??
      (isSupabaseCloudActive
        ? {
            ...GUEST_VISITOR_PROFILE,
            id: activeUserId,
            name: 'Jucător SportlyTM',
          }
        : Object.values(state.users)[0]);

  const venueReports = isSupabaseCloudActive
    ? state.venueReports ?? []
    : state.venueReports ?? INITIAL_VENUE_REPORTS;

  const unreadNotificationsCount = useMemo(
    () => (isCloudGuest ? 0 : notifications.filter((n) => !n.read).length),
    [notifications, isCloudGuest]
  );

  const value = useMemo<SportlyContextValue>(
    () => ({
      theme,
      toggleTheme,
      currentUser,
      currentUserId: activeUserId,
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
      isPasswordRecoveryMode,
      openPasswordChangeModal,
      cancelPasswordRecoveryMode,
      requestPasswordResetEmail,
      updateAccountPassword,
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
      pushCapability,
      isPushEnabled,
      isPushBusy,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPushNotification,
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
      copyPlayerProfileLink,
      focusedVenueId,
      setFocusedVenueId,
      navigateToVenueOnMap,
      prefilledVenueId,
      clearPrefilledVenue,
      startCreateMatchAtVenue,
      prefilledMatchTemplate,
      clearPrefilledMatchTemplate,
      startReorganizeMatch,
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
      hasInvitedPlayerToMatch,
      sendMatchInvite,
      kudosCountByUserId,
      hasVotedKudos,
      toggleMatchKudos,
      saveMatchFinalScore,
      bookings,
      bookingsByMatchId,
      bookingModalState,
      openBookingModal,
      closeBookingModal,
      createBookingRequest,
      fetchOrganizerBookingSecret,
      cancelBookingRequest,
      updateCurrentUserProfile,
      isUploadingAvatar,
      uploadCurrentUserAvatar,
      removeCurrentUserAvatar,
      resetDemoData,
      toasts,
      addToast,
      dismissToast,
    }),
    [
      theme,
      toggleTheme,
      currentUser,
      activeUserId,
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
      isPasswordRecoveryMode,
      openPasswordChangeModal,
      cancelPasswordRecoveryMode,
      requestPasswordResetEmail,
      updateAccountPassword,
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
      pushCapability,
      isPushEnabled,
      isPushBusy,
      enablePushNotifications,
      disablePushNotifications,
      sendTestPushNotification,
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
      copyPlayerProfileLink,
      focusedVenueId,
      navigateToVenueOnMap,
      prefilledVenueId,
      clearPrefilledVenue,
      startCreateMatchAtVenue,
      prefilledMatchTemplate,
      clearPrefilledMatchTemplate,
      startReorganizeMatch,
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
      hasInvitedPlayerToMatch,
      sendMatchInvite,
      kudosCountByUserId,
      hasVotedKudos,
      toggleMatchKudos,
      saveMatchFinalScore,
      bookings,
      bookingsByMatchId,
      bookingModalState,
      openBookingModal,
      closeBookingModal,
      createBookingRequest,
      fetchOrganizerBookingSecret,
      cancelBookingRequest,
      updateCurrentUserProfile,
      isUploadingAvatar,
      uploadCurrentUserAvatar,
      removeCurrentUserAvatar,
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
