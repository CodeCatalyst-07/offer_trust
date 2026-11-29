import {
  assertNever,
  CONSENT_FIELDS,
  err,
  ok,
  type ConsentField,
  type ConsentFieldScopes,
  type ConsentGranteeType,
  type ConsentGrant,
  type ConsentPurpose,
  type Role,
  type Result,
} from '../../shared/index.js';
import { CONSENT_POLICY, DAY_MS, purposeAllowsField, type ConsentPolicy } from './policy.js';

export interface ConsentActor {
  readonly uid: string;
  readonly role: Role;
  readonly orgId?: string;
}

export type ConsentEvent =
  | {
      readonly type: 'grant';
      readonly fields: ConsentFieldScopes;
      readonly durationDays?: number;
    }
  | { readonly type: 'deny' }
  | { readonly type: 'withdraw' }
  | { readonly type: 'revoke' }
  | { readonly type: 'expire' };

export type ConsentAuditAction =
  | 'consent.requested'
  | 'consent.granted'
  | 'consent.denied'
  | 'consent.withdrawn'
  | 'consent.revoked'
  | 'consent.expired';

export interface ConsentAuditEvent {
  readonly action: ConsentAuditAction;
  readonly at: number;
  readonly grantId: string;
  readonly actorUid: string;
  readonly actorRole: Role;
  readonly details: Readonly<Record<string, unknown>>;
}

export type ConsentErrorKind =
  | 'forbidden_actor'
  | 'invalid_transition'
  | 'expired'
  | 'not_yet_expired'
  | 'invalid_duration'
  | 'policy_forbids_field'
  | 'field_not_requested'
  | 'empty_fields'
  | 'wildcard_grantee'
  | 'role_not_allowed';

export interface ConsentError {
  readonly kind: ConsentErrorKind;
  readonly message: string;
}

export interface CreateConsentRequestInput {
  readonly id: string;
  readonly grantorUid: string;
  readonly granteeId: string;
  readonly granteeType: ConsentGranteeType;
  readonly granteeRole: Role;
  readonly offerRef: string;
  readonly offerRecordVersion: number;
  readonly purpose: ConsentPurpose;
  readonly requestedFields: readonly ConsentField[];
}

const consentErr = <T>(kind: ConsentErrorKind, message: string): Result<T, ConsentError> =>
  err({ kind, message });

function isGrantor(state: ConsentGrant, actor: ConsentActor): boolean {
  return actor.role === 'candidate' && actor.uid === state.grantorUid;
}

function isRequester(state: ConsentGrant, actor: ConsentActor): boolean {
  if (actor.role !== 'hr' && actor.role !== 'company') return false;
  return state.granteeType === 'user'
    ? actor.uid === state.granteeId
    : actor.orgId === state.granteeId;
}

/** Creates a new consent request in `requested` state (expires in 7 days per policy). */
export function createConsentRequest(
  input: CreateConsentRequestInput,
  actor: ConsentActor,
  now: number,
  policy: ConsentPolicy = CONSENT_POLICY,
): Result<{ state: ConsentGrant; auditEvent: ConsentAuditEvent }, ConsentError> {
  if (input.granteeId.trim() === '' || input.granteeId.includes('*')) {
    return consentErr('wildcard_grantee', 'Grantee must be a named user or verified organisation id.');
  }
  if (input.granteeRole !== 'hr' && input.granteeRole !== 'company') {
    return consentErr('role_not_allowed', 'Only hr or company roles can be grantees.');
  }
  if (actor.role !== 'hr' && actor.role !== 'company') {
    return consentErr('forbidden_actor', 'Only hr or company actors can request consent.');
  }
  const granteeMatch =
    input.granteeType === 'user' ? actor.uid === input.granteeId : actor.orgId === input.granteeId;
  if (!granteeMatch) {
    return consentErr('forbidden_actor', 'Requester must match the named grantee.');
  }
  const uniqueFields = [...new Set(input.requestedFields)];
  if (uniqueFields.length === 0) {
    return consentErr('empty_fields', 'At least one field must be requested.');
  }
  const forbidden = uniqueFields.find((f) => !purposeAllowsField(input.purpose, f, policy));
  if (forbidden !== undefined) {
    return consentErr(
      'policy_forbids_field',
      `Purpose "${input.purpose}" does not allow field "${forbidden}".`,
    );
  }
  const state: ConsentGrant = {
    id: input.id,
    version: 1,
    status: 'requested',
    grantorUid: input.grantorUid,
    granteeId: input.granteeId,
    granteeType: input.granteeType,
    granteeRole: input.granteeRole,
    offerRef: input.offerRef,
    offerRecordVersion: input.offerRecordVersion,
    purpose: input.purpose,
    requestedFields: uniqueFields,
    grantedFields: {},
    requestedAt: now,
    expiresAt: now + policy.requestTtlDays * DAY_MS,
    updatedAt: now,
  };
  return ok({
    state,
    auditEvent: {
      action: 'consent.requested',
      at: now,
      grantId: state.id,
      actorUid: actor.uid,
      actorRole: actor.role,
      details: {
        purpose: state.purpose,
        requestedFields: state.requestedFields,
        granteeId: state.granteeId,
      },
    },
  });
}

function handleGrant(
  state: ConsentGrant,
  event: Extract<ConsentEvent, { type: 'grant' }>,
  actor: ConsentActor,
  now: number,
  policy: ConsentPolicy,
): Result<{ state: ConsentGrant; auditEvent: ConsentAuditEvent }, ConsentError> {
  if (!isGrantor(state, actor)) {
    return consentErr('forbidden_actor', 'Only the candidate grantor can grant consent.');
  }
  const days = event.durationDays ?? policy.defaultGrantDays;
  if (!Number.isInteger(days) || days < 1 || days > policy.maxGrantDays) {
    return consentErr(
      'invalid_duration',
      `Grant duration must be an integer between 1 and ${policy.maxGrantDays} days.`,
    );
  }
  const granted: ConsentFieldScopes = {};
  const entries = (Object.entries(event.fields) as [string, ConsentFieldScopes[ConsentField]][]).filter(
    (entry): entry is [ConsentField, NonNullable<ConsentFieldScopes[ConsentField]>] =>
      entry[1] !== undefined && (CONSENT_FIELDS as readonly string[]).includes(entry[0]),
  );
  if (entries.length === 0) {
    return consentErr('empty_fields', 'Grant must include at least one field.');
  }
  for (const [field, granularity] of entries) {
    if (!purposeAllowsField(state.purpose, field, policy)) {
      return consentErr(
        'policy_forbids_field',
        `Purpose "${state.purpose}" does not allow field "${field}".`,
      );
    }
    if (!state.requestedFields.includes(field)) {
      return consentErr(
        'field_not_requested',
        `Field "${field}" was not in the consent request.`,
      );
    }
    granted[field] = granularity;
  }
  const next: ConsentGrant = {
    ...state,
    version: state.version + 1,
    status: 'granted',
    grantedFields: granted,
    expiresAt: now + days * DAY_MS,
    updatedAt: now,
    decidedAt: now,
  };
  return ok({
    state: next,
    auditEvent: {
      action: 'consent.granted',
      at: now,
      grantId: next.id,
      actorUid: actor.uid,
      actorRole: actor.role,
      details: { grantedFields: granted, expiresAt: next.expiresAt },
    },
  });
}

/**
 * Pure consent state machine:
 * - `requested -> granted | denied | withdrawn | expired`
 * - `granted -> revoked | expired`
 */
export function transitionConsent(
  state: ConsentGrant,
  event: ConsentEvent,
  actor: ConsentActor,
  now: number,
  policy: ConsentPolicy = CONSENT_POLICY,
): Result<{ state: ConsentGrant; auditEvent: ConsentAuditEvent }, ConsentError> {
  if (state.status !== 'requested' && state.status !== 'granted') {
    return consentErr('invalid_transition', `State "${state.status}" is terminal.`);
  }
  if (now >= state.expiresAt && event.type !== 'expire') {
    return consentErr('expired', 'Consent has already reached its expiry time.');
  }

  if (event.type === 'expire') {
    if (now < state.expiresAt) {
      return consentErr('not_yet_expired', 'Consent has not reached its expiry time yet.');
    }
    const next: ConsentGrant = {
      ...state,
      version: state.version + 1,
      status: 'expired',
      updatedAt: now,
    };
    return ok({
      state: next,
      auditEvent: {
        action: 'consent.expired',
        at: now,
        grantId: next.id,
        actorUid: actor.uid,
        actorRole: actor.role,
        details: { previousStatus: state.status },
      },
    });
  }

  if (state.status === 'requested') {
    switch (event.type) {
      case 'grant':
        return handleGrant(state, event, actor, now, policy);
      case 'deny': {
        if (!isGrantor(state, actor)) {
          return consentErr('forbidden_actor', 'Only the candidate grantor can deny consent.');
        }
        const next: ConsentGrant = {
          ...state,
          version: state.version + 1,
          status: 'denied',
          updatedAt: now,
          decidedAt: now,
        };
        return ok({
          state: next,
          auditEvent: {
            action: 'consent.denied',
            at: now,
            grantId: next.id,
            actorUid: actor.uid,
            actorRole: actor.role,
            details: {},
          },
        });
      }
      case 'withdraw': {
        if (!isRequester(state, actor)) {
          return consentErr('forbidden_actor', 'Only the requester can withdraw a request.');
        }
        const next: ConsentGrant = {
          ...state,
          version: state.version + 1,
          status: 'withdrawn',
          updatedAt: now,
          decidedAt: now,
        };
        return ok({
          state: next,
          auditEvent: {
            action: 'consent.withdrawn',
            at: now,
            grantId: next.id,
            actorUid: actor.uid,
            actorRole: actor.role,
            details: {},
          },
        });
      }
      case 'revoke':
        return consentErr('invalid_transition', 'Only a granted consent can be revoked.');
      default:
        return assertNever(event, 'consent event');
    }
  }

  // state.status === 'granted'
  if (event.type === 'revoke') {
    if (!isGrantor(state, actor)) {
      return consentErr('forbidden_actor', 'Only the candidate grantor can revoke consent.');
    }
    const next: ConsentGrant = {
      ...state,
      version: state.version + 1,
      status: 'revoked',
      updatedAt: now,
    };
    return ok({
      state: next,
      auditEvent: {
        action: 'consent.revoked',
        at: now,
        grantId: next.id,
        actorUid: actor.uid,
        actorRole: actor.role,
        details: {},
      },
    });
  }

  return consentErr('invalid_transition', `Event "${event.type}" is not valid in state "granted".`);
}
