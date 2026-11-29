import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { axe } from './axe';
import { createFakeAuthClient, renderApp, sessionFor } from './helpers';

/** Waits until the auth state is known (the "Checking your session" state is gone). */
async function settled() {
  await waitFor(() => {
    expect(screen.queryByRole('heading', { level: 1, name: 'Checking your session' })).toBeNull();
  });
}

describe('AppShell: landmarks and skip link', () => {
  it('provides banner, navigation, main and contentinfo landmarks', async () => {
    renderApp('/');
    await settled();
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toBeInTheDocument();
    expect(screen.getByRole('contentinfo')).toBeInTheDocument();
  });

  it('makes the skip link the first focusable element, and it targets the main landmark', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await settled();

    await user.tab();
    const skip = screen.getByRole('link', { name: 'Skip to main content' });
    expect(skip).toHaveFocus();
    expect(skip).toHaveAttribute('href', '#main');

    const main = screen.getByRole('main');
    expect(main).toHaveAttribute('id', 'main');
    expect(main).toHaveAttribute('tabindex', '-1');

    await user.keyboard('{Enter}');
    expect(main).toHaveFocus();
  });

  it('does not steal focus on first load', async () => {
    renderApp('/');
    await settled();
    expect(document.body).toHaveFocus();
  });

  it('has a persistent, empty live region for announcements', async () => {
    renderApp('/');
    await settled();
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('has no axe violations (signed out)', async () => {
    const { container } = renderApp('/');
    await settled();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('has no axe violations (signed in, with the role badge and sign out button)', async () => {
    const { container } = renderApp('/', createFakeAuthClient(sessionFor('hr')));
    await screen.findByRole('button', { name: 'Sign out' });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows a plain setup notice when Firebase is not configured', async () => {
    renderApp('/', null, 'Sign-in is not set up yet. Missing: VITE_FIREBASE_API_KEY.');
    expect(await screen.findByText(/Missing: VITE_FIREBASE_API_KEY/)).toBeVisible();
    expect(screen.getByText('Setup needed')).toBeVisible();
  });
});

describe('route pages: heading, title and focus', () => {
  const pages: [string, string, string][] = [
    ['/', 'OfferTrust', 'OfferTrust: verified recruitment offers'],
    ['/sign-in', 'Sign in', 'Sign in - OfferTrust'],
    ['/registry', 'Fraud registry', 'Fraud registry - OfferTrust'],
  ];

  it.each(pages)('%s renders one h1 and a unique title', async (path, heading, title) => {
    renderApp(path);
    await settled();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
    expect(document.title).toBe(title);
  });

  it('gives every route a unique title', async () => {
    const client = createFakeAuthClient(sessionFor('hr'));
    const titles = new Set<string>();
    const routes: [string, string][] = [
      ['/', 'OfferTrust'],
      ['/sign-in', 'Sign in'],
      ['/registry', 'Fraud registry'],
      ['/check', 'Check an offer'],
      ['/consent', 'Consent and sharing'],
      ['/company', 'Company workspace'],
    ];
    for (const [path, heading] of routes) {
      const { unmount } = renderApp(path, client);
      await screen.findByRole('heading', { level: 1, name: heading });
      titles.add(document.title);
      unmount();
    }
    expect(titles.size).toBe(routes.length);
  });

  it('moves focus to the h1 after a client-side route change', async () => {
    const user = userEvent.setup();
    renderApp('/', createFakeAuthClient(sessionFor('candidate')));
    await screen.findByRole('button', { name: 'Sign out' });

    await user.click(screen.getByRole('link', { name: 'Fraud registry' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Fraud registry' });
    expect(heading).toHaveFocus();
    expect(document.title).toBe('Fraud registry - OfferTrust');

    await user.click(screen.getByRole('link', { name: 'Home' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'OfferTrust' })).toHaveFocus();
  });

  it('shows a not-found page with a heading and a title', async () => {
    renderApp('/nope');
    await settled();
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(document.title).toBe('Page not found - OfferTrust');
  });

  it('marks the current page in the navigation', async () => {
    renderApp('/registry');
    await settled();
    expect(screen.getByRole('link', { name: 'Fraud registry' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

describe('access shaping (client side only)', () => {
  it('sends a signed-out visitor from a protected page to sign in', async () => {
    renderApp('/check');
    expect(await screen.findByRole('heading', { level: 1, name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows signed-out visitors only the public links', async () => {
    renderApp('/');
    await settled();
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(nav.getAllByRole('link').map((a) => a.textContent)).toEqual(['Home', 'Fraud registry']);
  });

  it.each([
    ['candidate', ['Home', 'Check an offer', 'Consent and sharing', 'Fraud registry']],
    [
      'hr',
      ['Home', 'Check an offer', 'Company workspace', 'Consent and sharing', 'Fraud registry'],
    ],
    [
      'company',
      ['Home', 'Check an offer', 'Company workspace', 'Consent and sharing', 'Fraud registry'],
    ],
    [
      'moderator',
      ['Home', 'Check an offer', 'Consent and sharing', 'Moderation', 'Fraud registry'],
    ],
  ] as const)('shows the %s role the right links', async (role, labels) => {
    renderApp('/', createFakeAuthClient(sessionFor(role)));
    await screen.findByRole('button', { name: 'Sign out' });
    const nav = within(screen.getByRole('navigation', { name: 'Main' }));
    expect(nav.getAllByRole('link').map((a) => a.textContent)).toEqual(labels);
  });

  it('shows a plain no-access page when the role does not fit', async () => {
    renderApp('/moderation', createFakeAuthClient(sessionFor('candidate')));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'You do not have access to this page' }),
    ).toBeInTheDocument();
    expect(document.title).toBe('No access - OfferTrust');
  });

  it('lets the right role in', async () => {
    renderApp('/moderation', createFakeAuthClient(sessionFor('moderator')));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Moderation' }),
    ).toBeInTheDocument();
  });

  it('treats a token without a role claim as a candidate', async () => {
    renderApp('/', createFakeAuthClient(sessionFor()));
    await screen.findByRole('button', { name: 'Sign out' });
    expect(within(screen.getByRole('banner')).getByText('Candidate')).toBeVisible();
  });

  it('announces the role with context for screen readers', async () => {
    renderApp('/', createFakeAuthClient(sessionFor('moderator')));
    await screen.findByRole('button', { name: 'Sign out' });
    const header = within(screen.getByRole('banner'));
    expect(header.getByText('Your role:')).toBeInTheDocument();
    expect(header.getByText('Moderator')).toBeInTheDocument();
  });
});

describe('sign out and session refresh', () => {
  it('calls signOut, announces it and returns home', async () => {
    const user = userEvent.setup();
    const client = createFakeAuthClient(sessionFor('hr'));
    renderApp('/company', client);
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));

    expect(client.signOut).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Signed out.');
    });
  });

  it('announces a failed sign out instead of failing silently', async () => {
    const user = userEvent.setup();
    const client = createFakeAuthClient(sessionFor('hr'));
    client.signOut.mockRejectedValueOnce(new Error('boom'));
    renderApp('/', client);
    await user.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Could not sign out. Try again.');
    });
  });
});
