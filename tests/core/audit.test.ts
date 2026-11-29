import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  appendEntry,
  canonicalJson,
  checkpoint,
  computeEntryHash,
  hashAuditDetails,
  verifyChain,
  type AuditEntryInput,
} from '../../src/core/index.js';
import {
  auditCheckpointSchema,
  auditEntrySchema,
  type AuditEntry,
} from '../../src/shared/index.js';

const NOW = Date.UTC(2026, 3, 1);
const UID_HASH = 'a'.repeat(64);
const STREAM = 'case:case-1';

const baseInput = (action: AuditEntryInput['action'], seqHint: number): AuditEntryInput => ({
  streamId: STREAM,
  actor: { uidHash: UID_HASH, role: 'moderator' },
  action,
  subject: { type: 'case', id: 'case-1' },
  details: { step: seqHint },
});

function buildChain(length = 4): AuditEntry[] {
  const actions: AuditEntryInput['action'][] = [
    'case.created',
    'case.submitted',
    'case.triaged',
    'case.upheld',
    'case.published',
  ];
  const out: AuditEntry[] = [];
  for (let i = 0; i < length; i++) {
    const head = out[out.length - 1] ?? null;
    const res = appendEntry(head, baseInput(actions[i % actions.length] ?? 'case.triaged', i), NOW + i * 1000);
    if (!res.ok) throw new Error(res.error.message);
    out.push(res.value);
  }
  return out;
}

describe('canonicalJson', () => {
  it('sorts keys, normalizes strings to NFC, and rejects undefined and non-finite numbers', () => {
    const a = canonicalJson({ b: 1, a: 'Cafe\u0301', nested: { z: true, y: null } });
    const b = canonicalJson({ nested: { y: null, z: true }, a: 'Caf\u00e9', b: 1 });
    expect(a).toEqual(b);
    expect(a.ok && a.value).toBe('{"a":"Café","b":1,"nested":{"y":null,"z":true}}');

    expect(canonicalJson({ a: undefined }).ok).toBe(false);
    expect(canonicalJson([1, undefined]).ok).toBe(false);
    expect(canonicalJson(Number.NaN).ok).toBe(false);
    expect(canonicalJson(Number.POSITIVE_INFINITY).ok).toBe(false);
    expect(canonicalJson(() => 1).ok).toBe(false);
    expect(canonicalJson(-0)).toEqual({ ok: true, value: '0' });
    expect(canonicalJson([1, 'x', true, null])).toEqual({ ok: true, value: '[1,"x",true,null]' });
    expect(canonicalJson({ ['e\u0301']: 1, ['\u00e9']: 2 }).ok).toBe(true);
  });

  it('property: key order permutation produces identical canonicalJson', () => {
    fc.assert(
      fc.property(
        fc.dictionary(fc.string({ minLength: 1, maxLength: 10 }), fc.jsonValue()),
        (obj) => {
          const reversed = Object.fromEntries(Object.entries(obj).reverse());
          const c1 = canonicalJson(obj);
          const c2 = canonicalJson(reversed);
          expect(c1).toEqual(c2);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('audit hash chain', () => {
  it('builds a valid chain and checkpoint, and appends from checkpoint', () => {
    const chain = buildChain(4);
    for (const entry of chain) {
      expect(auditEntrySchema.safeParse(entry).success).toBe(true);
    }
    expect(verifyChain(chain)).toEqual({ ok: true });
    expect(verifyChain([])).toEqual({ ok: true });

    const cp = checkpoint(chain);
    expect(cp.ok).toBe(true);
    if (!cp.ok) return;
    expect(auditCheckpointSchema.safeParse(cp.value).success).toBe(true);
    expect(verifyChain(chain, { expectedHead: cp.value })).toEqual({ ok: true });

    const next = appendEntry(cp.value, baseInput('case.published', 5), NOW + 5000);
    expect(next.ok).toBe(true);
    if (next.ok) expect(verifyChain([...chain, next.value])).toEqual({ ok: true });
  });

  it('rejects time regression and stream mismatches on appendEntry', () => {
    const chain = buildChain(2);
    const head = chain[1]!;
    const reg = appendEntry(head, baseInput('case.upheld', 3), head.at - 1);
    expect(reg.ok).toBe(false);
    if (!reg.ok) expect(reg.error.kind).toBe('time_regression');

    const diffStream = appendEntry(
      head,
      { ...baseInput('case.upheld', 3), streamId: 'case:other' },
      head.at + 1,
    );
    expect(diffStream.ok).toBe(false);
    if (!diffStream.ok) expect(diffStream.error.kind).toBe('stream_mismatch');

    expect(appendEntry(null, baseInput('case.created', 0), -1).ok).toBe(false);
    expect(appendEntry(null, { ...baseInput('case.created', 0), streamId: ' ' }, NOW).ok).toBe(
      false,
    );
    expect(
      appendEntry(
        null,
        { ...baseInput('case.created', 0), actor: { uidHash: 'bad', role: 'moderator' } },
        NOW,
      ).ok,
    ).toBe(false);
    expect(
      appendEntry(null, { ...baseInput('case.created', 0), detailsHash: 'bad' }, NOW).ok,
    ).toBe(false);
    expect(
      appendEntry(null, { ...baseInput('case.created', 0), details: { bad: undefined } }, NOW).ok,
    ).toBe(false);
    expect(hashAuditDetails({ bad: undefined }).ok).toBe(false);
    expect(
      computeEntryHash({ ...head, detailsHash: undefined as unknown as string }).ok,
    ).toBe(false);
  });

  it('validates checkpoints, extra tail entries, stream mismatch and head hash mismatch', () => {
    const chain = buildChain(3);
    const cp = checkpoint(chain);
    expect(cp.ok).toBe(true);
    if (!cp.ok) return;

    expect(checkpoint([]).ok).toBe(false);
    expect(checkpoint([{ ...chain[0]!, seq: 2 }]).ok).toBe(false);

    expect(
      verifyChain(chain, { expectedHead: { ...cp.value, streamId: 'other' } }),
    ).toEqual({ ok: false, firstBadIndex: 2, reason: 'prev_mismatch' });

    expect(
      verifyChain(chain, { expectedHead: { ...cp.value, headSeq: 2 } }),
    ).toEqual({ ok: false, firstBadIndex: 2, reason: 'seq_gap' });

    expect(
      verifyChain(chain, { expectedHead: { ...cp.value, headHash: 'f'.repeat(64) } }),
    ).toEqual({ ok: false, firstBadIndex: 2, reason: 'hash_mismatch' });
  });

  it('detects tampering with any field, reordering, middle deletion, truncation, and time regression', () => {
    const chain = buildChain(4);
    const cp = checkpoint(chain);
    if (!cp.ok) throw new Error(cp.error.message);

    // Tamper genesis prevHash
    expect(verifyChain([{ ...chain[0]!, prevHash: '0'.repeat(64) }, ...chain.slice(1)])).toEqual({
      ok: false,
      firstBadIndex: 0,
      reason: 'genesis_mismatch',
    });

    // Tamper a field in entry 1 -> hash_mismatch
    expect(
      verifyChain([chain[0]!, { ...chain[1]!, action: 'role.granted' }, ...chain.slice(2)]),
    ).toEqual({
      ok: false,
      firstBadIndex: 1,
      reason: 'hash_mismatch',
    });

    // Tamper entry 0 seq -> seq_gap
    expect(verifyChain([{ ...chain[0]!, seq: 2 }, ...chain.slice(1)])).toEqual({
      ok: false,
      firstBadIndex: 0,
      reason: 'seq_gap',
    });

    // Delete from the middle -> prev_mismatch at index 1
    expect(verifyChain([chain[0]!, chain[2]!, chain[3]!])).toEqual({
      ok: false,
      firstBadIndex: 1,
      reason: 'prev_mismatch',
    });

    // Reorder -> prev_mismatch at index 1
    expect(verifyChain([chain[0]!, chain[2]!, chain[1]!, chain[3]!])).toEqual({
      ok: false,
      firstBadIndex: 1,
      reason: 'prev_mismatch',
    });

    // Truncate without checkpoint passes prefix; with checkpoint fails as truncated
    expect(verifyChain(chain.slice(0, 2))).toEqual({ ok: true });
    expect(verifyChain(chain.slice(0, 2), { expectedHead: cp.value })).toEqual({
      ok: false,
      firstBadIndex: 1,
      reason: 'truncated',
    });
    expect(verifyChain([], { expectedHead: cp.value })).toEqual({
      ok: false,
      firstBadIndex: 0,
      reason: 'truncated',
    });

    // Time regression in stored entry (even with matching prevHash) -> time_regression
    const badTime = appendEntry(chain[0]!, baseInput('case.submitted', 1), chain[0]!.at + 10);
    expect(badTime.ok).toBe(true);
    if (badTime.ok) {
      const regressed: AuditEntry = { ...badTime.value, at: chain[0]!.at - 1 };
      expect(verifyChain([chain[0]!, regressed])).toEqual({
        ok: false,
        firstBadIndex: 1,
        reason: 'time_regression',
      });
    }
  });

  it('property: any single field mutation on any entry is detected by verifyChain', () => {
    const chain = buildChain(5);
    const cp = checkpoint(chain);
    if (!cp.ok) throw new Error(cp.error.message);

    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: chain.length - 1 }),
        fc.constantFrom('seq', 'at', 'action', 'detailsHash', 'prevHash', 'hash', 'streamId'),
        (idx, field) => {
          const copy = chain.map((e) => ({ ...e }));
          const target = copy[idx]!;
          if (field === 'seq') target.seq += 1;
          else if (field === 'at') target.at += 1;
          else if (field === 'action') target.action = 'domain.verified';
          else if (field === 'detailsHash') target.detailsHash = 'f'.repeat(64);
          else if (field === 'prevHash') target.prevHash = 'f'.repeat(64);
          else if (field === 'hash') target.hash = 'f'.repeat(64);
          else target.streamId = 'other:stream';

          const res = verifyChain(copy, { expectedHead: cp.value });
          expect(res.ok).toBe(false);
        },
      ),
      { numRuns: 200 },
    );
  });
});
