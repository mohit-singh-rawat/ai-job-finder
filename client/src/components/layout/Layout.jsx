import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { logout } from '../../redux/slices/authSlice';
import careerPilotLogo from '../../assets/careerpilot-neon-rocket-logo-cropped.png';
import { useTheme } from '../../context/ThemeContext';

const icons = {
  overview: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  profile: 'M20 21a8 8 0 0 0-16 0 M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  resume: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8',
  jobs: 'M3 7h18v13H3z M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2 M3 12h18 M10 12v2h4v-2',
  saved: 'M6 3h12v18l-6-4-6 4z',
  applications: 'M9 11l2 2 4-4 M7 3h10v3H7z M5 5H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-1',
  notifications: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.6 2.8-.2-.1a1.7 1.7 0 0 0-1.8.2l-.2.1h-3.2l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2-.1-2.8-1.6.1-.2a1.7 1.7 0 0 0-.2-1.8l-.1-.2v-3.2l.2-.1a1.7 1.7 0 0 0 1-1.5l.1-.2 1.6-2.8.2.1a1.7 1.7 0 0 0 1.8-.2l.2-.1h3.2l.1.2a1.7 1.7 0 0 0 1.5 1l.2.1 2.8 1.6-.1.2a1.7 1.7 0 0 0 .2 1.8l.1.2v3.2z',
  search: 'm21 21-4.3-4.3 M19 10.5a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  logout: 'M10 17l5-5-5-5 M15 12H3 M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6',
  sun: 'M12 3v2 M12 19v2 M4.22 4.22l1.42 1.42 M18.36 18.36l1.42 1.42 M3 12h2 M19 12h2 M4.22 19.78l1.42-1.42 M18.36 5.64l1.42-1.42 M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5a8.6 8.6 0 1 0 12 12z',
};

function Icon({ name, className = '' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  );
}

const navItems = [
  ['/dashboard', 'Overview', 'overview'],
  ['/jobs', 'Job matches', 'jobs'],
  ['/saved-jobs', 'Saved jobs', 'saved'],
  ['/applications', 'Applications', 'applications'],
  ['/portfolio', 'Resume & portfolio', 'resume'],
  ['/profile', 'Candidate profile', 'profile'],
  ['/notifications', 'Notifications', 'notifications'],
];

const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'U';

export default function Layout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const user = useSelector((state) => state.auth.user);
  const { mode, toggleMode } = useTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [query, setQuery] = useState('');
  const name = user?.name || 'Your account';

  const closeSidebar = () => setSidebarOpen(false);
  const search = (event) => {
    event.preventDefault();
    const term = query.trim();
    navigate(term ? `/jobs?q=${encodeURIComponent(term)}` : '/jobs');
    closeSidebar();
  };
  const signOut = () => {
    dispatch(logout());
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <aside className={`app-sidebar${sidebarOpen ? ' is-open' : ''}`} aria-label="Main navigation">
        <NavLink to="/dashboard" className="brand-lockup" onClick={closeSidebar}>
          <img src={careerPilotLogo} alt="CareerPilot — Your AI Job Finder" />
        </NavLink>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="sidebar-nav">
          {navItems.map(([to, label, icon]) => (
            <NavLink key={to} to={to} end className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`} onClick={closeSidebar}>
              <Icon name={icon} className="sidebar-icon" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-divider" />
        <div className="sidebar-section-label">PREFERENCES</div>
        <nav className="sidebar-nav">
          <NavLink to="/settings/ai" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`} onClick={closeSidebar}>
            <Icon name="settings" className="sidebar-icon" />
            <span>AI settings</span>
          </NavLink>
          <NavLink to="/settings/search" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`} onClick={closeSidebar}>
            <Icon name="settings" className="sidebar-icon" />
            <span>Job search settings</span>
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div className="user-avatar" aria-hidden="true">{initials(name)}</div>
          <div className="sidebar-user-info">
            <span className="sidebar-user-name">{name}</span>
            <span className="sidebar-user-role">{user?.email || 'Job seeker'}</span>
          </div>
          <button type="button" className="logout-button" onClick={signOut} aria-label="Sign out" title="Sign out">
            <Icon name="logout" />
          </button>
        </div>
      </aside>

      {sidebarOpen && <button className="sidebar-backdrop" onClick={closeSidebar} aria-label="Close navigation" />}

      <div className="app-main">
        <header className="topbar">
          <button type="button" className="mobile-menu-button" onClick={() => setSidebarOpen(true)} aria-label="Open navigation">
            <Icon name="menu" />
          </button>
          <form className="topbar-search" onSubmit={search} role="search">
            <Icon name="search" />
            <input aria-label="Search jobs" placeholder="Search roles, companies, or skills..." value={query} onChange={(event) => setQuery(event.target.value)} />
            <kbd>Enter</kbd>
          </form>
          <div className="topbar-actions">
            <button
              type="button"
              className="theme-toggle"
              aria-label={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`}
              title={`Switch to ${mode === 'dark' ? 'light' : 'dark'} mode`}
              aria-pressed={mode === 'dark'}
              onClick={toggleMode}
            >
              <Icon name={mode === 'dark' ? 'sun' : 'moon'} />
              <span>{mode === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
            <NavLink to="/notifications" className="icon-button" aria-label="Notifications" title="Notifications">
              <Icon name="notifications" />
            </NavLink>
            <NavLink to="/profile" className="topbar-profile" aria-label="Your profile">{initials(name)}</NavLink>
          </div>
        </header>
        <main className="content-area">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
