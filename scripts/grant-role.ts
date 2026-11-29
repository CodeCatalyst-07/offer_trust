import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { decodeServiceAccount } from '../src/shared/service-account.js';
import { grantRole, parseGrantRoleArgs } from './lib/grant-role.js';

// Admin-only: grants a role by setting the `role` custom claim.
//   npm run grant-role -- <email> <role>
// Credentials come from FIREBASE_SERVICE_ACCOUNT_B64 and FIREBASE_PROJECT_ID (.env.local).
// Never prints credentials. Prints the user's uid and the role only.

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const args = parseGrantRoleArgs(process.argv.slice(2));
if (!args.ok) fail(args.error);

const encoded = process.env.FIREBASE_SERVICE_ACCOUNT_B64;
if (!encoded)
  fail('FIREBASE_SERVICE_ACCOUNT_B64 is not set. Add it to .env.local (see .env.example).');

const account = decodeServiceAccount(encoded);
if (!account.ok) fail(account.error);

const expectedProject = process.env.FIREBASE_PROJECT_ID;
if (expectedProject && expectedProject !== account.value.projectId) {
  fail('FIREBASE_SERVICE_ACCOUNT_B64 belongs to a different project than FIREBASE_PROJECT_ID.');
}

const app = initializeApp({
  credential: cert({
    projectId: account.value.projectId,
    clientEmail: account.value.clientEmail,
    privateKey: account.value.privateKey,
  }),
  projectId: account.value.projectId,
});

try {
  const result = await grantRole(getAuth(app), args.value);
  if (!result.ok) fail(result.error);
  console.log(`Granted role "${result.value.role}" to user ${result.value.uid}.`);
  console.log(
    'The change takes effect when their ID token refreshes: they can sign out and back in, or press "Refresh session" on the home page.',
  );
} catch (error) {
  // Report the error code only. Provider messages can contain details we do not want in logs.
  const code = (error as { code?: unknown }).code;
  fail(`Could not set the role${typeof code === 'string' ? ` (${code})` : ''}.`);
}
