import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../src/shared/index';
import { axe } from './axe';
import { createFakeAuthClient, renderApp, sessionFor } from './helpers';

async function openSignIn(client = createFakeAuthClient(), configError?: string) {
  const user = userEvent.setup();
  const view = renderApp('/sign-in', client, configError);
  await screen.findByRole('heading', { level: 1, name: 'Sign in' });
  return { user, client, ...view };
}

const email = () => screen.getByLabelText('Email address');
const password = () => screen.getByLabelText('Password');
const submit = (name: string) => screen.getByRole('button', { name });

describe('sign-in form: structure', () => {
  it('has visible labels and the right autocomplete tokens', async () => {
    await openSignIn();
    expect(email()).toHaveAttribute('type', 'email');
    expect(email()).toHaveAttribute('autocomplete', 'email');
    expect(password()).toHaveAttribute('type', 'password');
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
  });

  it('switches to account creation with new-password and a length hint', async () => {
    const { user } = await openSignIn();
    await user.click(screen.getByRole('button', { name: 'Create an account instead' }));

    expect(password()).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByText('At least 8 characters.')).toBeVisible();
    expect(password().getAttribute('aria-describedby')).toContain('hint');
    expect(submit('Create account')).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Create an account.');
    });

    await user.click(
      screen.getByRole('button', { name: 'Sign in to an existing account instead' }),
    );
    expect(password()).toHaveAttribute('autocomplete', 'current-password');
    expect(submit('Sign in')).toBeVisible();
  });

  it('has no axe violations when idle', async () => {
    const { container } = await openSignIn();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('sign-in form: validation and the error summary', () => {
  it('shows a summary with links to the fields when both are empty', async () => {
    const { user, client } = await openSignIn();
    await user.click(submit('Sign in'));

    const summary = await screen.findByRole('heading', { level: 2, name: 'There is a problem' });
    const links = within(summary.parentElement!).getAllByRole('link');
    expect(links.map((l) => l.textContent)).toEqual([
      MESSAGES.emailRequired,
      MESSAGES.passwordRequired,
    ]);
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['#email', '#password']);
    expect(client.signIn).not.toHaveBeenCalled();
  });

  it('moves focus to the summary so it is announced', async () => {
    const { user } = await openSignIn();
    await user.click(submit('Sign in'));
    const summary = (await screen.findByRole('heading', { name: 'There is a problem' }))
      .parentElement;
    await waitFor(() => {
      expect(summary).toHaveFocus();
    });
  });

  it('focuses the matching input when a summary link is activated', async () => {
    const { user } = await openSignIn();
    await user.click(submit('Sign in'));
    await user.click(await screen.findByRole('link', { name: MESSAGES.passwordRequired }));
    expect(password()).toHaveFocus();
  });

  it('marks each invalid input and links its message with aria-describedby', async () => {
    const { user } = await openSignIn();
    await user.type(email(), 'not-an-email');
    await user.click(submit('Sign in'));

    await screen.findByRole('heading', { name: 'There is a problem' });
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(password()).toHaveAttribute('aria-invalid', 'true');

    const describedBy = email().getAttribute('aria-describedby') ?? '';
    const message = document.getElementById(describedBy);
    expect(message).toHaveTextContent(MESSAGES.emailFormat);
  });

  it('keeps what the person typed after an error', async () => {
    const { user } = await openSignIn();
    await user.type(email(), 'ada@example');
    await user.click(submit('Sign in'));
    await screen.findByRole('heading', { name: 'There is a problem' });
    expect(email()).toHaveValue('ada@example');
  });

  it('does not enforce a minimum length when signing in', async () => {
    const { user, client } = await openSignIn();
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'short');
    await user.click(submit('Sign in'));
    await waitFor(() => {
      expect(client.signIn).toHaveBeenCalledWith('ada@example.com', 'short');
    });
  });

  it('enforces the minimum length when creating an account', async () => {
    const { user, client } = await openSignIn();
    await user.click(screen.getByRole('button', { name: 'Create an account instead' }));
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'short');
    await user.click(submit('Create account'));
    expect(await screen.findByRole('link', { name: MESSAGES.passwordLength })).toBeVisible();
    expect(client.signUp).not.toHaveBeenCalled();
  });

  it('has no axe violations with the error summary showing', async () => {
    const { user, container } = await openSignIn();
    await user.type(email(), 'bad');
    await user.click(submit('Sign in'));
    await screen.findByRole('heading', { name: 'There is a problem' });
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('sign-in form: calling Firebase', () => {
  it('signs in with trimmed credentials and announces success', async () => {
    const { user, client } = await openSignIn();
    await user.type(email(), '  ada@example.com ');
    await user.type(password(), 'correct horse');
    await user.click(submit('Sign in'));

    await waitFor(() => {
      expect(client.signIn).toHaveBeenCalledWith('ada@example.com', 'correct horse');
    });
    expect(client.signUp).not.toHaveBeenCalled();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'OfferTrust' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Signed in.');
  });

  it('creates an account with the create path', async () => {
    const { user, client } = await openSignIn();
    await user.click(screen.getByRole('button', { name: 'Create an account instead' }));
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'long-enough-1');
    await user.click(submit('Create account'));

    await waitFor(() => {
      expect(client.signUp).toHaveBeenCalledWith('ada@example.com', 'long-enough-1');
    });
    expect(client.signIn).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Account created. You are signed in.');
    });
  });

  it('returns to the page the person came from', async () => {
    const client = createFakeAuthClient();
    const user = userEvent.setup();
    renderApp('/check', client);
    await screen.findByRole('heading', { level: 1, name: 'Sign in' });

    client.signIn.mockImplementationOnce(() => {
      client.emit(sessionFor('candidate'));
      return Promise.resolve();
    });
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'pw');
    await user.click(submit('Sign in'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Check an offer' }),
    ).toBeInTheDocument();
  });

  it.each([
    ['auth/invalid-credential', 'The email or password is incorrect.', 'email'],
    ['auth/wrong-password', 'The email or password is incorrect.', 'email'],
    ['auth/user-not-found', 'The email or password is incorrect.', 'email'],
    ['auth/too-many-requests', 'Too many attempts. Wait a few minutes, then try again.', 'email'],
    [
      'auth/network-request-failed',
      'Could not reach the sign-in service. Check your connection and try again.',
      'email',
    ],
    [
      'auth/something-new',
      'Something went wrong and you could not be signed in. Try again in a moment.',
      'email',
    ],
  ])('shows a friendly summary for %s and keeps the input', async (code, message, field) => {
    const { user, client } = await openSignIn();
    client.signIn.mockRejectedValueOnce(
      Object.assign(new Error('Firebase: raw provider text'), { code }),
    );

    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'secret-pw');
    await user.click(submit('Sign in'));

    const link = await screen.findByRole('link', { name: message });
    expect(link).toHaveAttribute('href', `#${field}`);
    expect(screen.queryByText(/raw provider text/)).toBeNull();
    expect(email()).toHaveValue('ada@example.com');
    expect(password()).toHaveValue('secret-pw');
  });

  it('attaches field-specific errors to their input', async () => {
    const { user, client } = await openSignIn();
    await user.click(screen.getByRole('button', { name: 'Create an account instead' }));
    client.signUp.mockRejectedValueOnce(
      Object.assign(new Error('x'), { code: 'auth/email-already-in-use' }),
    );

    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'long-enough-1');
    await user.click(submit('Create account'));

    await screen.findByRole('link', { name: /already exists/ });
    expect(email()).toHaveAttribute('aria-invalid', 'true');
    expect(
      document.getElementById(email().getAttribute('aria-describedby') ?? ''),
    ).toHaveTextContent('already exists');
  });

  it('explains missing Firebase setup instead of failing silently', async () => {
    const message = 'Sign-in is not set up yet. Missing: VITE_FIREBASE_API_KEY.';
    const { user } = await openSignIn(undefined, message);
    // renderApp was given a client but also a configError: the error must win.
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'pw');
    await user.click(submit('Sign in'));
    expect(await screen.findByRole('link', { name: message })).toBeVisible();
  });

  it('disables the buttons while a request is in flight', async () => {
    const { user, client } = await openSignIn();
    let release: () => void = () => undefined;
    client.signIn.mockImplementationOnce(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    await user.type(email(), 'ada@example.com');
    await user.type(password(), 'pw');
    await user.click(submit('Sign in'));

    await waitFor(() => {
      expect(submit('Sign in')).toBeDisabled();
    });
    release();
    await screen.findByRole('heading', { level: 1, name: 'OfferTrust' });
  });
});
