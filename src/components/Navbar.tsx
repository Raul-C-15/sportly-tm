import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  User,
  CalendarCheck2,
  Compass,
  Bell,
  CheckCheck,
  Users,
  MessageCircle,
  Sparkles,
  Download,
  Sun,
  Moon,
  BellRing,
  Send,
  UserPlus,
  Clock,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import { Avatar } from './Avatar';
import { isRunningStandalonePwa } from './InstallPwaBanner';
import {
  formatRelativeMessageTime,
  isMatchPast,
} from '../utils/sportConfig';
import type { ActiveTab, AppNotification } from '../types';

export const Navbar: React.FC = () => {
  const {
    theme,
    toggleTheme,
    activeTab,
    setActiveTab,
    currentUser,
    matches,
    currentUserId,
    isSupabaseCloudActive,
    isCloudAuthenticated,
    openAuthModal,
    notifications,
    unreadNotificationsCount,
    markAllNotificationsRead,
    markNotificationRead,
    pushCapability,
    isPushEnabled,
    isPushBusy,
    enablePushNotifications,
    disablePushNotifications,
    sendTestPushNotification,
    openMatchDetails,
  } = useSportly();

  const [notifOpen, setNotifOpen] = useState<boolean>(false);
  const notifContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        notifContainerRef.current &&
        !notifContainerRef.current.contains(e.target as Node)
      ) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const myJoinedCount = matches.filter(
    (m) =>
      !isMatchPast(m) &&
      (m.playerIds.includes(currentUserId) || m.hostId === currentUserId)
  ).length;

  const desktopLinks: { id: ActiveTab; label: string }[] = [
    { id: 'feed', label: 'Meciuri' },
    { id: 'map', label: 'Hartă terenuri' },
    { id: 'players', label: 'Jucători' },
    { id: 'profile', label: 'Profil' },
  ];

  const handleNotificationClick = (n: AppNotification) => {
    markNotificationRead(n.id);
    setNotifOpen(false);
    if (n.matchId && matches.some((m) => m.id === n.matchId)) {
      openMatchDetails(n.matchId, n.openChat ? 'chat' : 'details');
    }
  };

  return (
    <>
      {/* Minimalist Sticky Header - z-50 above Leaflet */}
      <header className="sticky top-0 inset-x-0 z-50 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-xl border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          {/* Clean Brand Mark */}
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2.5 text-left focus:outline-none min-h-[44px]"
          >
            <img
              src="/icons/icon-192.png"
              alt="SportlyTM"
              className="w-8 h-8 rounded-xl shrink-0"
            />
            <div className="flex items-baseline gap-1">
              <span className="text-base sm:text-lg font-extrabold tracking-tight text-zinc-900 dark:text-white">
                Sportly
              </span>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                TM
              </span>
            </div>
          </button>

          {/* Desktop Center Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-zinc-100/90 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200/60 dark:border-zinc-800">
            {desktopLinks.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.id === 'profile' && myJoinedCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 leading-none">
                      {myJoinedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Compact Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Desktop + Meci nou */}
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`hidden md:inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                activeTab === 'create'
                  ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
              }`}
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Creează meci</span>
            </button>

            {/* Light / Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === 'dark' ? 'Activează modul luminos' : 'Activează modul întunecat'
              }
              title={theme === 'dark' ? 'Mod Luminos' : 'Mod Întunecat'}
              className="min-h-[40px] min-w-[40px] rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center justify-center transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            {/* Subtle Install App Icon Button (hidden once installed) */}
            {!isRunningStandalonePwa() && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent('sportlytm:open-install'))
                }
                title="Instalează aplicația SportlyTM"
                aria-label="Instalează aplicația"
                className="min-h-[40px] min-w-[40px] sm:px-2.5 rounded-xl text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors"
              >
                <Download className="w-4 h-4" />
                <span className="hidden lg:inline">App</span>
              </button>
            )}

            {/* Notifications Bell */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notificări"
                className={`relative min-h-[40px] min-w-[40px] rounded-xl inline-flex items-center justify-center transition-colors ${
                  notifOpen
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-white'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-900'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-950" />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[310px] sm:w-[350px] max-h-[75vh] bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col z-50">
                  <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      Notificări
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Marchează citite</span>
                      </button>
                    )}
                  </div>

                  {(!isSupabaseCloudActive || isCloudAuthenticated) && (
                    <div className="px-4 py-2.5 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-800/40">
                      {isPushEnabled ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Alerte Push &amp; reminder active</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isPushBusy}
                              onClick={() => void sendTestPushNotification()}
                              className="min-h-[26px] px-2 py-0.5 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 disabled:opacity-50"
                            >
                              <Send className="w-2.5 h-2.5" />
                              <span>Test</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPushBusy}
                              onClick={() => void disablePushNotifications()}
                              className="min-h-[26px] px-2 py-0.5 rounded-md text-[11px] font-medium text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 disabled:opacity-50"
                            >
                              Oprește
                            </button>
                          </div>
                        </div>
                      ) : pushCapability === 'ready' && isSupabaseCloudActive ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                            <BellRing className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <span>Alerte Push &amp; reminder meci</span>
                          </span>
                          <button
                            type="button"
                            disabled={isPushBusy}
                            onClick={() => void enablePushNotifications()}
                            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-semibold transition-colors shrink-0"
                          >
                            {isPushBusy ? 'Se activează...' : 'Activează'}
                          </button>
                        </div>
                      ) : pushCapability === 'ios-needs-install' ? (
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">
                            Pe iPhone, instalează aplicația pt. alerte Push
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              window.dispatchEvent(
                                new CustomEvent('sportlytm:open-install')
                              );
                            }}
                            className="min-h-[28px] px-2.5 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-[11px] font-semibold shrink-0"
                          >
                            Instalează
                          </button>
                        </div>
                      ) : pushCapability === 'denied' ? (
                        <p className="text-[11px] text-zinc-400">
                          Notificările sunt oprite din setările browserului.
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div className="overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80 max-h-[340px]">
                    {isSupabaseCloudActive && !isCloudAuthenticated ? (
                      <div className="p-6 text-center space-y-3">
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                          Intră în cont pentru notificări în timp real despre
                          meciurile tale și chat.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            openAuthModal('register');
                          }}
                          className="min-h-[36px] px-4 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold"
                        >
                          Creează cont
                        </button>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-zinc-500 dark:text-zinc-400">
                        Nicio notificare nouă.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full p-3.5 text-left flex items-start gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 transition-colors ${
                            !n.read ? 'bg-emerald-500/[0.04]' : ''
                          }`}
                        >
                          <span className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 flex items-center justify-center shrink-0 mt-0.5">
                            {n.kind === 'reminder' ? (
                              <Clock className="w-3.5 h-3.5 text-amber-500" />
                            ) : n.kind === 'invite' ? (
                              <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : n.kind === 'chat' ? (
                              <MessageCircle className="w-3.5 h-3.5" />
                            ) : n.kind === 'join' || n.kind === 'full' ? (
                              <Users className="w-3.5 h-3.5" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {n.title}
                              </p>
                              {!n.read && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5 line-clamp-2">
                              {n.body}
                            </p>
                            <span className="block text-[10px] text-zinc-400 dark:text-zinc-500 mt-1">
                              {formatRelativeMessageTime(n.createdAt)}
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Account Button */}
            {isSupabaseCloudActive && !isCloudAuthenticated ? (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-semibold transition-colors"
              >
                Intră
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="min-h-[40px] p-1 sm:pr-2.5 rounded-full border border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900 inline-flex items-center gap-2 transition-all"
                title={currentUser.name}
              >
                <Avatar
                  name={currentUser.name}
                  color={currentUser.avatarColor}
                  avatarUrl={currentUser.avatarUrl}
                  size="xs"
                />
                <span className="hidden sm:block text-xs font-semibold text-zinc-800 dark:text-zinc-200 max-w-[90px] truncate">
                  {currentUser.name.split(' ')[0]}
                </span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar */}
      <nav
        aria-label="Navigare mobil"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-xl border-t border-zinc-200/80 dark:border-zinc-800/80 px-2 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-5 gap-1 max-w-md mx-auto">
          {[
            { id: 'feed' as ActiveTab, label: 'Meciuri', Icon: CalendarCheck2 },
            { id: 'map' as ActiveTab, label: 'Hartă', Icon: Compass },
            { id: 'create' as ActiveTab, label: 'Creează', Icon: Plus },
            { id: 'players' as ActiveTab, label: 'Jucători', Icon: Users },
            { id: 'profile' as ActiveTab, label: 'Profil', Icon: User },
          ].map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`relative flex flex-col items-center justify-center min-h-[50px] rounded-xl transition-colors ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                    : 'text-zinc-400 dark:text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 font-medium'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {id === 'profile' && myJoinedCount > 0 && (
                    <span className="absolute -top-1 -right-2 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
                      {myJoinedCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] mt-1 leading-none">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
