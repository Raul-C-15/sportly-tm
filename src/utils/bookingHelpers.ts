import type { SportCategory, Venue } from '../types';

const LAST_ORGANIZER_PHONE_STORAGE_KEY = 'sportlytm_last_organizer_phone_v1';

export function loadSavedOrganizerPhone(): string {
  try {
    return window.localStorage.getItem(LAST_ORGANIZER_PHONE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function saveOrganizerPhoneLocally(phone: string): void {
  try {
    const cleaned = phone.trim();
    if (cleaned) {
      window.localStorage.setItem(LAST_ORGANIZER_PHONE_STORAGE_KEY, cleaned);
    }
  } catch {
    // ignore
  }
}

export function extractPhoneDigits(raw?: string | null): string {
  if (!raw) return '';
  return raw.replace(/\D/g, '');
}

export function isValidBookingPhone(raw?: string | null): boolean {
  const digits = extractPhoneDigits(raw);
  return digits.length >= 10 && digits.length <= 15;
}

/**
 * Formats a Romanian phone number (+40721322692 or 0256454716) into a readable display string:
 * e.g. "0721 322 692" or "0256 454 716".
 */
export function formatRomanianPhoneDisplay(raw?: string | null): string {
  if (!raw) return '';
  const digits = extractPhoneDigits(raw);
  const local =
    digits.length === 11 && digits.startsWith('40')
      ? `0${digits.slice(2)}`
      : digits.length === 13 && digits.startsWith('0040')
      ? `0${digits.slice(4)}`
      : digits;

  if (local.length === 10 && local.startsWith('0')) {
    return `${local.slice(0, 4)} ${local.slice(4, 7)} ${local.slice(7)}`;
  }
  return raw.trim();
}

/**
 * Builds a clean `tel:` link. Returns null if no valid phone exists.
 */
export function buildTelUrl(rawPhone?: string | null): string | null {
  if (!rawPhone) return null;
  const digits = extractPhoneDigits(rawPhone);
  if (digits.length < 10) return null;

  if (digits.length === 10 && digits.startsWith('0')) {
    return `tel:+4${digits}`;
  }
  if (digits.startsWith('40') && digits.length === 11) {
    return `tel:+${digits}`;
  }
  return `tel:+${digits}`;
}

/**
 * Strictly returns true ONLY if the venue has a mobile WhatsApp number configured.
 * Landlines (e.g. 0256...) do NOT have `venue.whatsapp` and will return false.
 */
export function hasVenueWhatsApp(venue?: Pick<Venue, 'whatsapp'> | null): boolean {
  if (!venue?.whatsapp) return false;
  const digits = extractPhoneDigits(venue.whatsapp);
  return digits.length >= 10 && !digits.startsWith('402') && !digits.startsWith('02');
}

export function buildBookingConfirmUrl(token: string): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://sportly-tm.vercel.app';
  return `${origin}/confirm/${encodeURIComponent(token.trim())}`;
}

/**
 * Builds the WhatsApp URL (`https://wa.me/407...`) with a prefilled booking message.
 * Strictly returns `null` if the venue does NOT have a WhatsApp mobile number (e.g. 0256 landlines).
 */
export function buildWhatsAppBookingUrl(params: {
  venue?: Pick<Venue, 'name' | 'whatsapp'> | null;
  sport: SportCategory | string;
  slotLabel: string;
  playersCount: number;
  organizerName: string;
  organizerPhone?: string;
  confirmToken?: string;
}): string | null {
  const { venue } = params;
  if (!hasVenueWhatsApp(venue) || !venue?.whatsapp) {
    return null;
  }

  const waDigits = extractPhoneDigits(venue.whatsapp);
  const confirmUrl = params.confirmToken
    ? buildBookingConfirmUrl(params.confirmToken)
    : null;

  const lines: string[] = [
    `Salut! Am dori să rezervăm terenul la *${venue.name}* prin SportlyTM:`,
    `• Sport: *${params.sport}* (${params.playersCount} jucători)`,
    `• Data & ora: *${params.slotLabel}*`,
    `• Organizator: ${params.organizerName}${
      params.organizerPhone
        ? ` (${formatRomanianPhoneDisplay(params.organizerPhone)})`
        : ''
    }`,
  ];

  if (confirmUrl) {
    lines.push(
      '',
      'Puteți confirma sau propune altă oră dintr-un singur click (fără cont):',
      confirmUrl
    );
  } else {
    lines.push('', 'Ne puteți confirma dacă este liber? Mulțumim!');
  }

  return `https://wa.me/${waDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Converts a local Romania date (`YYYY-MM-DD`) and time (`HH:MM`) + duration (in minutes)
 * into accurate ISO-8601 `timestamptz` strings in the `Europe/Bucharest` timezone.
 */
export function buildBucharestSlotTimestamps(
  dateISO: string,
  time: string,
  durationMinutes = 60
): { startTimeISO: string; endTimeISO: string; endTimeHHMM: string } {
  const [yStr, mStr, dStr] = dateISO.split('-');
  const [hhStr, mmStr] = time.split(':');
  const year = Number(yStr) || new Date().getFullYear();
  const month = Number(mStr) || 1;
  const day = Number(dStr) || 1;
  const hour = Number(hhStr) || 19;
  const minute = Number(mmStr) || 0;

  // Determine Europe/Bucharest UTC offset (+02:00 EET or +03:00 EEST) at that date
  const probeUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  let offsetHours = 2;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Bucharest',
      timeZoneName: 'shortOffset',
    }).formatToParts(probeUtc);
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || '';
    const match = tzPart.match(/GMT([+-]\d{1,2})/i);
    if (match) {
      offsetHours = Number(match[1]);
    }
  } catch {
    offsetHours = 2;
  }

  const startUtcMs =
    Date.UTC(year, month - 1, day, hour, minute, 0) -
    offsetHours * 3600 * 1000;
  const safeDuration = Math.max(30, Math.min(240, durationMinutes));
  const endUtcMs = startUtcMs + safeDuration * 60 * 1000;

  const totalEndMinutes = hour * 60 + minute + safeDuration;
  const endHH = String(Math.floor(totalEndMinutes / 60) % 24).padStart(2, '0');
  const endMM = String(totalEndMinutes % 60).padStart(2, '0');

  return {
    startTimeISO: new Date(startUtcMs).toISOString(),
    endTimeISO: new Date(endUtcMs).toISOString(),
    endTimeHHMM: `${endHH}:${endMM}`,
  };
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

const RO_MONTHS = [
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

/**
 * Formats start & end ISO timestamps in Europe/Bucharest into a clean Romanian slot label:
 * e.g. "Joi, 17 Dec · 19:00 – 20:00"
 */
export function formatBookingSlotRo(
  startTimeISO?: string | null,
  endTimeISO?: string | null
): string {
  if (!startTimeISO) return '';
  const start = new Date(startTimeISO);
  if (Number.isNaN(start.getTime())) return '';

  try {
    const startParts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Bucharest',
      weekday: 'short',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(start);

    const getPart = (parts: Intl.DateTimeFormatPart[], type: string) =>
      parts.find((p) => p.type === type)?.value || '';

    const dayNum = Number(getPart(startParts, 'day'));
    const monthIdx = Math.max(0, Number(getPart(startParts, 'month')) - 1);
    const startHH = getPart(startParts, 'hour');
    const startMM = getPart(startParts, 'minute');

    const bucharestDate = new Date(
      Number(getPart(startParts, 'year')),
      monthIdx,
      dayNum
    );
    const weekdayRo = RO_WEEKDAYS[bucharestDate.getDay()] || '';
    const monthRo = RO_MONTHS[monthIdx] || '';

    let endClock = '';
    if (endTimeISO) {
      const end = new Date(endTimeISO);
      if (!Number.isNaN(end.getTime())) {
        const endParts = new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Europe/Bucharest',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }).formatToParts(end);
        endClock = ` – ${getPart(endParts, 'hour')}:${getPart(endParts, 'minute')}`;
      }
    }

    return `${weekdayRo}, ${dayNum} ${monthRo} · ${startHH}:${startMM}${endClock}`;
  } catch {
    return start.toLocaleString('ro-RO');
  }
}
