import {
  TERMINAL_CASE_STATES,
  err,
  ok,
  type CaseIdentifier,
  type CaseRecord,
  type EvidenceItem,
  type ReportCategory,
  type ReportIdentifierKind,
  type Result,
  type Role,
} from '../../shared/index.js';
import { maskEmail, maskPhone, normalizeIdentifier } from '../identifiers.js';
import { hashIdentifier, type PepperSet } from '../keyed-hash.js';
import { redactSensitive } from '../redact.js';
import { findCaseTransition, type CaseEventType } from './table.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const DRAFT_EXPIRY_DAYS = 30;
export const NEEDS_INFO_EXPIRY_DAYS = 14;
export const APPEAL_WINDOW_DAYS = 30;
export const MAX_NARRATIVE_CHARS = 2000;
export const MAX_EXCERPT_CHARS = 500;
export const MIN_DECISION_REASON_CHARS = 20;

export interface CaseActor {
  readonly uidHash: string;
  readonly role: Role;
  readonly emailVerified: boolean;
  readonly verifiedDomains?: readonly string[];
}

export interface CaseContext {
  readonly actor: CaseActor;
  readonly now: number;
  readonly id: string;
}

export type CaseEvent =
  | {
      readonly type: 'create';
      readonly category: ReportCategory;
      readonly identifiers: readonly CaseIdentifier[];
      readonly narrative: string;
      readonly evidence: readonly EvidenceItem[];
      readonly extraReporterHashes?: readonly string[];
    }
  | { readonly type: 'submit' }
  | { readonly type: 'triage' }
  | { readonly type: 'request_info' }
  | {
      readonly type: 'provide_info';
      readonly narrative?: string;
      readonly evidence?: readonly EvidenceItem[];
    }
  | { readonly type: 'start_review' }
  | { readonly type: 'reject'; readonly rationaleCode: string; readonly reason: string }
  | { readonly type: 'uphold'; readonly rationaleCode: string; readonly reason: string }
  | { readonly type: 'publish' }
  | { readonly type: 'appeal'; readonly reason?: string }
  | { readonly type: 'grant_appeal'; readonly rationaleCode: string; readonly reason: string }
  | { readonly type: 'reject_appeal'; readonly rationaleCode: string; readonly reason: string }
  | { readonly type: 'withdraw' }
  | { readonly type: 'expire' };

export type CaseAuditAction =
  | 'case.created'
  | 'case.submitted'
  | 'case.triaged'
  | 'case.info_requested'
  | 'case.info_provided'
  | 'case.review_started'
  | 'case.rejected'
  | 'case.upheld'
  | 'case.published'
  | 'case.appealed'
  | 'case.appeal_granted'
  | 'case.appeal_rejected'
  | 'case.delisted'
  | 'case.withdrawn'
  | 'case.closed'
  | 'registry.listed'
  | 'registry.delisted';

export interface CaseAuditRecord {
  readonly action: CaseAuditAction;
  readonly at: number;
  readonly caseId: string;
  readonly actorUidHash: string;
  readonly actorRole: Role;
  readonly event: CaseEvent;
  readonly ctx: CaseContext;
}

export type CaseErrorKind =
  | 'forbidden_actor'
  | 'email_not_verified'
  | 'invalid_transition'
  | 'terminal_state'
  | 'conflict_of_interest'
  | 'four_eyes_required'
  | 'insufficient_evidence'
  | 'missing_rationale'
  | 'not_yet_expired'
  | 'appeal_window_closed'
  | 'domain_mismatch'
  | 'invalid_payload';

export interface CaseError {
  readonly kind: CaseErrorKind;
  readonly message: string;
}

const caseErr = <T>(kind: CaseErrorKind, message: string): Result<T, CaseError> =>
  err({ kind, message });

const AUDIT_ACTION_FOR: Readonly<Record<CaseEventType, CaseAuditAction>> = {
  create: 'case.created',
  submit: 'case.submitted',
  triage: 'case.triaged',
  request_info: 'case.info_requested',
  provide_info: 'case.info_provided',
  start_review: 'case.review_started',
  reject: 'case.rejected',
  uphold: 'case.upheld',
  publish: 'case.published',
  appeal: 'case.appealed',
  grant_appeal: 'case.appeal_granted',
  reject_appeal: 'case.appeal_rejected',
  withdraw: 'case.withdrawn',
  expire: 'case.closed',
};

/** Helper to normalize, mask for display, and keyed-hash an accusing identifier. */
export function buildCaseIdentifier(
  kind: ReportIdentifierKind,
  raw: string,
  peppers: PepperSet,
): Result<CaseIdentifier, CaseError> {
  const norm = normalizeIdentifier(kind, raw);
  if (!norm.ok) return caseErr('invalid_payload', norm.error.message);
  const digest = hashIdentifier(kind, norm.value.normalized, peppers);
  if (!digest.ok) return caseErr('invalid_payload', digest.error.message);
  const display =
    kind === 'email'
      ? maskEmail(norm.value.normalized)
      : kind === 'phone'
        ? maskPhone(norm.value.normalized)
        : norm.value.normalized;
  let domainForAppeal: string | undefined;
  if (kind === 'domain') domainForAppeal = norm.value.normalized;
  else if (kind === 'email') {
    const at = norm.value.normalized.indexOf('@');
    if (at !== -1) {
      const dom = normalizeIdentifier('domain', norm.value.normalized.slice(at + 1));
      if (dom.ok) domainForAppeal = dom.value.normalized;
    }
  }
  return ok({
    kind,
    digest: digest.value,
    display,
    ...(domainForAppeal !== undefined ? { domainForAppeal } : {}),
  });
}

/** True when an evidence item counts as strong evidence for upholding a report. */
export function isStrongEvidence(item: EvidenceItem): boolean {
  if (item.type === 'payment_receipt_hash') return true;
  if (item.type === 'check_report_ref') return item.quoteHash !== undefined;
  if (item.type === 'letter_excerpt_hash') return item.matchesScamKit === true;
  return false;
}

function sanitizeEvidence(items: readonly EvidenceItem[]): Result<EvidenceItem[], CaseError> {
  const out: EvidenceItem[] = [];
  for (const item of items) {
    if (item.redactedExcerpt.length > MAX_EXCERPT_CHARS) {
      return caseErr('invalid_payload', `Evidence excerpt exceeds ${MAX_EXCERPT_CHARS} characters.`);
    }
    const redacted = redactSensitive(item.redactedExcerpt, { emails: true, phones: true }).text;
    out.push({ ...item, redactedExcerpt: redacted.slice(0, MAX_EXCERPT_CHARS) });
  }
  return ok(out);
}

function sanitizeNarrative(text: string): Result<string, CaseError> {
  if (text.length > MAX_NARRATIVE_CHARS) {
    return caseErr('invalid_payload', `Narrative exceeds ${MAX_NARRATIVE_CHARS} characters.`);
  }
  return ok(redactSensitive(text, { emails: true, phones: true }).text.slice(0, MAX_NARRATIVE_CHARS));
}

function isReporter(c: CaseRecord, actor: CaseActor): boolean {
  return actor.uidHash === c.reporterUidHash;
}

function ensureModeratorNotReporter(c: CaseRecord, actor: CaseActor): CaseError | null {
  if (actor.role !== 'moderator') {
    return { kind: 'forbidden_actor', message: 'Only moderators can perform this action.' };
  }
  if (c.reporterUidHash === actor.uidHash || c.distinctReporterHashes.includes(actor.uidHash)) {
    return { kind: 'conflict_of_interest', message: 'A reporter cannot moderate their own report.' };
  }
  return null;
}

function ensureDecisionReason(rationaleCode: string, reason: string): CaseError | null {
  if (rationaleCode.trim().length === 0) {
    return { kind: 'missing_rationale', message: 'A rationale code is required.' };
  }
  if (reason.trim().length < MIN_DECISION_REASON_CHARS) {
    return {
      kind: 'missing_rationale',
      message: `Decision reason must be at least ${MIN_DECISION_REASON_CHARS} characters.`,
    };
  }
  return null;
}

function companyDomainMatchesCase(c: CaseRecord, actor: CaseActor): boolean {
  if (actor.role !== 'company') return false;
  const actorDomains = new Set<string>();
  for (const d of actor.verifiedDomains ?? []) {
    const norm = normalizeIdentifier('domain', d);
    if (norm.ok) actorDomains.add(norm.value.normalized);
  }
  if (actorDomains.size === 0) return false;
  return c.identifiers.some(
    (id) => id.domainForAppeal !== undefined && actorDomains.has(id.domainForAppeal),
  );
}

function okTransition(
  next: CaseRecord,
  event: CaseEvent,
  ctx: CaseContext,
): Result<{ case: CaseRecord; event: CaseAuditRecord }, CaseError> {
  return ok({
    case: next,
    event: {
      action: AUDIT_ACTION_FOR[event.type],
      at: ctx.now,
      caseId: next.id,
      actorUidHash: ctx.actor.uidHash,
      actorRole: ctx.actor.role,
      event,
      ctx,
    },
  });
}

function handleCreate(
  event: Extract<CaseEvent, { type: 'create' }>,
  ctx: CaseContext,
): Result<{ case: CaseRecord; event: CaseAuditRecord }, CaseError> {
  if (!ctx.actor.emailVerified) {
    return caseErr('email_not_verified', 'Only email-verified users can create a report.');
  }
  if (event.identifiers.length === 0) {
    return caseErr('invalid_payload', 'At least one accused identifier is required.');
  }
  const narrativeRes = sanitizeNarrative(event.narrative);
  if (!narrativeRes.ok) return narrativeRes;
  const evidenceRes = sanitizeEvidence(event.evidence);
  if (!evidenceRes.ok) return evidenceRes;
  const reporters = [...new Set([ctx.actor.uidHash, ...(event.extraReporterHashes ?? [])])];

  const created: CaseRecord = {
    id: ctx.id,
    version: 1,
    status: 'draft',
    category: event.category,
    identifiers: [...event.identifiers],
    narrative: narrativeRes.value,
    evidence: evidenceRes.value,
    reporterUidHash: ctx.actor.uidHash,
    distinctReporterHashes: reporters,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  return okTransition(created, event, ctx);
}

/**
 * Pure case state machine transition function. Increments `version` and returns the
 * updated `CaseRecord` alongside the audit record to append to the hash chain.
 */
export function applyCaseEvent(
  current: CaseRecord | null,
  event: CaseEvent,
  ctx: CaseContext,
): Result<{ case: CaseRecord; event: CaseAuditRecord }, CaseError> {
  if (current === null) {
    if (event.type !== 'create') {
      return caseErr('invalid_transition', 'A new case must start with a create event.');
    }
    return handleCreate(event, ctx);
  }
  if (event.type === 'create') {
    return caseErr('invalid_transition', 'Case already exists.');
  }
  if (TERMINAL_CASE_STATES.includes(current.status)) {
    return caseErr('terminal_state', `Case in terminal state "${current.status}" accepts no events.`);
  }
  const spec = findCaseTransition(current.status, event.type);
  if (!spec) {
    return caseErr(
      'invalid_transition',
      `Event "${event.type}" is not valid from state "${current.status}".`,
    );
  }

  const base: Omit<CaseRecord, 'status'> = {
    ...current,
    version: current.version + 1,
    updatedAt: ctx.now,
  };

  switch (event.type) {
    case 'submit': {
      if (!isReporter(current, ctx.actor)) {
        return caseErr('forbidden_actor', 'Only the reporter can submit this draft.');
      }
      if (!ctx.actor.emailVerified) {
        return caseErr('email_not_verified', 'Email must be verified to submit a report.');
      }
      return okTransition({ ...base, status: 'submitted' }, event, ctx);
    }
    case 'withdraw': {
      if (!isReporter(current, ctx.actor)) {
        return caseErr('forbidden_actor', 'Only the reporter can withdraw a report.');
      }
      return okTransition({ ...base, status: 'withdrawn' }, event, ctx);
    }
    case 'expire': {
      const limitDays = current.status === 'draft' ? DRAFT_EXPIRY_DAYS : NEEDS_INFO_EXPIRY_DAYS;
      const anchor = current.status === 'draft' ? current.createdAt : (current.needsInfoAt ?? current.updatedAt);
      if (ctx.now - anchor < limitDays * DAY_MS) {
        return caseErr('not_yet_expired', `Case has not reached the ${limitDays}-day expiry window.`);
      }
      return okTransition({ ...base, status: 'closed' }, event, ctx);
    }
    case 'triage':
    case 'start_review': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      return okTransition({ ...base, status: spec.to }, event, ctx);
    }
    case 'request_info': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      return okTransition({ ...base, status: 'needs_info', needsInfoAt: ctx.now }, event, ctx);
    }
    case 'provide_info': {
      if (!isReporter(current, ctx.actor)) {
        return caseErr('forbidden_actor', 'Only the reporter can provide requested information.');
      }
      if (!ctx.actor.emailVerified) {
        return caseErr('email_not_verified', 'Email must be verified.');
      }
      let nextNarrative = current.narrative;
      if (event.narrative !== undefined) {
        const res = sanitizeNarrative(event.narrative);
        if (!res.ok) return res;
        nextNarrative = res.value;
      }
      let nextEvidence = current.evidence;
      if (event.evidence !== undefined) {
        const res = sanitizeEvidence(event.evidence);
        if (!res.ok) return res;
        nextEvidence = [...current.evidence, ...res.value].slice(0, 20);
      }
      return okTransition(
        { ...base, status: 'submitted', narrative: nextNarrative, evidence: nextEvidence },
        event,
        ctx,
      );
    }
    case 'reject': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      const errReason = ensureDecisionReason(event.rationaleCode, event.reason);
      if (errReason) return err(errReason);
      return okTransition(
        {
          ...base,
          status: 'rejected',
          rationaleCode: event.rationaleCode,
          decisionReason: event.reason,
        },
        event,
        ctx,
      );
    }
    case 'uphold': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      const errReason = ensureDecisionReason(event.rationaleCode, event.reason);
      if (errReason) return err(errReason);
      const strong = current.evidence.some(isStrongEvidence);
      const multiReporter = current.distinctReporterHashes.length >= 2;
      if (!strong && !multiReporter) {
        return caseErr(
          'insufficient_evidence',
          'Upholding requires at least one strong evidence item or two distinct reporters.',
        );
      }
      return okTransition(
        {
          ...base,
          status: 'upheld',
          upheldBy: ctx.actor.uidHash,
          rationaleCode: event.rationaleCode,
          decisionReason: event.reason,
        },
        event,
        ctx,
      );
    }
    case 'publish': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      if (current.upheldBy === undefined || current.upheldBy === ctx.actor.uidHash) {
        return caseErr(
          'four_eyes_required',
          'Publishing requires a different moderator than the one who upheld the report.',
        );
      }
      return okTransition(
        {
          ...base,
          status: 'published',
          publishedBy: ctx.actor.uidHash,
          publishedAt: ctx.now,
          listedAt: current.listedAt ?? ctx.now,
        },
        event,
        ctx,
      );
    }
    case 'appeal': {
      if (ctx.actor.role !== 'company') {
        return caseErr('forbidden_actor', 'Only a company actor can appeal a listing.');
      }
      if (!companyDomainMatchesCase(current, ctx.actor)) {
        return caseErr(
          'domain_mismatch',
          'Appealing company must have a verified domain matching a listed identifier.',
        );
      }
      if (
        current.publishedAt === undefined ||
        ctx.now - current.publishedAt > APPEAL_WINDOW_DAYS * DAY_MS
      ) {
        return caseErr('appeal_window_closed', 'Appeals must be filed within 30 days of publish.');
      }
      return okTransition({ ...base, status: 'appealed', appealedAt: ctx.now }, event, ctx);
    }
    case 'grant_appeal':
    case 'reject_appeal': {
      const errMod = ensureModeratorNotReporter(current, ctx.actor);
      if (errMod) return err(errMod);
      if (ctx.actor.uidHash === current.upheldBy || ctx.actor.uidHash === current.publishedBy) {
        return caseErr(
          'four_eyes_required',
          'Appeal must be decided by a moderator who took no part in upholding or publishing.',
        );
      }
      const errReason = ensureDecisionReason(event.rationaleCode, event.reason);
      if (errReason) return err(errReason);
      return okTransition(
        {
          ...base,
          status: event.type === 'grant_appeal' ? 'delisted' : 'published',
          appealReviewedBy: ctx.actor.uidHash,
          ...(event.type === 'reject_appeal' ? { appealReviewed: true } : {}),
          rationaleCode: event.rationaleCode,
          decisionReason: event.reason,
        },
        event,
        ctx,
      );
    }
  }
}

/** Folds a sequence of recorded case events into the resulting `CaseRecord`. */
export function replay(
  events: readonly { readonly event: CaseEvent; readonly ctx: CaseContext }[],
): Result<CaseRecord, CaseError> {
  const [first, ...rest] = events;
  if (!first) {
    return caseErr('invalid_payload', 'Cannot replay an empty event stream.');
  }
  const init = applyCaseEvent(null, first.event, first.ctx);
  if (!init.ok) return init;
  let state = init.value.case;
  for (const item of rest) {
    const res = applyCaseEvent(state, item.event, item.ctx);
    if (!res.ok) return res;
    state = res.value.case;
  }
  return ok(state);
}
