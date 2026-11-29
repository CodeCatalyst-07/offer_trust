import { useEffect, useRef, type MouseEvent } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { AnnouncerProvider, useAnnounce } from './announcer';
import { navigationFor, ROLE_LABELS, ROUTES } from './routes';
import './AppShell.css';

/**
 * The page frame: skip link, header with navigation and session controls, main content and
 * footer. Landmarks are header (banner), nav, main and footer (contentinfo).
 */
export function AppShell() {
  return (
    <AnnouncerProvider>
      <Frame />
    </AnnouncerProvider>
  );
}

function Frame() {
  const { status, session, role, configError, signOut } = useAuth();
  const announce = useAnnounce();
  const navigate = useNavigate();
  const location = useLocation();
  const mainRef = useRef<HTMLElement>(null);
  const lastPath = useRef(location.pathname);

  // After a client-side navigation, move focus to the page heading so keyboard and screen reader
  // users land at the top of the new page. Not on first load, which would steal focus from the
  // skip link. Comparing paths keeps this correct under React StrictMode's double effects.
  useEffect(() => {
    if (lastPath.current === location.pathname) return;
    lastPath.current = location.pathname;
    const target = mainRef.current?.querySelector<HTMLElement>('h1') ?? mainRef.current;
    target?.focus();
  }, [location.pathname]);

  function skipToMain(event: MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    mainRef.current?.focus();
  }

  async function handleSignOut() {
    try {
      await signOut();
      announce('Signed out.');
      void navigate(ROUTES.home.path);
    } catch {
      announce('Could not sign out. Try again.');
    }
  }

  const links = navigationFor(role);

  return (
    <>
      <a className="skip-link" href="#main" onClick={skipToMain}>
        Skip to main content
      </a>

      <header className="shell-header">
        <Link className="shell-brand" to={ROUTES.home.path}>
          OfferTrust
        </Link>

        <nav aria-label="Main" className="shell-nav">
          <ul>
            {links.map((route) => (
              <li key={route.path}>
                <NavLink to={route.path} end>
                  {route.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>

        <div className="shell-session">
          {status === 'signed-in' && role ? (
            <>
              <Badge variant="neutral">
                <span className="visually-hidden">Your role: </span>
                {ROLE_LABELS[role]}
              </Badge>
              {session?.email ? <span className="shell-email">{session.email}</span> : null}
              <Button
                variant="secondary"
                onClick={() => {
                  void handleSignOut();
                }}
              >
                Sign out
              </Button>
            </>
          ) : null}
          {status === 'signed-out' ? (
            <NavLink className="shell-signin" to={ROUTES.signIn.path} end>
              Sign in
            </NavLink>
          ) : null}
        </div>
      </header>

      <main id="main" ref={mainRef} tabIndex={-1} className="shell-main">
        {configError ? (
          <p className="setup-notice">
            <Badge variant="caution">Setup needed</Badge> {configError}
          </p>
        ) : null}
        <Outlet />
      </main>

      <footer className="shell-footer">
        <p>
          OfferTrust is a demonstration. It contains synthetic data only. Do not enter real personal
          or offer details.
        </p>
      </footer>
    </>
  );
}
