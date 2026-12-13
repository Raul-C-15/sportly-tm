import React, { Suspense, lazy } from 'react';
import { SportlyProvider, useSportly } from './context/SportlyContext';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { FeedView } from './components/FeedView';
import { MatchDetailsModal } from './components/MatchDetailsModal';
import { PlayerProfileModal } from './components/PlayerProfileModal';
import { AuthModal } from './components/AuthModal';
import { InstallPwaBanner } from './components/InstallPwaBanner';
import { BookingRequestModal } from './components/BookingRequestModal';

const MapView = lazy(() =>
  import('./components/MapView').then((m) => ({ default: m.MapView }))
);
const PlayersView = lazy(() =>
  import('./components/PlayersView').then((m) => ({ default: m.PlayersView }))
);
const CreateMatchView = lazy(() =>
  import('./components/CreateMatchView').then((m) => ({
    default: m.CreateMatchView,
  }))
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({ default: m.ProfileView }))
);
const BookingConfirmPage = lazy(() =>
  import('./components/BookingConfirmPage').then((m) => ({
    default: m.BookingConfirmPage,
  }))
);

function getConfirmTokenFromPathname(): string | null {
  try {
    const match = window.location.pathname.match(
      /^\/confirm\/([A-Za-z0-9_-]{12,128})\/?$/
    );
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

const SportlyAppShell: React.FC = () => {
  const { activeTab, setActiveTab } = useSportly();

  return (
    <div className="min-h-screen flex flex-col bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 overflow-x-hidden transition-colors duration-150">
      <Navbar />
      <InstallPwaBanner />
      <ToastContainer />

      <main className="flex-1">
        {activeTab === 'feed' && <FeedView />}
        <Suspense
          fallback={
            <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 text-center text-xs font-medium text-zinc-400">
              Se încarcă...
            </div>
          }
        >
          {activeTab === 'map' && <MapView />}
          {activeTab === 'players' && <PlayersView />}
          {activeTab === 'create' && <CreateMatchView />}
          {activeTab === 'profile' && <ProfileView />}
        </Suspense>
      </main>

      {/* Desktop Minimalist Footer */}
      <footer className="hidden md:block border-t border-zinc-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 py-5 px-6 mt-auto">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-900 dark:text-zinc-100">
              SportlyTM
            </span>
            <span>·</span>
            <span>Meciuri &amp; Terenuri Timișoara</span>
          </div>

          <div className="flex items-center gap-5 font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('feed')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Meciuri
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Hartă
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('players')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Jucători
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Creează
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className="hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors"
            >
              Profil
            </button>
          </div>
        </div>
      </footer>

      {/* Global Layered Modals */}
      <MatchDetailsModal />
      <PlayerProfileModal />
      <BookingRequestModal />
      <AuthModal />
    </div>
  );
};

export const App: React.FC = () => {
  const confirmToken = getConfirmTokenFromPathname();

  if (confirmToken) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen flex items-center justify-center bg-zinc-50 dark:bg-zinc-950 text-xs font-medium text-zinc-400">
            Se încarcă pagina de confirmare...
          </div>
        }
      >
        <BookingConfirmPage token={confirmToken} />
      </Suspense>
    );
  }

  return (
    <SportlyProvider>
      <SportlyAppShell />
    </SportlyProvider>
  );
};

export default App;
