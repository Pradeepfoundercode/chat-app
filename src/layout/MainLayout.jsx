import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { disconnectSocket } from '../socket/socketConnection.js';

const navLinkClass = ({ isActive }) =>
  `px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
    isActive
      ? 'bg-primary text-surface'
      : 'text-muted hover:text-text hover:bg-muted/10'
  }`;

export default function MainLayout() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated, logout } = useAuthStore();

  const handleLogout = () => {
  disconnectSocket(); // Socket connection close

  logout(); // Zustand auth data clear
  queryClient.clear(); // React Query cache clear

  toast.success('Logged out successfully');
  navigate('/login');
};

  return (
    <div className="min-h-screen flex flex-col bg-bg text-text">
      <header className="sticky top-0 z-10 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-end px-4 sm:px-6">
          <nav aria-label="Primary navigation" className="flex items-center gap-2">
            {isAuthenticated ? (
              <>
                <NavLink to="/chat" className={navLinkClass}>
                  Chat
                </NavLink>
                <NavLink to="/profile" className={navLinkClass}>
                  Profile
                </NavLink>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg px-3 py-1.5 text-sm font-medium text-danger transition-colors hover:bg-danger/10"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" className={navLinkClass}>
                  Login
                </NavLink>
                <NavLink to="/register" className={navLinkClass}>
                  Register
                </NavLink>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-5 sm:px-6">
        <div className="w-full max-w-6xl">
          <Outlet />
        </div>
      </main>

      <footer className="border-t border-border bg-surface py-4 text-center text-xs text-muted">
        &copy; {new Date().getFullYear()} All rights reserved.
      </footer>
    </div>
  );
}
