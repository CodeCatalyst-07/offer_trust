export type FieldName = 'email' | 'password';

/** A message for the sign-in page. `field` is set when the problem belongs to one input. */
export interface AuthProblem {
  readonly field: FieldName | undefined;
  readonly message: string;
}

const GENERIC: AuthProblem = {
  field: undefined,
  message: 'Something went wrong and you could not be signed in. Try again in a moment.',
};

/**
 * Turns a Firebase Auth error into plain language. The credential messages are deliberately
 * identical for "no such account" and "wrong password", so the page does not reveal which
 * emails have accounts. Raw provider messages are never shown.
 */
export function describeAuthError(error: unknown): AuthProblem {
  const code =
    typeof error === 'object' && error !== null ? (error as { code?: unknown }).code : undefined;

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return { field: undefined, message: 'The email or password is incorrect.' };
    case 'auth/invalid-email':
      return {
        field: 'email',
        message: 'Enter an email address in the correct format, like name@example.com',
      };
    case 'auth/email-already-in-use':
      return {
        field: 'email',
        message: 'An account with this email already exists. Sign in instead.',
      };
    case 'auth/weak-password':
      return {
        field: 'password',
        message: 'Choose a stronger password, at least 8 characters long.',
      };
    case 'auth/too-many-requests':
      return {
        field: undefined,
        message: 'Too many attempts. Wait a few minutes, then try again.',
      };
    case 'auth/user-disabled':
      return { field: undefined, message: 'This account has been disabled.' };
    case 'auth/network-request-failed':
      return {
        field: undefined,
        message: 'Could not reach the sign-in service. Check your connection and try again.',
      };
    case 'auth/operation-not-allowed':
      return {
        field: undefined,
        message:
          'Email and password sign-in is not enabled for this site yet. The site owner must enable it.',
      };
    default:
      return GENERIC;
  }
}
