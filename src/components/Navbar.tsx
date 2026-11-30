import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  MapPin,
  Plus,
  User,
  CalendarCheck2,
  Compass,
  Bell,
  CheckCheck,
  Users,
  MessageCircle,
  Sparkles,
  ChevronDown,
  UserPlus,
  Download,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import { Avatar } from './Avatar';
import { isRunningStandalonePwa } from './InstallPwaBanner';
import { formatRelativeMessageTime } from '../utils/sportConfig';
import type { ActiveTab, AppNotification } from '../types';

export const Navbar: React.FC = () => {
  const {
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

  const myJoinedCount = matches.filter((m) =>
    m.playerIds.includes(currentUserId)
  ).length;

  const desktopLinks: { id: ActiveTab; label: string; icon: React.ReactNode }[] =
    [
      {
        id: 'feed',
        label: 'Meciuri Deschise',
        icon: <CalendarCheck2 className="w-4 h-4" />,
      },
      {
        id: 'map',
        label: 'Hartă Terenuri',
        icon: <Compass className="w-4 h-4" />,
      },
      {
        id: 'profile',
        label: 'Profilul Meu',
        icon: <User className="w-4 h-4" />,
      },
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
      {/* Sticky Top Header (Desktop & Mobile) - z-50 so Leaflet never overlaps */}
      <header className="sticky top-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-b border-emerald-100/80 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2.5">
          {/* Brand Logo */}
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="flex items-center gap-2.5 text-left group focus:outline-none min-h-[44px]"
          >
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#064E3B] via-emerald-600 to-emerald-500 flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform shrink-0">
              <Flame className="w-5 h-5 text-[#84CC16] fill-[#84CC16]" />
            </div>
            <div>
              <div className="flex items-center gap-1 leading-none">
                <span className="text-lg sm:text-xl font-extrabold tracking-tight text-[#064E3B]">
                  Sportly
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#84CC16]/25 text-[#064E3B] font-extrabold text-sm sm:text-base tracking-tight border border-[#84CC16]/50">
                  TM
                </span>
              </div>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5 hidden sm:block">
                Meciuri &amp; Terenuri Timișoara
              </p>
            </div>
          </button>

          {/* Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-1.5 bg-slate-50/90 p-1.5 rounded-2xl border border-slate-200/70">
            {desktopLinks.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all duration-150 ${
                    isActive
                      ? 'bg-[#ECFDF5] text-[#064E3B] shadow-sm ring-1 ring-emerald-200'
                      : 'text-slate-600 hover:text-[#064E3B] hover:bg-white/70'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {item.id === 'profile' && myJoinedCount > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-emerald-500 text-white leading-none">
                      {myJoinedCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right Actions: Create Match + Install App + Live Notifications Bell + Account */}
          <div className="flex items-center gap-2">
            {/* Install PWA Quick Trigger (hidden once installed) */}
            {!isRunningStandalonePwa() && (
              <button
                type="button"
                onClick={() =>
                  window.dispatchEvent(new CustomEvent('sportlytm:open-install'))
                }
                title="Instalează aplicația SportlyTM pe telefon"
                aria-label="Instalează aplicația pe telefon"
                className="min-h-[44px] px-2.5 sm:px-3 py-2 rounded-2xl border border-emerald-200 bg-[#ECFDF5] hover:bg-emerald-100 text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-4 h-4 text-emerald-700" />
                <span className="hidden xl:inline">Instalează App</span>
              </button>
            )}

            {/* Desktop Create Match CTA */}
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`hidden lg:inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-all shadow-sm ${
                activeTab === 'create'
                  ? 'bg-[#064E3B] text-white ring-2 ring-emerald-300'
                  : 'bg-[#10B981] hover:bg-emerald-600 text-white hover:shadow-md active:scale-[0.98]'
              }`}
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Creează Meci</span>
            </button>

            {/* Live Notifications Center Popover */}
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notificări"
                title="Notificări meciuri & chat"
                className={`relative min-h-[44px] min-w-[44px] rounded-2xl border inline-flex items-center justify-center transition-colors ${
                  notifOpen
                    ? 'bg-[#ECFDF5] border-emerald-300 text-[#064E3B]'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 hover:text-[#064E3B]'
                }`}
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center ring-2 ring-white">
                    {unreadNotificationsCount > 9
                      ? '9+'
                      : unreadNotificationsCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-[320px] sm:w-[360px] max-h-[75vh] bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col z-50">
                  <div className="px-4 py-3 border-b border-slate-100 bg-[#F8FAFC] flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#064E3B]">
                      Notificări Live ({notifications.length})
                    </span>
                    {unreadNotificationsCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-bold text-emerald-700 hover:text-[#064E3B] inline-flex items-center gap-1"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Marchează citite</span>
                      </button>
                    )}
                  </div>

                  <div className="overflow-y-auto divide-y divide-slate-100 max-h-[360px]">
                    {isSupabaseCloudActive && !isCloudAuthenticated ? (
                      <div className="p-6 text-center space-y-3">
                        <p className="text-xs font-semibold text-slate-600 leading-relaxed">
                          Creează-ți contul gratuit ca să primești notificări
                          live când se ocupă locurile sau când colegii scriu în
                          chatul meciului.
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            setNotifOpen(false);
                            openAuthModal('register');
                          }}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Creează cont acum</span>
                        </button>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        Nicio notificare nouă momentan.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full p-3.5 text-left flex items-start gap-3 hover:bg-[#ECFDF5]/50 transition-colors ${
                            !n.read ? 'bg-[#ECFDF5]/35' : 'bg-white'
                          }`}
                        >
                          <span
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              n.kind === 'chat'
                                ? 'bg-sky-100 text-sky-700'
                                : n.kind === 'full'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {n.kind === 'chat' ? (
                              <MessageCircle className="w-4 h-4" />
                            ) : n.kind === 'join' || n.kind === 'full' ? (
                              <Users className="w-4 h-4" />
                            ) : (
                              <Sparkles className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-extrabold text-[#064E3B] truncate">
                                {n.title}
                              </p>
                              {!n.read && (
                                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                              )}
                            </div>
                            <p className="text-xs text-slate-600 leading-snug mt-0.5 line-clamp-2">
                              {n.body}
                            </p>
                            <span className="block text-[10px] font-semibold text-slate-400 mt-1">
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

            {/* Account / Auth Button */}
            {isSupabaseCloudActive && !isCloudAuthenticated ? (
              <button
                type="button"
                onClick={() => openAuthModal('register')}
                className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#064E3B] hover:bg-emerald-900 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all"
              >
                <UserPlus className="w-4 h-4 text-[#84CC16]" />
                <span>Intră / Cont nou</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal()}
                className="min-h-[44px] pl-1.5 pr-2.5 py-1 rounded-2xl border border-slate-200 hover:border-emerald-300 bg-white hover:bg-[#ECFDF5]/60 inline-flex items-center gap-2 transition-all"
                title={`Cont activ: ${currentUser.name}`}
              >
                <div className="relative">
                  <Avatar
                    name={currentUser.name}
                    color={currentUser.avatarColor}
                    size="sm"
                  />
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white ${
                      isSupabaseCloudActive ? 'bg-[#84CC16]' : 'bg-emerald-500'
                    }`}
                  />
                </div>
                <span className="hidden sm:block text-xs font-extrabold text-[#064E3B] max-w-[105px] truncate">
                  {currentUser.name.split(' ')[0]}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Fixed Bottom Navigation Bar (4 Tabs, z-50, >= 44px touch targets + iOS safe-area) */}
      <nav
        aria-label="Navigare principală mobil"
        className="md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_20px_rgba(6,78,59,0.06)] px-2 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))]"
      >
        <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className={`flex flex-col items-center justify-center min-h-[52px] rounded-xl transition-colors ${
              activeTab === 'feed'
                ? 'bg-[#ECFDF5] text-[#064E3B] font-bold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <CalendarCheck2
              className={`w-5 h-5 ${
                activeTab === 'feed' ? 'text-emerald-600' : ''
              }`}
            />
            <span className="text-[11px] mt-1 leading-none">Meciuri</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('map')}
            className={`flex flex-col items-center justify-center min-h-[52px] rounded-xl transition-colors ${
              activeTab === 'map'
                ? 'bg-[#ECFDF5] text-[#064E3B] font-bold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <MapPin
              className={`w-5 h-5 ${
                activeTab === 'map' ? 'text-emerald-600' : ''
              }`}
            />
            <span className="text-[11px] mt-1 leading-none">Hartă</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('create')}
            className={`flex flex-col items-center justify-center min-h-[52px] rounded-xl transition-colors ${
              activeTab === 'create'
                ? 'bg-[#064E3B] text-white font-bold shadow-sm'
                : 'bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100 font-semibold'
            }`}
          >
            <Plus
              className={`w-5 h-5 stroke-[2.5] ${
                activeTab === 'create' ? 'text-[#84CC16]' : 'text-emerald-600'
              }`}
            />
            <span className="text-[11px] mt-1 leading-none">+ Creează</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`relative flex flex-col items-center justify-center min-h-[52px] rounded-xl transition-colors ${
              activeTab === 'profile'
                ? 'bg-[#ECFDF5] text-[#064E3B] font-bold'
                : 'text-slate-500 hover:text-slate-800 font-medium'
            }`}
          >
            <div className="relative">
              <User
                className={`w-5 h-5 ${
                  activeTab === 'profile' ? 'text-emerald-600' : ''
                }`}
              />
              {myJoinedCount > 0 && (
                <span className="absolute -top-1 -right-2 w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-bold flex items-center justify-center">
                  {myJoinedCount}
                </span>
              )}
            </div>
            <span className="text-[11px] mt-1 leading-none">Profil</span>
          </button>
        </div>
      </nav>
    </>
  );
};
