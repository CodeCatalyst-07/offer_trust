import {
  emailSchema,
  err,
  ok,
  ROLES,
  roleSchema,
  type Result,
  type Role,
} from '../../src/shared/index.js';

export interface GrantRoleArgs {
  readonly email: string;
  readonly role: Role;
}

export const USAGE = `Usage: npm run grant-role -- <email> <role>\nRoles: ${ROLES.join(', ')}`;

/** Validates command-line arguments (without `node` and the script path). */
export function parseGrantRoleArgs(argv: readonly string[]): Result<GrantRoleArgs, string> {
  if (argv.length !== 2) return err(`Expected exactly two arguments.\n${USAGE}`);
  const [rawEmail, rawRole] = argv as [string, string];

  const email = emailSchema.safeParse(rawEmail);
  if (!email.success) return err(`"${rawEmail}" is not a valid email address.\n${USAGE}`);

  const role = roleSchema.safeParse(rawRole);
  if (!role.success) return err(`"${rawRole}" is not a valid role.\n${USAGE}`);

  return ok({ email: email.data, role: role.data });
}

/** The slice of the Admin SDK's Auth that this script uses. Tests pass a fake. */
export interface ClaimsAdmin {
  getUserByEmail: (
    email: string,
  ) => Promise<{ uid: string; customClaims?: Record<string, unknown> }>;
  setCustomUserClaims: (uid: string, claims: Record<string, unknown>) => Promise<void>;
}

export interface GrantResult {
  readonly uid: string;
  readonly role: Role;
}

/**
 * Sets the `role` custom claim, keeping any other claims the user already has.
 * Returns an error message for the one expected failure (no such user). Any other failure
 * is rethrown for the runner to report.
 */
export async function grantRole(
  auth: ClaimsAdmin,
  { email, role }: GrantRoleArgs,
): Promise<Result<GrantResult, string>> {
  let user: Awaited<ReturnType<ClaimsAdmin['getUserByEmail']>>;
  try {
    user = await auth.getUserByEmail(email);
  } catch (error) {
    if ((error as { code?: unknown }).code === 'auth/user-not-found') {
      return err(
        'No user has that email. Ask them to create an account first, then run this again.',
      );
    }
    throw error;
  }

  await auth.setCustomUserClaims(user.uid, { ...user.customClaims, role });
  return ok({ uid: user.uid, role });
}
