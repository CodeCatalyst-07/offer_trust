import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ApiError } from '../lib/api';
import { useAnnounce } from '../shell/announcer';
import { PageHeading } from '../shell/PageHeading';
import { ROLE_LABELS, ROUTES } from '../shell/routes';

export function HomePage() {
  const { status, session, role, refresh } = useAuth();
  const announce = useAnnounce();
  const [busy, setBusy] = useState(false);
  const [serverRole, setServerRole] = useState<string | undefined>(undefined);

  async function handleRefresh() {
    setBusy(true);
    try {
      const me = await refresh();
      setServerRole(ROLE_LABELS[me.role]);
      announce(`Session refreshed. The server sees your role as ${ROLE_LABELS[me.role]}.`);
    } catch (error) {
      const detail = error instanceof ApiError ? error.message : 'Try again in a moment.';
      announce(`Could not refresh your session. ${detail}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading title={ROUTES.home.title} heading={ROUTES.home.heading} />
      <p>
        OfferTrust is a place to check recruitment offers, share verified compensation with consent,
        and report fraud with evidence.
      </p>
      <p>
        <Badge variant="neutral">Planned</Badge> The features arrive in phases. This version is the
        foundation: sign-in, roles and the site structure. It uses synthetic data only.
      </p>

      {status === 'signed-in' && session && role ? (
        <section aria-labelledby="session-heading">
          <h2 id="session-heading">Your session</h2>
          <p>
            Signed in as <strong>{session.email ?? 'an account without an email'}</strong>, with the
            role <strong>{ROLE_LABELS[role]}</strong>.
            {serverRole ? (
              <>
                {' '}
                The server sees <strong>{serverRole}</strong>.
              </>
            ) : null}
          </p>
          <p>
            If an administrator changed your role, refresh your session to pick it up without
            signing out.
          </p>
          <Button variant="secondary" disabled={busy} onClick={() => void handleRefresh()}>
            {busy ? 'Refreshing…' : 'Refresh session'}
          </Button>
        </section>
      ) : null}

      {status === 'signed-out' ? (
        <p>
          <Link to={ROUTES.signIn.path}>Sign in or create an account</Link> to continue.
        </p>
      ) : null}
    </>
  );
}
