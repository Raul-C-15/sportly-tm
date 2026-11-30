import type { Match, Venue } from '../types';
import { calculateCostPerPlayer, formatRON } from './sportConfig';

function parseMatchStartEnd(
  dateISO: string,
  time: string,
  durationMinutes = 90
): { start: Date; end: Date } {
  const [y, m, d] = dateISO.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);

  const start = new Date(
    Number.isFinite(y) ? y : new Date().getFullYear(),
    Number.isFinite(m) ? m - 1 : new Date().getMonth(),
    Number.isFinite(d) ? d : new Date().getDate(),
    Number.isFinite(hh) ? hh : 19,
    Number.isFinite(mm) ? mm : 0,
    0
  );
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  return { start, end };
}

function toCalendarCompactUTC(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function buildCalendarDescription(match: Match, venue?: Venue): string {
  const joinedCount = match.playerIds.length + match.guestFriendsCount;
  const costLine = match.isFree
    ? 'Cost teren: GRATIS (acces liber)'
    : `Cost teren: ${formatRON(match.totalCost)} total (~${formatRON(
        calculateCostPerPlayer(match.totalCost, match.totalSpots)
      )}/persoană la ${match.totalSpots}/${match.totalSpots}, momentan ${joinedCount}/${
        match.totalSpots
      })`;

  const mapsLine = venue
    ? `Google Maps: https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`
    : '';

  return [
    `SportlyTM – ${match.sport} (${match.skillLevel})`,
    `Locație: ${match.venueName} (${match.neighborhood})`,
    `Adresă: ${match.address}`,
    costLine,
    `Detalii organizator: ${match.hostNote}`,
    mapsLine,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Builds a direct Google Calendar event creation URL for a SportlyTM match.
 */
export function buildGoogleCalendarUrl(match: Match, venue?: Venue): string {
  const { start, end } = parseMatchStartEnd(match.dateISO, match.time, 90);
  const dates = `${toCalendarCompactUTC(start)}/${toCalendarCompactUTC(end)}`;
  const title = `[SportlyTM] ${match.title}`;
  const location = `${match.venueName}, ${match.address}`;
  const details = buildCalendarDescription(match, venue);

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates,
    details,
    location,
  });

  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Generates and downloads an RFC-5545 .ics calendar invite (Apple Calendar, Outlook, iOS/Android)
 * with an automatic 45-minute reminder before match kickoff.
 */
export function downloadMatchIcsFile(match: Match, venue?: Venue): void {
  const { start, end } = parseMatchStartEnd(match.dateISO, match.time, 90);
  const nowStamp = toCalendarCompactUTC(new Date());
  const dtStart = toCalendarCompactUTC(start);
  const dtEnd = toCalendarCompactUTC(end);
  const summary = escapeIcsText(`[SportlyTM] ${match.title}`);
  const location = escapeIcsText(`${match.venueName}, ${match.address}`);
  const description = escapeIcsText(buildCalendarDescription(match, venue));

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SportlyTM Timisoara//Meciuri si Terenuri//RO',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${match.id}@sportlytm.ro`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `LOCATION:${location}`,
    `DESCRIPTION:${description}`,
    ...(venue ? [`GEO:${venue.lat};${venue.lng}`] : []),
    'BEGIN:VALARM',
    'TRIGGER:-PT45M',
    'ACTION:DISPLAY',
    `DESCRIPTION:Reminder SportlyTM: ${summary} începe în 45 de minute!`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([icsLines.join('\r\n')], {
    type: 'text/calendar;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  const safeSlug = match.sport
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-');

  anchor.href = url;
  anchor.download = `sportlytm-${safeSlug}-${match.dateISO}.ics`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
