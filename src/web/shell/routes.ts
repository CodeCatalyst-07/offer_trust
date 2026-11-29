import type { Role } from '../../shared/index.js';

/**
 * Who may open a route. These rules only shape the interface (links shown, pages offered).
 * The server enforces access on every API call, so hiding a link is never the control.
 */
export type Access = 'public' | 'signed-in' | readonly [Role, ...Role[]];

export interface RouteInfo {
  readonly path: string;
  /** Navigation label. */
  readonly label: string;
  /** Unique document.title. */
  readonly title: string;
  readonly heading: string;
  readonly access: Access;
}

export const ROUTES = {
  home: {
    path: '/',
    label: 'Home',
    title: 'OfferTrust: verified recruitment offers',
    heading: 'OfferTrust',
    access: 'public',
  },
  signIn: {
    path: '/sign-in',
    label: 'Sign in',
    title: 'Sign in - OfferTrust',
    heading: 'Sign in',
    access: 'public',
  },
  check: {
    path: '/check',
    label: 'Check an offer',
    title: 'Check an offer - OfferTrust',
    heading: 'Check an offer',
    access: 'signed-in',
  },
  company: {
    path: '/company',
    label: 'Company workspace',
    title: 'Company workspace - OfferTrust',
    heading: 'Company workspace',
    access: ['hr', 'company'],
  },
  consent: {
    path: '/consent',
    label: 'Consent and sharing',
    title: 'Consent and sharing - OfferTrust',
    heading: 'Consent and sharing',
    access: 'signed-in',
  },
  moderation: {
    path: '/moderation',
    label: 'Moderation',
    title: 'Moderation - OfferTrust',
    heading: 'Moderation',
    access: ['moderator'],
  },
  registry: {
    path: '/registry',
    label: 'Fraud registry',
    title: 'Fraud registry - OfferTrust',
    heading: 'Fraud registry',
    access: 'public',
  },
} as const satisfies Record<string, RouteInfo>;

export const NO_ACCESS = {
  title: 'No access - OfferTrust',
  heading: 'You do not have access to this page',
} as const;

export const NOT_FOUND = {
  title: 'Page not found - OfferTrust',
  heading: 'Page not found',
} as const;

export const LOADING = {
  title: 'Checking your session - OfferTrust',
  heading: 'Checking your session',
} as const;

export const ROLE_LABELS: Record<Role, string> = {
  candidate: 'Candidate',
  hr: 'HR professional',
  company: 'Company',
  moderator: 'Moderator',
};

export type AccessDecision = 'allowed' | 'sign-in' | 'denied';

/** Decides what the interface offers a visitor. `role` is null when signed out. */
export function decideAccess(access: Access, role: Role | null): AccessDecision {
  if (access === 'public') return 'allowed';
  if (role === null) return 'sign-in';
  if (access === 'signed-in') return 'allowed';
  return access.includes(role) ? 'allowed' : 'denied';
}

/** Routes shown in the main navigation for this visitor. Sign in is a separate control. */
export function navigationFor(role: Role | null): RouteInfo[] {
  return Object.values(ROUTES).filter(
    (route) => route.path !== ROUTES.signIn.path && decideAccess(route.access, role) === 'allowed',
  );
}
