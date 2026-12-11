import { Link, Navigate, NavLink, Route, Routes } from 'react-router-dom';
import { Notice } from './components/Notice';
import { AppProvider, useApp } from './context';
import { AdminPage } from './pages/AdminPage';
import { AuthPage } from './pages/AuthPage';
import { BookingsPage } from './pages/BookingsPage';
import { EventsPage } from './pages/EventsPage';

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-lg px-2.5 py-2 text-sm sm:px-3 font-semibold ${isActive ? 'bg-white/15 text-white' : 'text-indigo-100 hover:bg-white/10'}`;

function Layout() {
  const { session, signOut } = useApp();
  return (
    <div className="min-h-screen pb-28">
      <header className="bg-indigo-950 text-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 py-3">
          <Link to="/" className="mr-auto text-xl font-black tracking-tight">
            Marquee
          </Link>
          {session && (
            <nav className="flex flex-wrap items-center sm:gap-1">
              <NavLink to="/" end className={navClass}>
                Events
              </NavLink>
              <NavLink to="/bookings" className={navClass}>
                My Bookings
              </NavLink>
              {session.user.role === 'admin' && (
                <NavLink to="/admin" className={navClass}>
                  Admin
                </NavLink>
              )}
              <button type="button" className="btn px-2.5 text-indigo-100 hover:bg-white/10 sm:px-4" onClick={signOut}>
                Log out
              </button>
            </nav>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Routes>
          {session ? (
            <>
              <Route path="/" element={<EventsPage />} />
              <Route path="/bookings" element={<BookingsPage />} />
              {session.user.role === 'admin' && <Route path="/admin" element={<AdminPage />} />}
              <Route path="*" element={<Navigate to="/" replace />} />
            </>
          ) : (
            <>
              <Route path="/login" element={<AuthPage mode="login" />} />
              <Route path="/register" element={<AuthPage mode="register" />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </>
          )}
        </Routes>
      </main>
      <Notice />
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
