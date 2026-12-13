import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  Clock,
  MapPin,
  Users,
  PhoneCall,
  Calendar,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Lock,
} from 'lucide-react';
import { getSupabaseClient } from '../lib/supabaseClient';
import type { BookingStatus, BookingTokenDetails, SportCategory, VenueBooking } from '../types';
import {
  buildTelUrl,
  formatBookingSlotRo,
  formatRomanianPhoneDisplay,
} from '../utils/bookingHelpers';

interface BookingConfirmPageProps {
  token: string;
}

export const BookingConfirmPage: React.FC<BookingConfirmPageProps> = ({
  token,
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [details, setDetails] = useState<BookingTokenDetails | null>(null);
  const [proposedNote, setProposedNote] = useState<string>('');
  const [submittingDecision, setSubmittingDecision] = useState<
    'confirmed' | 'rejected' | null
  >(null);
  const [actionFeedback, setActionFeedback] = useState<string>('');
  const [actionError, setActionError] = useState<string>('');

  const fetchDetails = useCallback(async () => {
    setLoading(true);
    setActionError('');
    const supabase = getSupabaseClient();

    if (supabase) {
      const { data, error } = await supabase.rpc('get_booking_by_token', {
        p_token: token,
      });

      if (!error && data) {
        const raw = data as Record<string, unknown>;
        if (raw.found === true) {
          const parsed: BookingTokenDetails = {
            found: true,
            bookingId: String(raw.booking_id || ''),
            venueId: String(raw.venue_id || ''),
            venueName: String(raw.venue_name || 'Bază sportivă Timișoara'),
            venueAddress: String(raw.venue_address || ''),
            matchId: raw.match_id ? String(raw.match_id) : null,
            matchTitle: raw.match_title ? String(raw.match_title) : null,
            sport: (raw.sport as SportCategory) || 'Fotbal Sintetic',
            playersCount: Number(raw.players_count) || 10,
            totalSpots: Number(raw.total_spots) || 10,
            startTimeISO: String(raw.start_time || ''),
            endTimeISO: String(raw.end_time || ''),
            status: (raw.status as BookingStatus) || 'pending',
            proposedNote: raw.proposed_note ? String(raw.proposed_note) : null,
            respondedAtISO: raw.responded_at ? String(raw.responded_at) : null,
            createdAtISO: raw.created_at ? String(raw.created_at) : undefined,
            organizerName: String(raw.organizer_name || 'Organizator SportlyTM'),
            organizerPhone: String(raw.organizer_phone || ''),
            isExpired: Boolean(raw.is_expired),
            isReadonly: Boolean(raw.is_readonly),
          };
          setDetails(parsed);
          if (parsed.proposedNote) {
            setProposedNote(parsed.proposedNote);
          }
          setLoading(false);
          return;
        }
      }
    }

    // Check local fallback storage (offline/demo)
    try {
      const rawLocal = window.localStorage.getItem('sportlytm_local_bookings_v1');
      if (rawLocal) {
        const list = JSON.parse(rawLocal) as VenueBooking[];
        const foundLocal = list.find((b) => b.confirmToken === token);
        if (foundLocal) {
          const expired =
            new Date(foundLocal.startTimeISO).getTime() <= Date.now();
          const readonly = foundLocal.status !== 'pending' || expired;
          setDetails({
            found: true,
            bookingId: foundLocal.id,
            venueId: foundLocal.venueId,
            venueName: foundLocal.venueName,
            venueAddress: foundLocal.venueAddress,
            matchId: foundLocal.matchId,
            sport: foundLocal.sport,
            playersCount: foundLocal.playersCount,
            totalSpots: foundLocal.playersCount,
            startTimeISO: foundLocal.startTimeISO,
            endTimeISO: foundLocal.endTimeISO,
            status: foundLocal.status,
            proposedNote: foundLocal.proposedNote,
            respondedAtISO: foundLocal.respondedAtISO,
            createdAtISO: foundLocal.createdAtISO,
            organizerName: 'Organizator SportlyTM',
            organizerPhone: foundLocal.organizerPhone || '',
            isExpired: expired,
            isReadonly: readonly,
          });
          setLoading(false);
          return;
        }
      }
    } catch {
      // ignore
    }

    setDetails({ found: false });
    setLoading(false);
  }, [token]);

  useEffect(() => {
    void fetchDetails();
  }, [fetchDetails]);

  const handleDecision = async (decision: 'confirmed' | 'rejected') => {
    if (!details || !details.found || details.isReadonly) return;
    setSubmittingDecision(decision);
    setActionError('');
    setActionFeedback('');

    const cleanNote = proposedNote.trim().slice(0, 280);
    const supabase = getSupabaseClient();

    if (supabase) {
      const { data, error } = await supabase.rpc('respond_booking_by_token', {
        p_token: token,
        p_decision: decision,
        p_proposed_note: cleanNote || null,
      });

      setSubmittingDecision(null);

      if (error || !data) {
        setActionError(
          error?.message ||
            'Nu s-a putut salva răspunsul. Reîncarcă pagina și încearcă din nou.'
        );
        return;
      }

      const res = data as {
        ok?: boolean;
        reason?: string;
        status?: BookingStatus;
        proposed_note?: string | null;
        responded_at?: string | null;
      };

      if (res.ok === false) {
        if (res.reason === 'already_decided') {
          setActionError(
            'Această cerere a primit deja un răspuns și este blocată (read-only).'
          );
        } else if (res.reason === 'expired') {
          setActionError(
            'Ora de început a rezervării a trecut. Cererea nu mai poate fi modificată.'
          );
        } else {
          setActionError('Cererea nu mai poate fi modificată.');
        }
        await fetchDetails();
        return;
      }

      setDetails((prev) =>
        prev
          ? {
              ...prev,
              status: res.status || decision,
              proposedNote:
                res.proposed_note !== undefined
                  ? res.proposed_note
                  : cleanNote || null,
              respondedAtISO: res.responded_at || new Date().toISOString(),
              isReadonly: true,
            }
          : prev
      );
      setActionFeedback(
        decision === 'confirmed'
          ? 'Rezervarea a fost confirmată! Organizatorul și jucătorii au fost notificați automat.'
          : 'Răspunsul a fost trimis organizatorului.'
      );
      return;
    }

    // Local fallback update
    try {
      const rawLocal = window.localStorage.getItem('sportlytm_local_bookings_v1');
      if (rawLocal) {
        const list = JSON.parse(rawLocal) as VenueBooking[];
        const updated = list.map((b) =>
          b.confirmToken === token
            ? {
                ...b,
                status: decision,
                proposedNote: cleanNote || null,
                respondedAtISO: new Date().toISOString(),
              }
            : b
        );
        window.localStorage.setItem(
          'sportlytm_local_bookings_v1',
          JSON.stringify(updated)
        );
      }
    } catch {
      // ignore
    }

    setSubmittingDecision(null);
    setDetails((prev) =>
      prev
        ? {
            ...prev,
            status: decision,
            proposedNote: cleanNote || null,
            respondedAtISO: new Date().toISOString(),
            isReadonly: true,
          }
        : prev
    );
    setActionFeedback(
      decision === 'confirmed'
        ? 'Rezervarea a fost confirmată!'
        : 'Răspunsul a fost salvat.'
    );
  };

  const slotLabel = formatBookingSlotRo(
    details?.startTimeISO,
    details?.endTimeISO
  );
  const organizerTelUrl = buildTelUrl(details?.organizerPhone);
  const organizerPhoneFormatted = formatRomanianPhoneDisplay(
    details?.organizerPhone
  );

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col justify-between px-4 py-6 sm:py-12">
      <div className="max-w-lg w-full mx-auto space-y-5">
        {/* Top Minimalist Header */}
        <div className="flex items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-2.5 group focus:outline-none"
          >
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white font-extrabold text-sm flex items-center justify-center shadow-sm">
              S
            </div>
            <div>
              <span className="block text-sm font-extrabold tracking-tight text-zinc-900 dark:text-zinc-100">
                SportlyTM
              </span>
              <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                Confirmare rapidă bază sportivă
              </span>
            </div>
          </a>

          <a
            href="/"
            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:border-zinc-300 inline-flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Aplicație</span>
          </a>
        </div>

        {/* Main Card */}
        <div className="bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200/90 dark:border-zinc-800 shadow-sport p-5 sm:p-7 space-y-5">
          {loading ? (
            <div className="py-12 text-center space-y-2">
              <div className="w-8 h-8 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Se încarcă detaliile cererii de rezervare...
              </p>
            </div>
          ) : !details || !details.found ? (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" />
              </div>
              <h1 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100">
                Link de confirmare invalid sau inexistent
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto">
                Acest link nu corespunde unei cereri active pe SportlyTM.
                Verifică dacă linkul a fost copiat complet din mesaj.
              </p>
              <div className="pt-2">
                <a
                  href="/"
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Deschide SportlyTM Timișoara</span>
                </a>
              </div>
            </div>
          ) : (
            <>
              {/* Status Banner */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 text-xs font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Cerere rezervare teren · Fără cont</span>
                </span>

                {details.status === 'confirmed' ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmată ✓</span>
                  </span>
                ) : details.status === 'rejected' ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Ocupat / Altă oră</span>
                  </span>
                ) : details.status === 'cancelled' ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-bold">
                    <span>Anulată de organizator</span>
                  </span>
                ) : details.isExpired ? (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-bold">
                    <Clock className="w-3.5 h-3.5" />
                    <span>Expirată</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">
                    <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                    <span>Așteaptă confirmarea</span>
                  </span>
                )}
              </div>

              {/* Venue Title & Address */}
              <div>
                <h1 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100 leading-snug">
                  {details.venueName}
                </h1>
                {details.venueAddress && (
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5 mt-1">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-zinc-400" />
                    <span>{details.venueAddress}</span>
                  </p>
                )}
              </div>

              {/* Highlighted Slot & Match Summary */}
              <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/80 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Data & Intervalul Orar Solicitate
                    </span>
                    <span className="block text-sm sm:text-base font-extrabold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {slotLabel}
                    </span>
                  </div>
                </div>

                <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="block text-[11px] text-zinc-400">
                      Sport & Grup
                    </span>
                    <span className="font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1 mt-0.5">
                      <Users className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>
                        {details.sport} · {details.playersCount} jucători
                      </span>
                    </span>
                  </div>

                  <div>
                    <span className="block text-[11px] text-zinc-400">
                      Organizator grup
                    </span>
                    <span className="block font-bold text-zinc-800 dark:text-zinc-200 mt-0.5 truncate">
                      {details.organizerName}
                    </span>
                  </div>
                </div>

                {details.organizerPhone && (
                  <div className="pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60 flex items-center justify-between gap-2">
                    <div>
                      <span className="block text-[11px] text-zinc-400">
                        Telefon organizator
                      </span>
                      <span className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {organizerPhoneFormatted}
                      </span>
                    </div>

                    {organizerTelUrl && (
                      <a
                        href={organizerTelUrl}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5 transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>Sună organizatorul</span>
                      </a>
                    )}
                  </div>
                )}
              </div>

              {actionFeedback && (
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-xs sm:text-sm font-semibold text-emerald-800 dark:text-emerald-300 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionFeedback}</span>
                </div>
              )}

              {actionError && (
                <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{actionError}</span>
                </div>
              )}

              {details.isReadonly ? (
                /* STRICT READ-ONLY STATE (already decided OR past start_time) */
                <div className="rounded-2xl bg-zinc-100/80 dark:bg-zinc-800/80 border border-zinc-200 dark:border-zinc-700 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-200">
                    <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
                    <span>
                      {details.status === 'confirmed'
                        ? 'Rezervarea este confirmată (mod doar-citire)'
                        : details.status === 'rejected'
                        ? 'Răspunsul a fost trimis: Ocupat / Altă oră (mod doar-citire)'
                        : details.status === 'cancelled'
                        ? 'Această cerere a fost anulată de organizator'
                        : 'Ora de început a trecut (cerere expirată · mod doar-citire)'}
                    </span>
                  </div>

                  {details.proposedNote && (
                    <p className="text-xs text-zinc-700 dark:text-zinc-300 bg-white dark:bg-zinc-900 p-3 rounded-xl border border-zinc-200/70 dark:border-zinc-700">
                      <span className="font-semibold">Notă transmisă:</span> „
                      {details.proposedNote}”
                    </p>
                  )}

                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Pentru siguranța rezervărilor, o cerere deja procesată sau a
                    cărei oră de start a trecut nu mai poate fi suprascrisă.
                    Pentru modificări ulterioare, folosește butonul „Sună
                    organizatorul” de mai sus.
                  </p>
                </div>
              ) : (
                /* ACTIVE DECISION CONTROLS (pending & before start_time) */
                <div className="space-y-4 pt-1">
                  <div>
                    <label
                      htmlFor="manager-proposed-note"
                      className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
                    >
                      Notă opțională către organizator (ex: numărul terenului sau
                      altă oră liberă)
                    </label>
                    <textarea
                      id="manager-proposed-note"
                      rows={2}
                      maxLength={280}
                      value={proposedNote}
                      onChange={(e) => setProposedNote(e.target.value)}
                      placeholder="Ex: V-am trecut pe Terenul 2! / La 19:00 e ocupat, dar avem liber de la 20:00."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={submittingDecision !== null}
                      onClick={() => void handleDecision('confirmed')}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                      <span>
                        {submittingDecision === 'confirmed'
                          ? 'Se confirmă...'
                          : 'Confirmă rezervarea'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={submittingDecision !== null}
                      onClick={() => void handleDecision('rejected')}
                      className="min-h-[50px] px-4 py-3 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-800 dark:text-amber-300 border border-amber-500/30 font-bold text-sm inline-flex items-center justify-center gap-2 transition-all"
                    >
                      <XCircle className="w-5 h-5" />
                      <span>
                        {submittingDecision === 'rejected'
                          ? 'Se trimite...'
                          : 'Ocupat / Propune altă oră'}
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <footer className="max-w-lg w-full mx-auto pt-8 text-center text-[11px] text-zinc-400 dark:text-zinc-500">
        SportlyTM · Meciuri &amp; Terenuri Timișoara
      </footer>
    </div>
  );
};
