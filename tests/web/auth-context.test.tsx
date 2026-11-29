import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '../../src/web/auth/AuthContext';
import { createFakeAuthClient, renderApp, sessionFor } from './helpers';

function Probe() {
  const { status, role, session, configError } = useAuth();
  return (
    <p>
      {status}|{role ?? 'none'}|{session?.uid ?? 'nobody'}|{configError ?? 'configured'}
    </p>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('AuthProvider', () => {
  it('starts loading, then reports signed out', async () => {
    render(
      <AuthProvider client={createFakeAuthClient()}>
        <Probe />
      </AuthProvider>,
    );
    expect(screen.getByText(/^loading/)).toBeInTheDocument();
    expect(await screen.findByText('signed-out|none|nobody|configured')).toBeInTheDocument();
  });

  it.each(['candidate', 'hr', 'company', 'moderator'] as const)(
    'maps a %s claim to the role',
    async (role) => {
      render(
        <AuthProvider client={createFakeAuthClient(sessionFor(role))}>
          <Probe />
        </AuthProvider>,
      );
      expect(await screen.findByText(`signed-in|${role}|uid-1|configured`)).toBeInTheDocument();
    },
  );

  it('treats missing and invalid role claims as candidate', async () => {
    const client = createFakeAuthClient({ uid: 'u', email: null, claims: { role: 'superuser' } });
    render(
      <AuthProvider client={client}>
        <Probe />
      </AuthProvider>,
    );
    expect(await screen.findByText('signed-in|candidate|u|configured')).toBeInTheDocument();
  });

  it('follows token changes, for example a role granted after sign-in', async () => {
    const client = createFakeAuthClient(sessionFor('candidate'));
    render(
      <AuthProvider client={client}>
        <Probe />
      </AuthProvider>,
    );
    await screen.findByText('signed-in|candidate|uid-1|configured');
    client.emit(sessionFor('moderator'));
    expect(await screen.findByText('signed-in|moderator|uid-1|configured')).toBeInTheDocument();
    client.emit(null);
    expect(await screen.findByText('signed-out|none|nobody|configured')).toBeInTheDocument();
  });

  it('works without a client and exposes the setup message', async () => {
    render(
      <AuthProvider client={null} configError="Sign-in is not set up yet.">
        <Probe />
      </AuthProvider>,
    );
    expect(
      await screen.findByText('signed-out|none|nobody|Sign-in is not set up yet.'),
    ).toBeInTheDocument();
  });

  it('rejects sign-in attempts when Firebase is not configured', async () => {
    function Try() {
      const { signIn } = useAuth();
      return (
        <button
          type="button"
          onClick={() => {
            signIn('a@example.com', 'pw').catch((error: unknown) => {
              document.title = (error as Error).message;
            });
          }}
        >
          try
        </button>
      );
    }
    render(
      <AuthProvider client={null}>
        <Try />
      </AuthProvider>,
    );
    await userEvent.setup().click(screen.getByRole('button', { name: 'try' }));
    await waitFor(() => {
      expect(document.title).toBe('Sign-in is not set up yet.');
    });
  });

  it('stops listening when it unmounts', () => {
    const client = createFakeAuthClient();
    const unsubscribe = vi.fn();
    client.subscribe = () => unsubscribe;
    const { unmount } = render(
      <AuthProvider client={client}>
        <Probe />
      </AuthProvider>,
    );
    unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('throws a clear error when used outside the provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<Probe />)).toThrow('useAuth must be used inside <AuthProvider>');
    spy.mockRestore();
  });
});

describe('Refresh session (home page)', () => {
  it('forces a token refresh, asks the server for the role, and announces it', async () => {
    const user = userEvent.setup();
    const client = createFakeAuthClient(sessionFor('candidate'));
    client.refresh.mockImplementation(() => Promise.resolve(sessionFor('moderator')));
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json({ uid: 'uid-1', role: 'moderator' })),
    );
    vi.stubGlobal('fetch', fetchMock);

    renderApp('/', client);
    await user.click(await screen.findByRole('button', { name: 'Refresh session' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Session refreshed. The server sees your role as Moderator.',
      );
    });
    expect(client.refresh).toHaveBeenCalledTimes(1);
    const [path, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(path).toBe('/api/me');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer aaaa.bbbb.cccc');
    // The badge in the header now shows the refreshed role, without signing out.
    expect(await within(screen.getByRole('main')).findByText(/The server sees/)).toHaveTextContent(
      'Moderator',
    );
    expect(within(screen.getByRole('banner')).getByText('Moderator')).toBeVisible();
  });

  it('announces a failure with the server message', async () => {
    const user = userEvent.setup();
    const client = createFakeAuthClient(sessionFor('candidate'));
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          Response.json(
            {
              error: {
                code: 'token_expired',
                message: 'Your session has expired. Sign in again.',
                requestId: 'r1',
              },
            },
            { status: 401 },
          ),
        ),
      ),
    );

    renderApp('/', client);
    await user.click(await screen.findByRole('button', { name: 'Refresh session' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'Could not refresh your session. Your session has expired. Sign in again.',
      );
    });
    expect(screen.getByRole('button', { name: 'Refresh session' })).toBeEnabled();
  });

  it('is not offered to signed-out visitors', async () => {
    renderApp('/');
    await screen.findByRole('link', { name: 'Sign in or create an account' });
    expect(screen.queryByRole('button', { name: 'Refresh session' })).toBeNull();
  });
});
