import {
  createUserWithEmailAndPassword,
  getIdTokenResult,
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import type { AuthClient, SessionSnapshot } from './auth-client';

async function snapshotOf(user: User, forceRefresh: boolean): Promise<SessionSnapshot> {
  const result = await getIdTokenResult(user, forceRefresh);
  return { uid: user.uid, email: user.email, claims: result.claims };
}

/** The Firebase-backed AuthClient. Only imported dynamically, see createLazyAuthClient. */
export function createFirebaseAuthClient(auth: Auth): AuthClient {
  return {
    subscribe(listener) {
      return onIdTokenChanged(auth, (user) => {
        if (!user) {
          listener(null);
          return;
        }
        void snapshotOf(user, false).then(listener, () => {
          listener(null);
        });
      });
    },
    async signIn(email, password) {
      await signInWithEmailAndPassword(auth, email, password);
    },
    async signUp(email, password) {
      await createUserWithEmailAndPassword(auth, email, password);
    },
    async signOut() {
      await firebaseSignOut(auth);
    },
    async getIdToken() {
      return (await auth.currentUser?.getIdToken()) ?? null;
    },
    async refresh() {
      const user = auth.currentUser;
      return user ? snapshotOf(user, true) : null;
    },
  };
}
