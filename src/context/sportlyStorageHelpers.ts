import {
  buildInitialState,
  CURRENT_USER_ID,
  INITIAL_ALL_VENUES,
  INITIAL_VENUE_REPORTS,
  STATE_VERSION,
  STORAGE_KEY,
} from '../data/mockData';
import { resolveSupabaseConfig } from '../lib/supabaseClient';
import type {
  ActiveTab,
  AppNotification,
  Match,
  PlayerProfile,
  SportlyPersistedState,
  Venue,
  VenueStatusReport,
} from '../types';
import {
  loadSavedAllVenues,
  purgeLegacyStorageKeys,
} from '../utils/overpassService';

export const TIMISOARA_CITY_CENTER = { lat: 45.7537, lng: 21.2257 };
export const TAB_USER_SESSION_KEY = 'sportlytm_tab_user_id_v1';
export const WELCOME_DISMISSED_SESSION_KEY = 'sportlytm_welcome_dismissed_v1';
export const THEME_STORAGE_KEY = 'sportlytm_theme_v1';
export const NOTIFICATIONS_STORAGE_PREFIX = 'sportlytm_notifs_v1_';
export const REALTIME_CHANNEL_NAME = 'sportlytm_realtime_v1';

export function getInitialTheme(): 'light' | 'dark' {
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

export const GUEST_VISITOR_PROFILE: PlayerProfile = {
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

export const TAB_INSTANCE_ID = `tab-${Date.now()}-${Math.random()
  .toString(36)
  .slice(2, 7)}`;

export function getTabSessionUserId(
  users: Record<string, PlayerProfile>
): string {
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

export function loadNotificationsForUser(userId: string): AppNotification[] {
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

export function saveNotificationsForUser(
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

export function loadPersistedState(): SportlyPersistedState {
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
          const realReports: VenueStatusReport[] = Array.isArray(
            parsed.venueReports
          )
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

export function getInitialTabFromUrl(): ActiveTab {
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

export function getInitialPlayerIdFromUrl(): string | null {
  try {
    const id = new URLSearchParams(window.location.search).get('player');
    return id && id.trim().length > 0 ? id.trim() : null;
  } catch {
    return null;
  }
}

export function syncPlayerUrlParam(playerId: string | null): void {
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

export function getInitialMatchIdFromUrl(matches: Match[]): string | null {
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

export function syncMatchUrlParam(matchId: string | null): void {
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
