import type { CaseState } from '../../shared/index.js';

export const CASE_EVENT_TYPES = [
  'create',
  'submit',
  'triage',
  'request_info',
  'provide_info',
  'start_review',
  'reject',
  'uphold',
  'publish',
  'appeal',
  'grant_appeal',
  'reject_appeal',
  'withdraw',
  'expire',
] as const;
export type CaseEventType = (typeof CASE_EVENT_TYPES)[number];

export interface CaseTransitionSpec {
  readonly from: CaseState | null;
  readonly event: CaseEventType;
  readonly to: CaseState;
  readonly actorRole: 'authenticated' | 'reporter' | 'moderator' | 'company' | 'system';
  readonly guard: string;
}

/** Single source of truth for case state transitions and `docs/CASE-STATES.md`. */
export const CASE_TRANSITIONS: readonly CaseTransitionSpec[] = [
  {
    from: null,
    event: 'create',
    to: 'draft',
    actorRole: 'authenticated',
    guard: 'Authenticated, email-verified user; narrative redacted (<= 2000 chars).',
  },
  {
    from: 'draft',
    event: 'submit',
    to: 'submitted',
    actorRole: 'reporter',
    guard: 'Reporter only; emailVerified === true.',
  },
  {
    from: 'draft',
    event: 'withdraw',
    to: 'withdrawn',
    actorRole: 'reporter',
    guard: 'Reporter only.',
  },
  {
    from: 'draft',
    event: 'expire',
    to: 'closed',
    actorRole: 'system',
    guard: 'Draft older than 30 days.',
  },
  {
    from: 'submitted',
    event: 'triage',
    to: 'triage',
    actorRole: 'moderator',
    guard: 'Moderator who is not a reporter on this case.',
  },
  {
    from: 'submitted',
    event: 'withdraw',
    to: 'withdrawn',
    actorRole: 'reporter',
    guard: 'Reporter only.',
  },
  {
    from: 'triage',
    event: 'request_info',
    to: 'needs_info',
    actorRole: 'moderator',
    guard: 'Moderator who is not a reporter on this case.',
  },
  {
    from: 'triage',
    event: 'start_review',
    to: 'under_review',
    actorRole: 'moderator',
    guard: 'Moderator who is not a reporter on this case.',
  },
  {
    from: 'triage',
    event: 'reject',
    to: 'rejected',
    actorRole: 'moderator',
    guard: 'Moderator != reporter; rationaleCode and reason (>= 20 chars).',
  },
  {
    from: 'triage',
    event: 'withdraw',
    to: 'withdrawn',
    actorRole: 'reporter',
    guard: 'Reporter only.',
  },
  {
    from: 'needs_info',
    event: 'provide_info',
    to: 'submitted',
    actorRole: 'reporter',
    guard: 'Reporter only; emailVerified === true; new evidence/narrative redacted.',
  },
  {
    from: 'needs_info',
    event: 'withdraw',
    to: 'withdrawn',
    actorRole: 'reporter',
    guard: 'Reporter only.',
  },
  {
    from: 'needs_info',
    event: 'expire',
    to: 'closed',
    actorRole: 'system',
    guard: 'needs_info older than 14 days.',
  },
  {
    from: 'under_review',
    event: 'request_info',
    to: 'needs_info',
    actorRole: 'moderator',
    guard: 'Moderator != reporter.',
  },
  {
    from: 'under_review',
    event: 'reject',
    to: 'rejected',
    actorRole: 'moderator',
    guard: 'Moderator != reporter; rationaleCode and reason (>= 20 chars).',
  },
  {
    from: 'under_review',
    event: 'uphold',
    to: 'upheld',
    actorRole: 'moderator',
    guard:
      'Moderator A != reporter; rationaleCode + reason (>= 20 chars) + strong evidence or >= 2 distinct reporters.',
  },
  {
    from: 'upheld',
    event: 'publish',
    to: 'published',
    actorRole: 'moderator',
    guard: 'Four-eyes: Moderator B != reporter and != Moderator A (upheldBy).',
  },
  {
    from: 'upheld',
    event: 'reject',
    to: 'rejected',
    actorRole: 'moderator',
    guard: 'Moderator != reporter; rationaleCode and reason (>= 20 chars).',
  },
  {
    from: 'published',
    event: 'appeal',
    to: 'appealed',
    actorRole: 'company',
    guard: 'Within 30 days of publish; company verified domain matches listed identifier.',
  },
  {
    from: 'appealed',
    event: 'grant_appeal',
    to: 'delisted',
    actorRole: 'moderator',
    guard: 'Moderator C != reporter, != upheldBy, != publishedBy; rationaleCode + reason (>= 20 chars).',
  },
  {
    from: 'appealed',
    event: 'reject_appeal',
    to: 'published',
    actorRole: 'moderator',
    guard: 'Moderator C != reporter, != upheldBy, != publishedBy; rationaleCode + reason (>= 20 chars); sets appealReviewed.',
  },
];

export function findCaseTransition(
  from: CaseState | null,
  event: CaseEventType,
): CaseTransitionSpec | undefined {
  return CASE_TRANSITIONS.find((t) => t.from === from && t.event === event);
}
