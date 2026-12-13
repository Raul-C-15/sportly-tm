import React, { useEffect, useState } from 'react';
import {
  X,
  Calendar,
  Clock,
  Phone,
  MapPin,
  Users,
  Check,
  Copy,
  MessageCircle,
  PhoneCall,
  Sparkles,
  AlertCircle,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import type { SportCategory, VenueBooking } from '../types';
import {
  buildBookingConfirmUrl,
  buildBucharestSlotTimestamps,
  buildTelUrl,
  buildWhatsAppBookingUrl,
  formatBookingSlotRo,
  formatRomanianPhoneDisplay,
  hasVenueWhatsApp,
  isValidBookingPhone,
  loadSavedOrganizerPhone,
} from '../utils/bookingHelpers';
import { getRelativeOffsetISO, SPORT_CATEGORIES } from '../utils/sportConfig';

const DURATION_OPTIONS = [
  { minutes: 60, label: '1 oră (60 min)' },
  { minutes: 90, label: '1.5 ore (90 min)' },
  { minutes: 120, label: '2 ore (120 min)' },
];

export const BookingRequestModal: React.FC = () => {
  const {
    bookingModalState,
    closeBookingModal,
    venues,
    matches,
    currentUser,
    currentUserId,
    bookingsByMatchId,
    createBookingRequest,
    fetchOrganizerBookingSecret,
    cancelBookingRequest,
    addToast,
  } = useSportly();

  const { open, venueId, matchId } = bookingModalState;
  const venue = venues.find((v) => v.id === venueId);
  const linkedMatch = matchId ? matches.find((m) => m.id === matchId) : null;
  const existingMatchBooking = matchId ? bookingsByMatchId[matchId] : undefined;

  const [sport, setSport] = useState<SportCategory>('Fotbal Sintetic');
  const [dateISO, setDateISO] = useState<string>(() => getRelativeOffsetISO(1));
  const [time, setTime] = useState<string>('19:00');
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [playersCount, setPlayersCount] = useState<number>(10);
  const [organizerPhone, setOrganizerPhone] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createdBooking, setCreatedBooking] = useState<VenueBooking | null>(
    null
  );
  const [confirmToken, setConfirmToken] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  useEffect(() => {
    if (!open || !venue) return;

    const savedPhone = loadSavedOrganizerPhone();
    setOrganizerPhone(savedPhone);
    setFormError('');
    setIsSubmitting(false);
    setCopiedLink(false);

    if (linkedMatch) {
      setSport(linkedMatch.sport);
      setDateISO(linkedMatch.dateISO);
      setTime(linkedMatch.time);
      setPlayersCount(linkedMatch.totalSpots);
    } else {
      setSport(venue.sports[0] || 'Fotbal Sintetic');
      setDateISO(getRelativeOffsetISO(1));
      setTime('19:00');
      setPlayersCount(venue.sports.includes('Tenis') || venue.sports.includes('Padel') ? 4 : 10);
    }

    if (
      existingMatchBooking &&
      (existingMatchBooking.status === 'pending' ||
        existingMatchBooking.status === 'confirmed') &&
      existingMatchBooking.organizerId === currentUserId
    ) {
      setCreatedBooking(existingMatchBooking);
      setConfirmToken(existingMatchBooking.confirmToken || '');
      void fetchOrganizerBookingSecret(existingMatchBooking.id).then(
        (secret) => {
          if (secret) {
            setConfirmToken(secret.confirmToken);
            if (secret.organizerPhone) {
              setOrganizerPhone(secret.organizerPhone);
            }
          }
        }
      );
    } else {
      setCreatedBooking(null);
      setConfirmToken('');
    }
  }, [
    open,
    venue?.id,
    linkedMatch?.id,
    existingMatchBooking?.id,
    existingMatchBooking?.status,
    currentUserId,
    fetchOrganizerBookingSecret,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBookingModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeBookingModal]);

  if (!open || !venue) return null;

  const venueHasWa = hasVenueWhatsApp(venue);
  const venueTelUrl = buildTelUrl(venue.phone);
  const venuePhoneDisplay = formatRomanianPhoneDisplay(venue.phone);

  const previewSlot = buildBucharestSlotTimestamps(
    dateISO,
    time,
    durationMinutes
  );
  const activeSlotLabel = createdBooking
    ? formatBookingSlotRo(
        createdBooking.startTimeISO,
        createdBooking.endTimeISO
      )
    : formatBookingSlotRo(previewSlot.startTimeISO, previewSlot.endTimeISO);

  const confirmUrl = confirmToken ? buildBookingConfirmUrl(confirmToken) : '';

  const whatsappUrl = buildWhatsAppBookingUrl({
    venue,
    sport: createdBooking?.sport || sport,
    slotLabel: activeSlotLabel,
    playersCount: createdBooking?.playersCount || playersCount,
    organizerName: currentUser.name,
    organizerPhone: organizerPhone || createdBooking?.organizerPhone,
    confirmToken: confirmToken || undefined,
  });

  const handleCopyConfirmLink = async () => {
    if (!confirmUrl) return;
    try {
      await navigator.clipboard.writeText(confirmUrl);
      setCopiedLink(true);
      addToast(
        'Link de confirmare copiat!',
        'Îl poți trimite direct administratorului bazei sportive.',
        'success'
      );
      window.setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      addToast('Copiază manual linkul afișat', confirmUrl, 'info');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!isValidBookingPhone(organizerPhone)) {
      setFormError(
        'Introdu un număr de telefon valid (ex: 0721 322 692) pentru ca baza să te poată contacta.'
      );
      return;
    }

    if (!dateISO || !time) {
      setFormError('Selectează data și ora de început a rezervării.');
      return;
    }

    const { startTimeISO } = buildBucharestSlotTimestamps(
      dateISO,
      time,
      durationMinutes
    );
    if (new Date(startTimeISO).getTime() <= Date.now()) {
      setFormError('Ora de început a rezervării trebuie să fie în viitor.');
      return;
    }

    setIsSubmitting(true);
    const res = await createBookingRequest({
      venueId: venue.id,
      matchId: linkedMatch?.id ?? null,
      sport,
      playersCount,
      dateISO,
      time,
      durationMinutes,
      organizerPhone,
    });
    setIsSubmitting(false);

    if (!res.ok || !res.booking) {
      setFormError(
        res.error || 'Nu am putut crea cererea de rezervare. Încearcă din nou.'
      );
      return;
    }

    setCreatedBooking(res.booking);
    if (res.confirmToken) {
      setConfirmToken(res.confirmToken);
    }
  };

  const handleCancelExisting = async () => {
    if (!createdBooking) return;
    setIsSubmitting(true);
    const ok = await cancelBookingRequest(createdBooking.id);
    setIsSubmitting(false);
    if (ok) {
      setCreatedBooking(null);
      setConfirmToken('');
      closeBookingModal();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeBookingModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-2xl p-5 sm:p-6"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold mb-1.5">
              <Sparkles className="w-3 h-3" />
              <span>
                {venue.isPartner
                  ? 'Bază parteneră · Confirmare 1-click'
                  : 'Cerere rezervare · Link confirmare 1-click'}
              </span>
            </div>
            <h2
              id="booking-modal-title"
              className="text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-snug"
            >
              Rezervă terenul la {venue.name}
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
              <MapPin className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{venue.address}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={closeBookingModal}
            aria-label="Închide"
            className="w-8 h-8 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-500 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {createdBooking ? (
          /* STEP 2: CREATED BOOKING -> SEND LINK TO VENUE */
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                  {createdBooking.status === 'confirmed'
                    ? 'Teren confirmat de bază ✓'
                    : 'Cerere pregătită (În așteptare)'}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/80 dark:bg-zinc-900/80 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300">
                  {createdBooking.sport} · {createdBooking.playersCount} jucători
                </span>
              </div>
              <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-100">
                {activeSlotLabel}
              </p>
              <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Trimite cererea către administratorul bazei. Acesta poate apăsa{' '}
                <strong>Confirmă</strong> sau{' '}
                <strong>Ocupat / Propune altă oră</strong> direct din link, fără
                cont sau parolă, iar statusul se actualizează automat pe meci!
              </p>
            </div>

            {/* Magic Link Box */}
            {confirmUrl && (
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200/80 dark:border-zinc-700/80 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    Link unic de confirmare pentru bază (1-click):
                  </span>
                  <a
                    href={confirmUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    <span>Previzualizează</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={confirmUrl}
                    aria-label="Link confirmare rezervare"
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-mono text-zinc-700 dark:text-zinc-200 select-all"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyConfirmLink()}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400 dark:text-emerald-600" />
                        <span>Copiat</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiază</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {/* Primary Contact Actions: WhatsApp (07xx) vs Landline Tel (0256...) */}
            <div className="space-y-2.5 pt-1">
              {venueHasWa && whatsappUrl ? (
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Trimite cererea pe WhatsApp la bază</span>
                </a>
              ) : null}

              {venueTelUrl && (
                <a
                  href={venueTelUrl}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-2 transition-colors ${
                    !venueHasWa
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                      : 'bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>
                    Sună la bază ({venuePhoneDisplay || venue.phone})
                  </span>
                </a>
              )}

              {!venueHasWa && (
                <p className="text-[11px] text-center text-zinc-500 dark:text-zinc-400">
                  Această bază are număr fix ({venuePhoneDisplay || 'fără WhatsApp'}).
                  Poți suna direct sau copia linkul de confirmare de mai sus.
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => void handleCancelExisting()}
                className="min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 inline-flex items-center gap-1.5 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Anulează cererea</span>
              </button>

              <button
                type="button"
                onClick={closeBookingModal}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-xs font-semibold text-zinc-800 dark:text-zinc-200 transition-colors"
              >
                Gata
              </button>
            </div>
          </div>
        ) : (
          /* STEP 1: CREATE BOOKING REQUEST FORM */
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              Generează o cerere de rezervare cu link de confirmare rapidă (1
              click, fără cont pentru administratorul bazei). La confirmare,
              cardul meciului se actualizează automat.
            </p>

            {!linkedMatch && (
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Sport
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(venue.sports.length > 0
                    ? venue.sports
                    : SPORT_CATEGORIES
                  ).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSport(sp)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                        sport === sp
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {sp}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="booking-date"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Data
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="booking-date"
                    type="date"
                    value={dateISO}
                    disabled={Boolean(linkedMatch)}
                    onChange={(e) => setDateISO(e.target.value)}
                    className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="booking-time"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Ora de start
                </label>
                <div className="relative">
                  <Clock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="booking-time"
                    type="time"
                    value={time}
                    disabled={Boolean(linkedMatch)}
                    onChange={(e) => setTime(e.target.value)}
                    className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100 disabled:opacity-70"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  Durată teren
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {DURATION_OPTIONS.map((opt) => (
                    <button
                      key={opt.minutes}
                      type="button"
                      onClick={() => setDurationMinutes(opt.minutes)}
                      className={`min-h-[38px] px-2 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                        durationMinutes === opt.minutes
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                          : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {opt.minutes} min
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="booking-players"
                  className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
                >
                  Număr jucători
                </label>
                <div className="relative">
                  <Users className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="booking-players"
                    type="number"
                    min={2}
                    max={40}
                    value={playersCount}
                    onChange={(e) =>
                      setPlayersCount(
                        Math.max(2, Math.min(40, Number(e.target.value) || 2))
                      )
                    }
                    className="w-full min-h-[38px] pl-8 pr-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs font-semibold text-zinc-900 dark:text-zinc-100"
                  />
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="booking-organizer-phone"
                className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1"
              >
                Telefonul tău (vizibil doar bazei sportive pentru confirmare)
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="booking-organizer-phone"
                  type="tel"
                  required
                  placeholder="Ex: 0721 322 692"
                  value={organizerPhone}
                  onChange={(e) => setOrganizerPhone(e.target.value)}
                  className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-sm font-medium text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1">
                Numărul nu este afișat public pe cardul meciului — îl vede doar
                administratorul bazei pe pagina de confirmare.
              </p>
            </div>

            {formError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={closeBookingModal}
                className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                Anulează
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Se generează cererea...'
                    : 'Generează cererea de rezervare'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
