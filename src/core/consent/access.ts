import {
  type ConsentAccessDecision,
  type ConsentDenyReason,
  type ConsentField,
  type ConsentGrant,
  type ConsentPurpose,
  type Role,
} from '../../shared/index.js';
import { CONSENT_POLICY, purposeAllowsField, type ConsentPolicy } from './policy.js';

export interface ConsentAccessRequest {
  readonly actorUid: string;
  readonly actorOrgId?: string;
  readonly actorRole: Role;
  readonly purpose: ConsentPurpose;
  readonly fields: readonly ConsentField[];
}

export interface OfferConsentStatus {
  /** Latest offer check outcome: Verified, Mismatch, or Unverified. */
  readonly outcome: 'Verified' | 'Mismatch' | 'Unverified';
  /** Current version of the issuer record that the grant was bound to. */
  readonly recordVersion: number;
}

export interface EvaluateAccessInput {
  readonly grant: ConsentGrant;
  readonly request: ConsentAccessRequest;
  readonly now: number;
  readonly offerStatus: OfferConsentStatus;
  readonly policy?: ConsentPolicy;
}

/**
 * Default-deny access evaluation over a consent grant, an access request, current time, and
 * the offer's latest verification status and record version.
 */
export function evaluateAccess(input: EvaluateAccessInput): ConsentAccessDecision {
  const { grant, request, now, offerStatus } = input;
  const policy = input.policy ?? CONSENT_POLICY;
  const reasons: ConsentDenyReason[] = [];

  if (request.actorRole !== 'hr' && request.actorRole !== 'company') {
    reasons.push('role_not_allowed');
  }

  const granteeMatches =
    grant.granteeId !== '*' &&
    (grant.granteeType === 'user'
      ? request.actorUid === grant.granteeId
      : request.actorOrgId !== undefined && request.actorOrgId === grant.granteeId);
  if (!granteeMatches) {
    reasons.push('not_grantee');
  }

  if (grant.status === 'revoked') {
    reasons.push('revoked');
  } else if (grant.status === 'expired' || now >= grant.expiresAt) {
    reasons.push('expired');
  } else if (grant.status !== 'granted') {
    reasons.push('not_granted');
  }

  if (request.purpose !== grant.purpose) {
    reasons.push('purpose_mismatch');
  }

  if (request.fields.length === 0) {
    reasons.push('field_not_in_scope');
  } else {
    for (const field of request.fields) {
      if (
        !purposeAllowsField(request.purpose, field, policy) ||
        !purposeAllowsField(grant.purpose, field, policy)
      ) {
        reasons.push('policy_forbids_field');
      }
      if (grant.grantedFields[field] === undefined) {
        reasons.push('field_not_in_scope');
      }
    }
  }

  if (offerStatus.outcome !== 'Verified') {
    reasons.push('offer_not_verified');
  }

  if (offerStatus.recordVersion !== grant.offerRecordVersion) {
    reasons.push('offer_changed');
  }

  const uniqueReasons = [...new Set(reasons)];
  if (uniqueReasons.length === 0) {
    return { allow: true, effect: 'allow', reasons: [], grantId: grant.id };
  }
  return { allow: false, effect: 'deny', reasons: uniqueReasons, grantId: grant.id };
}
