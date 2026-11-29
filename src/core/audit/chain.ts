import {
  err,
  ok,
  type AuditAction,
  type AuditCheckpoint,
  type AuditEntry,
  type AuditSubjectType,
  type AuditVerifyReason,
  type Result,
  type Role,
} from '../../shared/index.js';
import { sha256Hex } from '../hash.js';
import { canonicalJson } from './canonical.js';

export interface AuditEntryInput {
  readonly streamId: string;
  readonly actor: {
    readonly uidHash: string;
    readonly role: Role;
  };
  readonly action: AuditAction;
  readonly subject: {
    readonly type: AuditSubjectType;
    readonly id: string;
  };
  readonly detailsHash?: string;
  readonly details?: unknown;
}

export type AuditErrorKind =
  | 'invalid_input'
  | 'stream_mismatch'
  | 'time_regression'
  | 'empty_chain'
  | 'invalid_chain';

export interface AuditError {
  readonly kind: AuditErrorKind;
  readonly message: string;
}

export type AuditVerifyResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly firstBadIndex: number; readonly reason: AuditVerifyReason };

const SHA256_RE = /^[0-9a-f]{64}$/u;

/** Deterministic genesis predecessor hash for a stream. */
export function genesisPrevHash(streamId: string): string {
  return sha256Hex(`offertrust:genesis:${streamId.normalize('NFC')}`);
}

/** Computes the canonical SHA-256 hash of an audit entry (excluding `hash`). */
export function computeEntryHash(entry: Omit<AuditEntry, 'hash'>): Result<string, AuditError> {
  const canon = canonicalJson(entry);
  if (!canon.ok) {
    return err({ kind: 'invalid_input', message: canon.error.message });
  }
  return ok(sha256Hex(canon.value));
}

/** Hashes arbitrary JSON details deterministically using canonicalJson. */
export function hashAuditDetails(details: unknown): Result<string, AuditError> {
  const canon = canonicalJson(details);
  if (!canon.ok) {
    return err({ kind: 'invalid_input', message: canon.error.message });
  }
  return ok(sha256Hex(canon.value));
}

/**
 * Appends a new hash-chained entry to an existing stream head (`AuditEntry` or `AuditCheckpoint`)
 * or starts a new stream when `head === null`.
 */
export function appendEntry(
  head: AuditEntry | AuditCheckpoint | null,
  input: AuditEntryInput,
  now: number,
): Result<AuditEntry, AuditError> {
  if (!Number.isInteger(now) || now < 0) {
    return err({ kind: 'invalid_input', message: 'Timestamp `now` must be a non-negative integer.' });
  }
  if (input.streamId.trim().length === 0 || input.subject.id.trim().length === 0) {
    return err({ kind: 'invalid_input', message: 'streamId and subject.id must be non-empty.' });
  }
  if (!SHA256_RE.test(input.actor.uidHash)) {
    return err({ kind: 'invalid_input', message: 'actor.uidHash must be a 64-char hex digest.' });
  }

  let detailsHash = input.detailsHash;
  if (detailsHash === undefined) {
    const hashed = hashAuditDetails(input.details ?? {});
    if (!hashed.ok) return hashed;
    detailsHash = hashed.value;
  } else if (!SHA256_RE.test(detailsHash)) {
    return err({ kind: 'invalid_input', message: 'detailsHash must be a 64-char hex digest.' });
  }

  let seq = 1;
  let prevHash = genesisPrevHash(input.streamId);
  if (head !== null) {
    if (head.streamId !== input.streamId) {
      return err({
        kind: 'stream_mismatch',
        message: `Head streamId "${head.streamId}" does not match "${input.streamId}".`,
      });
    }
    if (now < head.at) {
      return err({
        kind: 'time_regression',
        message: `Entry timestamp ${now} precedes head timestamp ${head.at}.`,
      });
    }
    seq = ('headSeq' in head ? head.headSeq : head.seq) + 1;
    prevHash = 'headHash' in head ? head.headHash : head.hash;
  }

  const body: Omit<AuditEntry, 'hash'> = {
    v: 1,
    streamId: input.streamId,
    seq,
    at: now,
    actor: { uidHash: input.actor.uidHash, role: input.actor.role },
    action: input.action,
    subject: { type: input.subject.type, id: input.subject.id },
    detailsHash,
    prevHash,
  };
  const hashRes = computeEntryHash(body);
  if (!hashRes.ok) return hashRes;
  return ok({ ...body, hash: hashRes.value });
}

function entryBody(entry: AuditEntry): Omit<AuditEntry, 'hash'> {
  return {
    v: entry.v,
    streamId: entry.streamId,
    seq: entry.seq,
    at: entry.at,
    actor: entry.actor,
    action: entry.action,
    subject: entry.subject,
    detailsHash: entry.detailsHash,
    prevHash: entry.prevHash,
  };
}

/**
 * Verifies an audit chain against genesis, sequence continuity, non-decreasing timestamps,
 * predecessor links, entry hashes, and an optional external checkpoint.
 */
export function verifyChain(
  entries: readonly AuditEntry[],
  opts: { readonly expectedHead?: AuditCheckpoint } = {},
): AuditVerifyResult {
  if (entries.length === 0) {
    if (opts.expectedHead !== undefined) {
      return { ok: false, firstBadIndex: 0, reason: 'truncated' };
    }
    return { ok: true };
  }

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    if (i === 0) {
      if (entry.seq !== 1) return { ok: false, firstBadIndex: 0, reason: 'seq_gap' };
      if (entry.prevHash !== genesisPrevHash(entry.streamId)) {
        return { ok: false, firstBadIndex: 0, reason: 'genesis_mismatch' };
      }
    } else {
      const prev = entries[i - 1];
      if (entry.streamId !== prev?.streamId || entry.prevHash !== prev.hash) {
        return { ok: false, firstBadIndex: i, reason: 'prev_mismatch' };
      }
      if (entry.seq !== prev.seq + 1) {
        return { ok: false, firstBadIndex: i, reason: 'seq_gap' };
      }
      if (entry.at < prev.at) {
        return { ok: false, firstBadIndex: i, reason: 'time_regression' };
      }
    }
    const recomputed = computeEntryHash(entryBody(entry));
    if (!recomputed.ok || recomputed.value !== entry.hash) {
      return { ok: false, firstBadIndex: i, reason: 'hash_mismatch' };
    }
  }

  if (opts.expectedHead !== undefined) {
    const last = entries[entries.length - 1];
    if (!last) return { ok: false, firstBadIndex: 0, reason: 'truncated' };
    if (last.streamId !== opts.expectedHead.streamId) {
      return { ok: false, firstBadIndex: entries.length - 1, reason: 'prev_mismatch' };
    }
    if (last.seq < opts.expectedHead.headSeq) {
      return { ok: false, firstBadIndex: entries.length - 1, reason: 'truncated' };
    }
    if (last.seq > opts.expectedHead.headSeq) {
      return { ok: false, firstBadIndex: entries.length - 1, reason: 'seq_gap' };
    }
    if (last.hash !== opts.expectedHead.headHash) {
      return { ok: false, firstBadIndex: entries.length - 1, reason: 'hash_mismatch' };
    }
  }

  return { ok: true };
}

/** Creates a checkpoint from a verified non-empty audit chain. */
export function checkpoint(entries: readonly AuditEntry[]): Result<AuditCheckpoint, AuditError> {
  if (entries.length === 0) {
    return err({ kind: 'empty_chain', message: 'Cannot create a checkpoint from an empty chain.' });
  }
  const verified = verifyChain(entries);
  if (!verified.ok) {
    return err({
      kind: 'invalid_chain',
      message: `Chain verification failed at index ${verified.firstBadIndex}: ${verified.reason}.`,
    });
  }
  const last = entries[entries.length - 1];
  if (!last) {
    return err({ kind: 'empty_chain', message: 'Cannot create a checkpoint from an empty chain.' });
  }
  return ok({
    streamId: last.streamId,
    headSeq: last.seq,
    headHash: last.hash,
    at: last.at,
  });
}
