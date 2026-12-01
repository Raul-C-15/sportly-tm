import {
  Trophy,
  Dribbble,
  Layers,
  CircleDot,
  Target,
  Footprints,
  Bike,
  Dumbbell,
  type LucideIcon,
} from 'lucide-react';
import type { AvatarColor, SkillLevel, SportCategory } from '../types';

export const SPORT_CATEGORIES: SportCategory[] = [
  'Fotbal Sintetic',
  'Baschet',
  'Padel',
  'Tenis',
  'Ping Pong',
  'Alergat',
  'Bicicletă',
  'Volei & Fitness',
];

export const SKILL_LEVELS: SkillLevel[] = [
  'Relaxat / Începător',
  'Intermediar',
  'Competitiv',
];

export const NEIGHBORHOOD_COORDS: Record<string, { lat: number; lng: number }> =
  {
    'Complex Studențesc': { lat: 45.7482, lng: 21.2385 },
    'Centru / Cetate': { lat: 45.7537, lng: 21.2257 },
    'Zona Stadion / Podeanu': { lat: 45.7421, lng: 21.2485 },
    'Zona Bega / Parcul Rozelor': { lat: 45.75, lng: 21.2319 },
    'Elisabetin / Doina': { lat: 45.7439, lng: 21.2231 },
    Circumvalațiunii: { lat: 45.7615, lng: 21.2178 },
    'Calea Lipovei': { lat: 45.7745, lng: 21.2425 },
    'Pădurea Verde': { lat: 45.7755, lng: 21.2665 },
    'Calea Girocului': { lat: 45.7315, lng: 21.2345 },
    Soarelui: { lat: 45.7345, lng: 21.2445 },
    'Fabric / Electrica': { lat: 45.7645, lng: 21.2515 },
    'Ghirodei / Plopi': { lat: 45.7565, lng: 21.2615 },
    'Buziașului / Ciarda Roșie': { lat: 45.7315, lng: 21.2615 },
    'Calea Șagului': { lat: 45.7335, lng: 21.2065 },
    'Calea Aradului': { lat: 45.7745, lng: 21.2235 },
    Iosefin: { lat: 45.745, lng: 21.2045 },
    'Mehala / Ronaț': { lat: 45.7638, lng: 21.192 },
    Freidorf: { lat: 45.7295, lng: 21.1785 },
    Dumbrăvița: { lat: 45.7935, lng: 21.2355 },
    'Giroc / Chișoda': { lat: 45.7125, lng: 21.228 },
    Ghiroda: { lat: 45.7635, lng: 21.298 },
  };

export const TIMISOARA_NEIGHBORHOODS: string[] =
  Object.keys(NEIGHBORHOOD_COORDS);

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function detectNearestNeighborhood(lat: number, lng: number): string {
  let closest = 'Centru / Cetate';
  let minDist = Infinity;

  for (const [zone, coords] of Object.entries(NEIGHBORHOOD_COORDS)) {
    const dist = haversineMeters(lat, lng, coords.lat, coords.lng);
    if (dist < minDist) {
      minDist = dist;
      closest = zone;
    }
  }
  return closest;
}

export interface SportMeta {
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  iconColor: string;
  defaultSpots: number;
  defaultAlreadyIn: number;
}

export const SPORT_CONFIG: Record<SportCategory, SportMeta> = {
  'Fotbal Sintetic': {
    label: 'Fotbal Sintetic',
    shortLabel: 'Fotbal',
    icon: Trophy,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-emerald-600 dark:text-emerald-400',
    defaultSpots: 10,
    defaultAlreadyIn: 8,
  },
  Baschet: {
    label: 'Baschet',
    shortLabel: 'Baschet',
    icon: Dribbble,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-amber-600 dark:text-amber-400',
    defaultSpots: 6,
    defaultAlreadyIn: 4,
  },
  Padel: {
    label: 'Padel',
    shortLabel: 'Padel',
    icon: Layers,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-lime-600 dark:text-lime-400',
    defaultSpots: 4,
    defaultAlreadyIn: 3,
  },
  Tenis: {
    label: 'Tenis',
    shortLabel: 'Tenis',
    icon: CircleDot,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-teal-600 dark:text-teal-400',
    defaultSpots: 4,
    defaultAlreadyIn: 2,
  },
  'Ping Pong': {
    label: 'Ping Pong',
    shortLabel: 'Ping Pong',
    icon: Target,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-rose-600 dark:text-rose-400',
    defaultSpots: 4,
    defaultAlreadyIn: 2,
  },
  Alergat: {
    label: 'Alergat',
    shortLabel: 'Alergat',
    icon: Footprints,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-sky-600 dark:text-sky-400',
    defaultSpots: 10,
    defaultAlreadyIn: 4,
  },
  Bicicletă: {
    label: 'Bicicletă',
    shortLabel: 'Bicicletă',
    icon: Bike,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-indigo-600 dark:text-indigo-400',
    defaultSpots: 8,
    defaultAlreadyIn: 3,
  },
  'Volei & Fitness': {
    label: 'Volei & Fitness',
    shortLabel: 'Volei & Fit',
    icon: Dumbbell,
    badgeBg: 'bg-zinc-100 dark:bg-zinc-800/90',
    badgeText: 'text-zinc-800 dark:text-zinc-200',
    badgeBorder: 'border-zinc-200/80 dark:border-zinc-700',
    iconColor: 'text-violet-600 dark:text-violet-400',
    defaultSpots: 8,
    defaultAlreadyIn: 4,
  },
};

export function getSportIcon(
  sport: SportCategory,
  _subLabel?: string
): LucideIcon {
  return (SPORT_CONFIG[sport] ?? SPORT_CONFIG['Fotbal Sintetic']).icon;
}

/**
 * Compact 16x16 inline SVG glyph for 34x34 Leaflet pins so every sport category
 * is visually distinct on the Timisoara map with zero external image assets.
 */
export function getPinSvgGlyph(
  sport: SportCategory | undefined,
  strokeColor: string
): string {
  switch (sport) {
    case 'Fotbal Sintetic':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="12 8 15.5 10.5 14 14.5 10 14.5 8.5 10.5"/></svg>`;
    case 'Baschet':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M6.5 5.5c3 3.5 3 9.5 0 13M17.5 5.5c-3 3.5-3 9.5 0 13"/></svg>`;
    case 'Padel':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="11" cy="10" rx="6.5" ry="7"/><path d="M15.8 15.2 20 20"/><circle cx="9.5" cy="9" r="0.8" fill="${strokeColor}"/><circle cx="12.5" cy="9" r="0.8" fill="${strokeColor}"/><circle cx="11" cy="11.8" r="0.8" fill="${strokeColor}"/></svg>`;
    case 'Tenis':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.2 15.2 20.5 20.5"/></svg>`;
    case 'Ping Pong':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6.5"/><path d="M14.8 14.8 19.5 19.5"/><circle cx="18.5" cy="6.5" r="2"/></svg>`;
    case 'Alergat':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="14.5" cy="5.5" r="2"/><path d="M7 21l3-6 2.5 2v4M9.5 11l3.5-2 3 2.5 2.5-.5M6 12.5l3.5-1.5 2.5 4"/></svg>`;
    case 'Bicicletă':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="16.5" r="3.5"/><circle cx="17.5" cy="16.5" r="3.5"/><path d="M6.5 16.5 10.5 9h4l3 7.5M10.5 9l2.5 7.5"/></svg>`;
    case 'Volei & Fitness':
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>`;
    default:
      return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="${strokeColor}" stroke-width="2.4" stroke-linecap="round"><circle cx="12" cy="12" r="5"/></svg>`;
  }
}

export const SKILL_STYLE: Record<
  SkillLevel,
  { bg: string; text: string; border: string; dot: string; description: string }
> = {
  'Relaxat / Începător': {
    bg: 'bg-zinc-100 dark:bg-zinc-800/80',
    text: 'text-zinc-700 dark:text-zinc-300',
    border: 'border-zinc-200/80 dark:border-zinc-700',
    dot: 'bg-emerald-500',
    description: 'Joc amical de mișcare, zero presiune, toți sunt bineveniți.',
  },
  Intermediar: {
    bg: 'bg-zinc-100 dark:bg-zinc-800/80',
    text: 'text-zinc-700 dark:text-zinc-300',
    border: 'border-zinc-200/80 dark:border-zinc-700',
    dot: 'bg-sky-500',
    description: 'Ritm constant, cunoști regulile și faci mișcare regulat.',
  },
  Competitiv: {
    bg: 'bg-zinc-100 dark:bg-zinc-800/80',
    text: 'text-zinc-700 dark:text-zinc-300',
    border: 'border-zinc-200/80 dark:border-zinc-700',
    dot: 'bg-amber-500',
    description: 'Intensitate ridicată, ritm alert și experiență pe teren.',
  },
};

export const AVATAR_PALETTE: Record<
  AvatarColor,
  { bg: string; text: string; ring: string; label: string }
> = {
  emerald: {
    bg: 'bg-emerald-600',
    text: 'text-white',
    ring: 'ring-emerald-200',
    label: 'Smarald',
  },
  teal: {
    bg: 'bg-teal-600',
    text: 'text-white',
    ring: 'ring-teal-200',
    label: 'Turcoaz',
  },
  lime: {
    bg: 'bg-lime-600',
    text: 'text-white',
    ring: 'ring-lime-200',
    label: 'Lime Sport',
  },
  amber: {
    bg: 'bg-amber-500',
    text: 'text-white',
    ring: 'ring-amber-200',
    label: 'Chihlimbar',
  },
  sky: {
    bg: 'bg-sky-600',
    text: 'text-white',
    ring: 'ring-sky-200',
    label: 'Azuriu',
  },
  indigo: {
    bg: 'bg-indigo-600',
    text: 'text-white',
    ring: 'ring-indigo-200',
    label: 'Indigo',
  },
  rose: {
    bg: 'bg-rose-600',
    text: 'text-white',
    ring: 'ring-rose-200',
    label: 'Coral',
  },
  violet: {
    bg: 'bg-violet-600',
    text: 'text-white',
    ring: 'ring-violet-200',
    label: 'Violet',
  },
};

export function getInitials(fullName: string): string {
  const cleaned = fullName.trim();
  if (!cleaned) return 'TM';
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function formatRON(amount: number): string {
  const rounded = Math.round(amount * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded} RON`;
  }
  return `${rounded.toFixed(1).replace('.', ',')} RON`;
}

export function calculateCostPerPlayer(
  totalCost: number,
  playerCount: number
): number {
  if (totalCost <= 0 || playerCount <= 0) return 0;
  return Math.round((totalCost / playerCount) * 10) / 10;
}

const RO_WEEKDAYS = [
  'Duminică',
  'Luni',
  'Marți',
  'Miercuri',
  'Joi',
  'Vineri',
  'Sâmbătă',
];

const RO_MONTHS_SHORT = [
  'Ian',
  'Feb',
  'Mar',
  'Apr',
  'Mai',
  'Iun',
  'Iul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function toLocalDateISO(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getRelativeOffsetISO(daysFromToday: number): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + daysFromToday);
  return toLocalDateISO(d);
}

/**
 * Advances a match's dateISO by 7-day increments until it lands on the next
 * future occurrence of that same weekday (ideal for weekly recurring games).
 */
export function getNextRecurringDateISO(dateISO: string): string {
  const parts = dateISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return getRelativeOffsetISO(7);
  }
  const d = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0, 0);
  const todayISO = getRelativeOffsetISO(0);
  let safety = 0;
  do {
    d.setDate(d.getDate() + 7);
    safety += 1;
  } while (toLocalDateISO(d) <= todayISO && safety < 104);

  return toLocalDateISO(d);
}

/**
 * Parses YYYY-MM-DD + HH:mm into a local timestamp (milliseconds).
 */
export function getMatchStartTimestamp(dateISO: string, time: string): number {
  const dateParts = dateISO.split('-').map(Number);
  const timeParts = (time || '00:00').split(':').map(Number);
  if (
    dateParts.length === 3 &&
    !dateParts.some(Number.isNaN) &&
    timeParts.length >= 2 &&
    !Number.isNaN(timeParts[0]) &&
    !Number.isNaN(timeParts[1])
  ) {
    return new Date(
      dateParts[0],
      dateParts[1] - 1,
      dateParts[2],
      timeParts[0],
      timeParts[1],
      0,
      0
    ).getTime();
  }
  const fallback = Date.parse(`${dateISO}T${time || '00:00'}:00`);
  return Number.isNaN(fallback) ? 0 : fallback;
}

export const MATCH_ACTIVE_DURATION_MS = 60 * 60 * 1000;

export function isMatchPast(
  match: { dateISO: string; time: string },
  nowMs: number = Date.now()
): boolean {
  const startMs = getMatchStartTimestamp(match.dateISO, match.time);
  if (!startMs) return false;
  return nowMs >= startMs + MATCH_ACTIVE_DURATION_MS;
}

export function isMatchInProgress(
  match: { dateISO: string; time: string },
  nowMs: number = Date.now()
): boolean {
  const startMs = getMatchStartTimestamp(match.dateISO, match.time);
  if (!startMs) return false;
  return nowMs >= startMs && nowMs < startMs + MATCH_ACTIVE_DURATION_MS;
}

export function formatMatchDateTime(
  dateISO: string,
  time: string,
  displayDayHint?: string
): string {
  const todayISO = getRelativeOffsetISO(0);
  const tomorrowISO = getRelativeOffsetISO(1);

  if (dateISO === todayISO) {
    return `Azi, ${time}`;
  }
  if (dateISO === tomorrowISO) {
    return `Mâine, ${time}`;
  }
  if (displayDayHint) {
    return `${displayDayHint}, ${time}`;
  }

  const parts = dateISO.split('-').map(Number);
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    const dateObj = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
    const weekday = RO_WEEKDAYS[dateObj.getDay()];
    const dayNum = dateObj.getDate();
    const monthShort = RO_MONTHS_SHORT[dateObj.getMonth()];
    return `${weekday}, ${dayNum} ${monthShort} • ${time}`;
  }

  return `${dateISO}, ${time}`;
}

export function formatDistanceMeters(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 950) {
    return `${Math.max(20, Math.round(meters / 10) * 10)} m`;
  }
  const km = meters / 1000;
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function formatRelativeMessageTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'Chiar acum';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `acum ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return diffHours === 1 ? 'acum o oră' : `acum ${diffHours} ore`;
  }
  const d = new Date(timestamp);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getDate()} ${RO_MONTHS_SHORT[d.getMonth()]}, ${hh}:${mm}`;
}

export const SPORT_EQUIPMENT_PRESETS: Record<SportCategory, string[]> = {
  'Fotbal Sintetic': [
    'Minge fotbal mărimea 5',
    'Set veste departajare',
    'Pompă de minge cu ac',
    'Mănuși portar',
  ],
  Baschet: ['Minge baschet outdoor', 'Pompă cu ac', 'Veste departajare'],
  Padel: ['Tub mingi Padel presurizate', 'Paletă extra de împrumut'],
  Tenis: ['Cutie mingi tenis noi', 'Rachetă de rezervă'],
  'Ping Pong': ['Palete ping pong (2–4 buc.)', 'Cutie mingi 3 stele'],
  Alergat: ['Apă / hidratare', 'Lumină frontală / vestă reflectorizantă'],
  Bicicletă: [
    'Lumini față + spate obligatorii',
    'Pompă mini & cameră de rezervă',
    'Cască ciclism',
  ],
  'Volei & Fitness': [
    'Minge volei / beach volley',
    'Benzi elastice calisthenics',
    'Magneziu lichid / chingi',
  ],
};

export const VENUE_COMMUNITY_STATUS_TAGS: string[] = [
  'Gazon / suprafață excelentă',
  'Plasă / porți intacte',
  'Panou & inel intact',
  'Fileu metalic intact',
  'Nocturnă aprinsă până la 22:00',
  'Iluminat până la 23:00',
  'Suprafață uscată & curată',
  'Ocupat des seara',
  'Cișmea apă funcțională',
  'Închiriere palete la recepție',
];

export function normalizeRevolutTag(raw?: string): string {
  if (!raw) return '';
  let cleaned = raw.trim();
  cleaned = cleaned.replace(/^https?:\/\/(www\.)?revolut\.me\//i, '');
  cleaned = cleaned.replace(/^@+/, '');
  cleaned = cleaned.split(/[/?#\s]/)[0] || '';
  return cleaned;
}

export function buildRevolutPayUrl(rawTag?: string): string | null {
  const tag = normalizeRevolutTag(rawTag);
  if (!tag) return null;
  return `https://revolut.me/${encodeURIComponent(tag)}`;
}
