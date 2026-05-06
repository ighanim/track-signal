import { useState } from 'react';
import { NavLink } from 'react-router-dom';

export function AppHeader() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="app-header">
      <div className="app-header__inner">
        <NavLink to="/" className="app-header__brand">
          <svg
            className="app-header__logo"
            viewBox="0 0 48 48"
            width="36"
            height="36"
            aria-hidden="true"
          >
            {/* Train body */}
            <rect x="8" y="18" width="24" height="16" rx="3" fill="#1976d2" />
            <rect x="10" y="20" width="8" height="6" rx="1" fill="#bbdefb" />
            <rect x="20" y="20" width="8" height="6" rx="1" fill="#bbdefb" />
            <rect x="8" y="34" width="24" height="3" rx="1" fill="#0d47a1" />
            {/* Wheels */}
            <circle cx="14" cy="38" r="2.5" fill="#333" />
            <circle cx="26" cy="38" r="2.5" fill="#333" />
            {/* Mobile tower */}
            <rect x="36" y="6" width="2" height="30" fill="#616161" />
            <line x1="37" y1="10" x2="42" y2="14" stroke="#4caf50" strokeWidth="2" strokeLinecap="round" />
            <line x1="37" y1="16" x2="43" y2="20" stroke="#4caf50" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="37" y1="10" x2="32" y2="14" stroke="#4caf50" strokeWidth="2" strokeLinecap="round" />
            <line x1="37" y1="16" x2="31" y2="20" stroke="#4caf50" strokeWidth="1.5" strokeLinecap="round" />
            {/* Signal waves */}
            <path d="M40 6 Q43 4 44 2" fill="none" stroke="#ff9800" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M41 9 Q44.5 7 46 4" fill="none" stroke="#ff9800" strokeWidth="1.2" strokeLinecap="round" />
            <path d="M34 6 Q31 4 30 2" fill="none" stroke="#ff9800" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M33 9 Q29.5 7 28 4" fill="none" stroke="#ff9800" strokeWidth="1.2" strokeLinecap="round" />
          </svg>
          <span className="app-header__title">TrackSignal</span>
        </NavLink>

        <button
          className="app-header__menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
        >
          <span className="app-header__hamburger" />
        </button>

        <nav className={`app-header__nav ${menuOpen ? 'app-header__nav--open' : ''}`}>
          <NavLink to="/" className="app-header__nav-link" end>Home</NavLink>
          <NavLink to="/history" className="app-header__nav-link">History</NavLink>
          <NavLink to="/settings" className="app-header__nav-link">Settings</NavLink>
        </nav>
      </div>
    </header>
  );
}
