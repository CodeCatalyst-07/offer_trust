import type { Role } from '../shared/index.js';

/** The clock is injected so tests control time. */
export type Clock = () => Date;

/** The authenticated caller. Contains ids and the role only: no personal data. */
export interface AuthUser {
  readonly uid: string;
  readonly role: Role;
}

/** Hono environment shared by every middleware and route. */
export interface AppEnv {
  Variables: {
    requestId: string;
    user?: AuthUser;
  };
}
