import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CASE_EVENT_TYPES,
  DRAFT_EXPIRY_DAYS,
  NEEDS_INFO_EXPIRY_DAYS,
  applyCaseEvent,
  buildCaseIdentifier,
  isStrongEvidence,
  matchRegistry,
  replay,
  toPublicRegistryEntry,
  type CaseActor,
  type CaseContext,
  type CaseEvent,
  type PepperSet,
} from '../../src/core/index.js';
import { identifierHash } from '../../src/core/identifiers.js';
import { registryHit } from '../../src/core/rules/registry-hit.js';
import {
  CASE_STATES,
  TERMINAL_CASE_STATES,
  caseRecordSchema,
  publicRegistryEntrySchema,
  type CaseRecord,
  type EvidenceItem,
} from '../../src/shared/index.js';
import { PEPPER, ctxFor } from './helpers/context.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 3, 1);
const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);
const HASH_R1 = '1'.repeat(64);
const HASH_R2 = '2'.repeat(64);
const HASH_MOD_A = '3'.repeat(64);
const HASH_MOD_B = '4'.repeat(64);
const HASH_MOD_C = '5'.repeat(64);

const PEPPERS: PepperSet = {
  activeKid: 'k1',
  keys: { k1: Buffer.from('0123456789abcdef0123456789abcdef').toString('base64') },
};

const reporter: CaseActor = { uidHash: HASH_R1, role: 'candidate', emailVerified: true };
const unverifiedReporter: CaseActor = { uidHash: HASH_R1, role: 'candidate', emailVerified: false };
const modA: CaseActor = { uidHash: HASH_MOD_A, role: 'moderator', emailVerified: true };
const modB: CaseActor = { uidHash: HASH_MOD_B, role: 'moderator', emailVerified: true };
const modC: CaseActor = { uidHash: HASH_MOD_C, role: 'moderator', emailVerified: true };
const modReporter: CaseActor = { uidHash: HASH_R1, role: 'moderator', emailVerified: true };
const companyOwner: CaseActor = {
  uidHash: '6'.repeat(64),
  role: 'company',
  emailVerified: true,
  verifiedDomains: ['evil-recruiter.test'],
};
const otherCompany: CaseActor = {
  uidHash: '7'.repeat(64),
  role: 'company',
  emailVerified: true,
  verifiedDomains: ['unrelated.test'],
};

const strongReceipt: EvidenceItem = {
  type: 'payment_receipt_hash',
  sha256: HASH_A,
  redactedExcerpt: 'Paid INR 5,000 registration fee',
  approxDate: '2026-03-15',
};

const weakChat: EvidenceItem = {
  type: 'chat_excerpt',
  sha256: HASH_B,
  redactedExcerpt: 'Asked to pay quickly',
  approxDate: '2026-03-15',
};

const domainId = (() => {
  const res = buildCaseIdentifier('domain', 'evil-recruiter.test', PEPPERS);
  if (!res.ok) throw new Error(res.error.message);
  return res.value;
})();

const emailId = (() => {
  const res = buildCaseIdentifier('email', 'scammer@evil-recruiter.test', PEPPERS);
  if (!res.ok) throw new Error(res.error.message);
  return res.value;
})();

function makeCreateEvent(
  evidence: readonly EvidenceItem[] = [strongReceipt],
  extraReporterHashes: readonly string[] = [],
): Extract<CaseEvent, { type: 'create' }> {
  return {
    type: 'create',
    category: 'advance_fee',
    identifiers: [emailId, domainId],
    narrative: 'Asked for PAN ABCDE1234F and OTP 482910 with fee.',
    evidence,
    extraReporterHashes,
  };
}

function step(
  current: CaseRecord | null,
  event: CaseEvent,
  actor: CaseActor,
  at: number,
  log?: { event: CaseEvent; ctx: CaseContext }[],
): CaseRecord {
  const ctx: CaseContext = { actor, now: at, id: 'case-1' };
  const res = applyCaseEvent(current, event, ctx);
  if (!res.ok) throw new Error(`${res.error.kind}: ${res.error.message}`);
  log?.push({ event, ctx });
  return res.value.case;
}

function stateIn(target: (typeof CASE_STATES)[number]): CaseRecord {
  let c = step(null, makeCreateEvent(), reporter, NOW);
  if (target === 'draft') return c;
  if (target === 'withdrawn') return step(c, { type: 'withdraw' }, reporter, NOW + 100);
  if (target === 'closed') {
    return step(c, { type: 'expire' }, modA, NOW + DRAFT_EXPIRY_DAYS * DAY_MS);
  }
  c = step(c, { type: 'submit' }, reporter, NOW + 100);
  if (target === 'submitted') return c;
  c = step(c, { type: 'triage' }, modA, NOW + 200);
  if (target === 'triage') return c;
  if (target === 'needs_info') return step(c, { type: 'request_info' }, modA, NOW + 300);
  c = step(c, { type: 'start_review' }, modA, NOW + 300);
  if (target === 'under_review') return c;
  if (target === 'rejected') {
    return step(
      c,
      { type: 'reject', rationaleCode: 'NO_BASIS', reason: 'Insufficient factual basis in report.' },
      modA,
      NOW + 400,
    );
  }
  c = step(
    c,
    { type: 'uphold', rationaleCode: 'ADV_FEE', reason: 'Confirmed receipt for advance hiring fee.' },
    modA,
    NOW + 400,
  );
  if (target === 'upheld') return c;
  c = step(c, { type: 'publish' }, modB, NOW + 500);
  if (target === 'published') return c;
  c = step(c, { type: 'appeal' }, companyOwner, NOW + 600);
  if (target === 'appealed') return c;
  return step(
    c,
    { type: 'grant_appeal', rationaleCode: 'VERIFIED_ERR', reason: 'Domain ownership confirmed by company.' },
    modC,
    NOW + 700,
  );
}

describe('case creation, redaction, and basic guards', () => {
  it('requires email-verified reporter and automatically redacts narrative and excerpts', () => {
    const fail = applyCaseEvent(null, makeCreateEvent(), {
      actor: unverifiedReporter,
      now: NOW,
      id: 'case-1',
    });
    expect(fail.ok).toBe(false);
    if (!fail.ok) expect(fail.error.kind).toBe('email_not_verified');

    const created = step(null, makeCreateEvent(), reporter, NOW);
    expect(created.narrative).not.toContain('ABCDE1234F');
    expect(created.narrative).toContain('[REDACTED:pan]');
    expect(created.narrative).toContain('[REDACTED:otp]');
    expect(caseRecordSchema.safeParse(created).success).toBe(true);

    // buildCaseIdentifier for phone, company_name, cin, and error paths
    expect(buildCaseIdentifier('phone', '9876543210', PEPPERS)).toMatchObject({
      ok: true,
      value: { kind: 'phone', display: '+9*********10' },
    });
    expect(buildCaseIdentifier('company_name', 'Acme Pvt Ltd', PEPPERS)).toMatchObject({
      ok: true,
      value: { kind: 'company_name', display: 'acme' },
    });
    expect(buildCaseIdentifier('cin', 'U72900PN2015PTC000101', PEPPERS).ok).toBe(true);
    expect(buildCaseIdentifier('phone', 'bad', PEPPERS).ok).toBe(false);
    expect(
      buildCaseIdentifier('domain', 'acme.test', { activeKid: 'bad', keys: {} }).ok,
    ).toBe(false);

    // isStrongEvidence variants
    expect(isStrongEvidence(strongReceipt)).toBe(true);
    expect(isStrongEvidence({ ...weakChat, type: 'check_report_ref', quoteHash: HASH_A })).toBe(
      true,
    );
    expect(isStrongEvidence({ ...weakChat, type: 'check_report_ref' })).toBe(false);
    expect(isStrongEvidence({ ...weakChat, type: 'letter_excerpt_hash', matchesScamKit: true })).toBe(
      true,
    );
    expect(isStrongEvidence({ ...weakChat, type: 'letter_excerpt_hash' })).toBe(false);

    // Validation errors for create, provide_info, reject, replay
    expect(
      applyCaseEvent(null, { type: 'submit' }, { actor: reporter, now: NOW, id: 'case-1' }).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(created, makeCreateEvent(), { actor: reporter, now: NOW, id: 'case-1' }).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        null,
        { ...makeCreateEvent(), identifiers: [] },
        { actor: reporter, now: NOW, id: 'case-1' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        null,
        { ...makeCreateEvent(), narrative: 'x'.repeat(2001) },
        { actor: reporter, now: NOW, id: 'case-1' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        null,
        {
          ...makeCreateEvent([{ ...weakChat, redactedExcerpt: 'x'.repeat(501) }]),
        },
        { actor: reporter, now: NOW, id: 'case-1' },
      ).ok,
    ).toBe(false);
    expect(replay([]).ok).toBe(false);
    expect(
      replay([{ event: { type: 'submit' }, ctx: { actor: reporter, now: NOW, id: 'case-1' } }]).ok,
    ).toBe(false);
  });

  it('enforces four-eyes, moderator != reporter, and evidence threshold for uphold', () => {
    const weak = step(null, makeCreateEvent([weakChat]), reporter, NOW);
    const sub = step(weak, { type: 'submit' }, reporter, NOW + 100);
    const tri = step(sub, { type: 'triage' }, modA, NOW + 200);
    const rev = step(tri, { type: 'start_review' }, modA, NOW + 300);

    // Moderator who is also the reporter cannot review.
    const selfMod = applyCaseEvent(sub, { type: 'triage' }, { actor: modReporter, now: NOW + 250, id: 'case-1' });
    expect(selfMod.ok).toBe(false);
    if (!selfMod.ok) expect(selfMod.error.kind).toBe('conflict_of_interest');

    // Weak evidence + 1 reporter (even if repeated) cannot uphold.
    const failWeak = applyCaseEvent(
      rev,
      { type: 'uphold', rationaleCode: 'FEE', reason: 'Detailed reason over twenty characters long.' },
      { actor: modA, now: NOW + 400, id: 'case-1' },
    );
    expect(failWeak.ok).toBe(false);
    if (!failWeak.ok) expect(failWeak.error.kind).toBe('insufficient_evidence');

    // Two distinct reporters with weak evidence CAN uphold, and duplicate reporter id counts once.
    const twoReporters = step(null, makeCreateEvent([weakChat], [HASH_R1, HASH_R2]), reporter, NOW);
    expect(twoReporters.distinctReporterHashes).toEqual([HASH_R1, HASH_R2]);
    const rSub = step(twoReporters, { type: 'submit' }, reporter, NOW + 100);
    const rTri = step(rSub, { type: 'triage' }, modA, NOW + 200);
    const rRev = step(rTri, { type: 'start_review' }, modA, NOW + 300);
    const upheld = step(
      rRev,
      { type: 'uphold', rationaleCode: 'MULTI', reason: 'Corroborated by two distinct reporters.' },
      modA,
      NOW + 400,
    );

    // Same moderator A cannot publish (four-eyes).
    const sameModPub = applyCaseEvent(upheld, { type: 'publish' }, { actor: modA, now: NOW + 500, id: 'case-1' });
    expect(sameModPub.ok).toBe(false);
    if (!sameModPub.ok) expect(sameModPub.error.kind).toBe('four_eyes_required');

    // Moderator B can publish.
    const published = step(upheld, { type: 'publish' }, modB, NOW + 500);
    expect(published.status).toBe('published');
  });

  it('handles needs_info 14-day expiry, draft 30-day expiry, and appeals by verified company domain', () => {
    const needs = stateIn('needs_info');
    expect(
      applyCaseEvent(needs, { type: 'expire' }, { actor: modA, now: NOW + 13 * DAY_MS, id: 'case-1' }).ok,
    ).toBe(false);
    const closed = step(needs, { type: 'expire' }, modA, NOW + (NEEDS_INFO_EXPIRY_DAYS + 1) * DAY_MS);
    expect(closed.status).toBe('closed');

    // Appeal rules: wrong domain rejected, expired window rejected, modA/modB rejected, modC allowed.
    const pub = stateIn('published');
    expect(
      applyCaseEvent(pub, { type: 'appeal' }, { actor: otherCompany, now: NOW + 1000, id: 'case-1' }).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(pub, { type: 'appeal' }, { actor: companyOwner, now: NOW + 32 * DAY_MS, id: 'case-1' }).ok,
    ).toBe(false);

    const appealed = step(pub, { type: 'appeal' }, companyOwner, NOW + 2 * DAY_MS);
    expect(appealed.status).toBe('appealed');

    for (const badMod of [modA, modB]) {
      const res = applyCaseEvent(
        appealed,
        { type: 'reject_appeal', rationaleCode: 'STILL_BAD', reason: 'Evidence remains valid after appeal.' },
        { actor: badMod, now: NOW + 3 * DAY_MS, id: 'case-1' },
      );
      expect(res.ok).toBe(false);
    }

    const rejectedAppeal = step(
      appealed,
      { type: 'reject_appeal', rationaleCode: 'STILL_BAD', reason: 'Independent review confirms evidence.' },
      modC,
      NOW + 3 * DAY_MS,
    );
    expect(rejectedAppeal.status).toBe('published');
    expect(rejectedAppeal.appealReviewed).toBe(true);

    // Additional guard branches: unverified submit/provide_info, short rationale, early draft expiry
    const draft = stateIn('draft');
    expect(
      applyCaseEvent(draft, { type: 'submit' }, { actor: unverifiedReporter, now: NOW + 1, id: 'c' }).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(draft, { type: 'expire' }, { actor: modA, now: NOW + 5 * DAY_MS, id: 'c' }).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        needs,
        { type: 'provide_info', narrative: 'More details' },
        { actor: unverifiedReporter, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        needs,
        { type: 'provide_info', narrative: 'x'.repeat(2001) },
        { actor: reporter, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        needs,
        { type: 'provide_info', evidence: [{ ...weakChat, redactedExcerpt: 'x'.repeat(501) }] },
        { actor: reporter, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
    const rev = stateIn('under_review');
    expect(
      applyCaseEvent(
        rev,
        { type: 'reject', rationaleCode: '', reason: 'Valid length reason over twenty chars.' },
        { actor: modA, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        rev,
        { type: 'reject', rationaleCode: 'CODE', reason: 'too short' },
        { actor: modA, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
    const pub2 = stateIn('published');
    const app2 = step(pub2, { type: 'appeal' }, companyOwner, NOW + 2 * DAY_MS);
    expect(
      applyCaseEvent(
        app2,
        { type: 'grant_appeal', rationaleCode: 'OK', reason: 'short' },
        { actor: modC, now: NOW + 3 * DAY_MS, id: 'c' },
      ).ok,
    ).toBe(false);
    expect(
      applyCaseEvent(
        null,
        { type: 'create', category: 'advance_fee', identifiers: [domainId], narrative: 'Scam report without extra reporters.', evidence: [] },
        { actor: reporter, now: NOW, id: 'c2' },
      ).ok,
    ).toBe(true);
    expect(
      applyCaseEvent(
        { ...needs, needsInfoAt: undefined },
        { type: 'expire' },
        { actor: modA, now: NOW + 30 * DAY_MS, id: 'c' },
      ).ok,
    ).toBe(true);
    expect(
      applyCaseEvent(
        rev,
        { type: 'uphold', rationaleCode: '', reason: 'short' },
        { actor: modA, now: NOW + 400, id: 'c' },
      ).ok,
    ).toBe(false);
  });
});

describe('exhaustive state x event x role matrix and properties', () => {
  const roles: readonly CaseActor[] = [reporter, modA, modB, modC, companyOwner];
  const sampleEvents: readonly CaseEvent[] = [
    makeCreateEvent(),
    { type: 'submit' },
    { type: 'triage' },
    { type: 'request_info' },
    { type: 'provide_info', narrative: 'More details' },
    { type: 'start_review' },
    { type: 'reject', rationaleCode: 'NO_EVID', reason: 'Not enough verifiable evidence.' },
    { type: 'uphold', rationaleCode: 'ADV_FEE', reason: 'Receipt confirms advance payment.' },
    { type: 'publish' },
    { type: 'appeal' },
    { type: 'grant_appeal', rationaleCode: 'ERR', reason: 'Company proved mistake in report.' },
    { type: 'reject_appeal', rationaleCode: 'CONFIRMED', reason: 'Listing remains justified.' },
    { type: 'withdraw' },
    { type: 'expire' },
  ];

  it('rejects all events on terminal states across every actor and event type', () => {
    for (const term of TERMINAL_CASE_STATES) {
      const c = stateIn(term);
      for (const ev of sampleEvents) {
        for (const actor of roles) {
          const res = applyCaseEvent(c, ev, { actor, now: NOW + 100 * DAY_MS, id: 'case-1' });
          expect(res.ok, `${term} + ${ev.type} by ${actor.role}`).toBe(false);
        }
      }
    }
  });

  it('covers every state x event x role cleanly without throwing', () => {
    expect(sampleEvents.map((e) => e.type).sort()).toEqual([...CASE_EVENT_TYPES].sort());
    for (const st of CASE_STATES) {
      const c = stateIn(st);
      for (const ev of sampleEvents) {
        for (const actor of roles) {
          const res = applyCaseEvent(c, ev, { actor, now: NOW + 5 * DAY_MS, id: 'case-1' });
          if (res.ok) expect(caseRecordSchema.safeParse(res.value.case).success).toBe(true);
        }
      }
    }
  });

  it('replay equals folding applyCaseEvent one by one', () => {
    const log: { event: CaseEvent; ctx: CaseContext }[] = [];
    let c: CaseRecord | null = step(null, makeCreateEvent(), reporter, NOW, log);
    c = step(c, { type: 'submit' }, reporter, NOW + 100, log);
    c = step(c, { type: 'triage' }, modA, NOW + 200, log);
    c = step(c, { type: 'request_info' }, modA, NOW + 300, log);
    c = step(c, { type: 'provide_info', evidence: [weakChat] }, reporter, NOW + 400, log);
    c = step(c, { type: 'triage' }, modA, NOW + 500, log);
    c = step(c, { type: 'start_review' }, modA, NOW + 600, log);
    c = step(
      c,
      { type: 'uphold', rationaleCode: 'FEE', reason: 'Strong receipt matches payment claim.' },
      modA,
      NOW + 700,
      log,
    );
    c = step(c, { type: 'publish' }, modB, NOW + 800, log);

    const replayed = replay(log);
    expect(replayed).toEqual({ ok: true, value: c });
  });

  it('property: random event fuzz never yields an invalid state or published without two moderators', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            event: fc.constantFrom(...sampleEvents),
            actor: fc.constantFrom(...roles),
            deltaDays: fc.integer({ min: 0, max: 35 }),
          }),
          { maxLength: 20 },
        ),
        (steps) => {
          let clock = NOW;
          let current = step(null, makeCreateEvent(), reporter, clock);
          for (const s of steps) {
            clock += s.deltaDays * DAY_MS + 1000;
            const res = applyCaseEvent(current, s.event, {
              actor: s.actor,
              now: clock,
              id: 'case-1',
            });
            if (res.ok) {
              current = res.value.case;
              expect(caseRecordSchema.safeParse(current).success).toBe(true);
              if (current.status === 'published') {
                expect(current.upheldBy).toBeDefined();
                expect(current.publishedBy).toBeDefined();
                expect(current.upheldBy).not.toBe(current.publishedBy);
              }
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('public registry projection and registryHit integration', () => {
  it('projects only published and appealed cases using a strict whitelist with no private fields', () => {
    for (const st of CASE_STATES) {
      const c = stateIn(st);
      const proj = toPublicRegistryEntry(c);
      if (st === 'published' || st === 'appealed') {
        expect(proj.ok).toBe(true);
        if (!proj.ok) continue;
        expect(publicRegistryEntrySchema.safeParse(proj.value).success).toBe(true);
        expect(proj.value.status).toBe(st === 'appealed' ? 'listed_under_appeal' : 'listed');
        expect(proj.value.notice).toBe('Listed after moderator review of submitted evidence.');
        expect(proj.value.identifierDisplay).toBe('sc***@evil-recruiter.test');
        expect(Object.keys(proj.value).sort()).toEqual([
          'category',
          'id',
          'identifierDisplay',
          'identifierKind',
          'listedAt',
          'notice',
          'status',
        ]);
        const json = JSON.stringify(proj.value);
        expect(json).not.toContain(HASH_R1);
        expect(json).not.toContain(HASH_MOD_A);
        expect(json).not.toContain(HASH_MOD_B);
        expect(json).not.toContain('scammer@evil-recruiter.test');
        expect(json).not.toContain('Asked for PAN');
        expect(json).not.toContain('Paid INR 5,000');
      } else {
        expect(proj.ok).toBe(false);
      }
    }

    // Also verify phone and domain masking/display in public projection
    const phoneIdRes = buildCaseIdentifier('phone', '9876543210', PEPPERS);
    if (!phoneIdRes.ok) throw new Error('phone');
    const pubPhone = { ...stateIn('published'), identifiers: [phoneIdRes.value] };
    expect(toPublicRegistryEntry(pubPhone)).toMatchObject({
      ok: true,
      value: { identifierKind: 'phone', identifierDisplay: '+9*********10' },
    });
    const pubDomain = { ...stateIn('published'), identifiers: [domainId] };
    expect(toPublicRegistryEntry(pubDomain)).toMatchObject({
      ok: true,
      value: { identifierKind: 'domain', identifierDisplay: 'evil-recruiter.test' },
    });
    expect(toPublicRegistryEntry({ ...stateIn('published'), identifiers: [] }).ok).toBe(false);

    // Defensive masking when unmasked display is passed and fallback listedAt
    const unmaskedEmail = {
      ...stateIn('published'),
      listedAt: undefined,
      publishedAt: undefined,
      identifiers: [{ ...emailId, display: 'raw@evil.test' }],
    };
    expect(toPublicRegistryEntry(unmaskedEmail)).toMatchObject({
      ok: true,
      value: { identifierDisplay: 'r***@evil.test', listedAt: unmaskedEmail.updatedAt },
    });
    const unmaskedPhone = {
      ...stateIn('published'),
      identifiers: [{ ...phoneIdRes.value, display: '9876543210' }],
    };
    expect(toPublicRegistryEntry(unmaskedPhone)).toMatchObject({
      ok: true,
      value: { identifierDisplay: '+9*********10' },
    });

    // Deduplication in matchRegistry
    expect(
      matchRegistry(
        [{ kind: 'domain', hash: domainId.digest.digest }],
        [
          { kind: 'domain', hash: domainId.digest.digest, status: 'listed' },
          { kind: 'domain', hash: domainId.digest.digest, status: 'listed' },
        ],
      ),
    ).toHaveLength(1);
  });

  it('plugs into registryHit via KnownBadIdentifier from 2.1a', () => {
    const letterText = 'Write to hr@acme.test to confirm your offer.';
    const ctx = ctxFor(letterText, { senderEmail: 'hr@acme.test' });
    const hitsBefore = registryHit(ctx);
    expect(hitsBefore).toEqual([]);

    // Use matchRegistry with listed, listed_under_appeal, and delisted entries.
    const badHash = (() => {
      const res = buildCaseIdentifier('email', 'hr@acme.test', PEPPERS);
      return res.ok ? res.value.digest.digest : '';
    })();
    const matchedListed = matchRegistry(
      [{ kind: 'email', hash: badHash }],
      [{ kind: 'email', hash: badHash, status: 'listed' }],
    );
    expect(matchedListed).toEqual([{ kind: 'email', hash: badHash, status: 'blacklisted' }]);

    const matchedAppeal = matchRegistry(
      [{ kind: 'email', hash: badHash }],
      [{ kind: 'email', hash: badHash, status: 'listed_under_appeal' }],
    );
    expect(matchedAppeal).toEqual([{ kind: 'email', hash: badHash, status: 'under_review' }]);

    const matchedDelisted = matchRegistry(
      [{ kind: 'email', hash: badHash }],
      [{ kind: 'email', hash: badHash, status: 'delisted' }],
    );
    expect(matchedDelisted).toEqual([{ kind: 'email', hash: badHash, status: 'cleared' }]);

    // Verify KnownBadIdentifier from matchRegistry plugs directly into registryHit!
    const ruleHash = identifierHash(PEPPER, 'email', 'hr@acme.test');
    const badForRule = matchRegistry(
      [{ kind: 'email', hash: ruleHash }],
      [{ kind: 'email', hash: ruleHash, status: 'listed' }],
    );
    const ctxWithBad = ctxFor(letterText, { senderEmail: 'hr@acme.test' }, { knownBad: badForRule });
    expect(registryHit(ctxWithBad).map((f) => f.id)).toEqual(['registry_blacklisted']);

    const appealForRule = matchRegistry(
      [{ kind: 'email', hash: ruleHash }],
      [{ kind: 'email', hash: ruleHash, status: 'listed_under_appeal' }],
    );
    const ctxAppeal = ctxFor(letterText, { senderEmail: 'hr@acme.test' }, { knownBad: appealForRule });
    expect(registryHit(ctxAppeal)).toEqual([]);
  });
});
