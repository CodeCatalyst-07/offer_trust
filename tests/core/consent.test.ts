import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  CONSENT_POLICY,
  DAY_MS,
  applyGranularity,
  createConsentRequest,
  evaluateAccess,
  parseConsentPolicy,
  purposeAllowsField,
  transitionConsent,
  type ConsentActor,
  type ConsentEvent,
} from '../../src/core/index.js';
import {
  CONSENT_DENY_REASONS,
  CONSENT_FIELDS,
  CONSENT_PURPOSES,
  CONSENT_STATES,
  ROLES,
  consentAccessDecisionSchema,
  consentGrantSchema,
  type ConsentGrant,
} from '../../src/shared/index.js';

const NOW = Date.UTC(2026, 3, 1);
const candidate: ConsentActor = { uid: 'cand-1', role: 'candidate' };
const otherCandidate: ConsentActor = { uid: 'cand-2', role: 'candidate' };
const hrActor: ConsentActor = { uid: 'hr-1', role: 'hr', orgId: 'org-1' };
const otherHr: ConsentActor = { uid: 'hr-2', role: 'hr', orgId: 'org-2' };
const modActor: ConsentActor = { uid: 'mod-1', role: 'moderator' };

function makeRequest(purpose: ConsentGrant['purpose'] = 'offer_negotiation'): ConsentGrant {
  const fields =
    purpose === 'offer_negotiation'
      ? (['employer_name', 'fixed_pay', 'total_ctc'] as const)
      : (['employer_name', 'designation'] as const);
  const res = createConsentRequest(
    {
      id: 'grant-1',
      grantorUid: candidate.uid,
      granteeId: hrActor.uid,
      granteeType: 'user',
      granteeRole: 'hr',
      offerRef: 'offer-1',
      offerRecordVersion: 2,
      purpose,
      requestedFields: [...fields],
    },
    hrActor,
    NOW,
  );
  if (!res.ok) throw new Error(res.error.message);
  return res.value.state;
}

describe('consent policy', () => {
  it('validates the default policy and forbids compensation for background_check', () => {
    expect(CONSENT_POLICY.defaultGrantDays).toBe(30);
    expect(CONSENT_POLICY.maxGrantDays).toBe(90);
    expect(CONSENT_POLICY.requestTtlDays).toBe(7);
    expect(purposeAllowsField('background_check', 'fixed_pay')).toBe(false);
    expect(purposeAllowsField('background_check', 'variable_pay')).toBe(false);
    expect(purposeAllowsField('background_check', 'total_ctc')).toBe(false);
    expect(purposeAllowsField('offer_negotiation', 'total_ctc')).toBe(true);

    expect(parseConsentPolicy({ version: 'bad' }).ok).toBe(false);
    const bad = structuredClone(CONSENT_POLICY);
    bad.purposeFields.background_check.push('fixed_pay');
    expect(parseConsentPolicy(bad).ok).toBe(false);
  });

  it('rejects wildcard grantees, invalid roles, or fields forbidden by purpose on request', () => {
    expect(
      createConsentRequest(
        {
          id: 'g',
          grantorUid: candidate.uid,
          granteeId: '*',
          granteeType: 'org',
          granteeRole: 'hr',
          offerRef: 'o',
          offerRecordVersion: 1,
          purpose: 'employment_verification',
          requestedFields: ['employer_name'],
        },
        hrActor,
        NOW,
      ).ok,
    ).toBe(false);

    expect(
      createConsentRequest(
        {
          id: 'g',
          grantorUid: candidate.uid,
          granteeId: 'cand-2',
          granteeType: 'user',
          granteeRole: 'candidate',
          offerRef: 'o',
          offerRecordVersion: 1,
          purpose: 'employment_verification',
          requestedFields: ['employer_name'],
        },
        candidate,
        NOW,
      ).ok,
    ).toBe(false);

    const forbidden = createConsentRequest(
      {
        id: 'g',
        grantorUid: candidate.uid,
        granteeId: hrActor.uid,
        granteeType: 'user',
        granteeRole: 'hr',
        offerRef: 'o',
        offerRecordVersion: 1,
        purpose: 'background_check',
        requestedFields: ['total_ctc'],
      },
      hrActor,
      NOW,
    );
    expect(forbidden.ok).toBe(false);
    if (!forbidden.ok) expect(forbidden.error.kind).toBe('policy_forbids_field');

    // Empty fields and mismatched org grantee
    expect(
      createConsentRequest(
        {
          id: 'g',
          grantorUid: candidate.uid,
          granteeId: 'org-1',
          granteeType: 'org',
          granteeRole: 'company',
          offerRef: 'o',
          offerRecordVersion: 1,
          purpose: 'employment_verification',
          requestedFields: [],
        },
        { uid: 'comp-1', role: 'company', orgId: 'org-1' },
        NOW,
      ).ok,
    ).toBe(false);
    expect(
      createConsentRequest(
        {
          id: 'g',
          grantorUid: candidate.uid,
          granteeId: 'org-1',
          granteeType: 'org',
          granteeRole: 'company',
          offerRef: 'o',
          offerRecordVersion: 1,
          purpose: 'employment_verification',
          requestedFields: ['employer_name'],
        },
        { uid: 'comp-1', role: 'company', orgId: 'org-other' },
        NOW,
      ).ok,
    ).toBe(false);
  });
});

describe('consent state machine (exhaustive state x event x actor)', () => {
  const actors: readonly ConsentActor[] = [candidate, otherCandidate, hrActor, otherHr, modActor];
  const events: readonly ConsentEvent[] = [
    { type: 'grant', fields: { employer_name: 'exact', fixed_pay: 'band' } },
    { type: 'deny' },
    { type: 'withdraw' },
    { type: 'revoke' },
    { type: 'expire' },
  ];

  const stateAt = (status: ConsentGrant['status']): ConsentGrant => {
    const req = makeRequest();
    if (status === 'requested') return req;
    if (status === 'denied') {
      const r = transitionConsent(req, { type: 'deny' }, candidate, NOW + 1000);
      if (!r.ok) throw new Error(r.error.message);
      return r.value.state;
    }
    if (status === 'withdrawn') {
      const r = transitionConsent(req, { type: 'withdraw' }, hrActor, NOW + 1000);
      if (!r.ok) throw new Error(r.error.message);
      return r.value.state;
    }
    if (status === 'expired') {
      const r = transitionConsent(req, { type: 'expire' }, candidate, req.expiresAt);
      if (!r.ok) throw new Error(r.error.message);
      return r.value.state;
    }
    const granted = transitionConsent(
      req,
      { type: 'grant', fields: { employer_name: 'exact', fixed_pay: 'band' } },
      candidate,
      NOW + 1000,
    );
    if (!granted.ok) throw new Error(granted.error.message);
    if (status === 'granted') return granted.value.state;
    const revoked = transitionConsent(granted.value.state, { type: 'revoke' }, candidate, NOW + 2000);
    if (!revoked.ok) throw new Error(revoked.error.message);
    return revoked.value.state;
  };

  it('enforces exact state x event x actor rules across all 150 combinations', () => {
    for (const status of CONSENT_STATES) {
      const state = stateAt(status);
      expect(consentGrantSchema.safeParse(state).success).toBe(true);
      for (const event of events) {
        for (const actor of actors) {
          const at = event.type === 'expire' ? state.expiresAt : state.updatedAt + 1000;
          const res = transitionConsent(state, event, actor, at);
          const expectedOk =
            (status === 'requested' &&
              ((event.type === 'grant' && actor.uid === candidate.uid) ||
                (event.type === 'deny' && actor.uid === candidate.uid) ||
                (event.type === 'withdraw' && actor.uid === hrActor.uid) ||
                event.type === 'expire')) ||
            (status === 'granted' &&
              ((event.type === 'revoke' && actor.uid === candidate.uid) ||
                event.type === 'expire'));
          expect(res.ok, `${status} + ${event.type} by ${actor.uid}`).toBe(expectedOk);
          if (res.ok) {
            expect(res.value.state.version).toBe(state.version + 1);
          }
        }
      }
    }
  });

  it('enforces request 7-day expiry, 30-day default and 90-day max grant duration', () => {
    const req = makeRequest();
    expect(req.expiresAt).toBe(NOW + 7 * DAY_MS);
    expect(transitionConsent(req, { type: 'expire' }, hrActor, NOW + 6 * DAY_MS).ok).toBe(false);
    expect(
      transitionConsent(
        req,
        { type: 'grant', fields: { employer_name: 'exact' } },
        candidate,
        req.expiresAt,
      ).ok,
    ).toBe(false);

    const tooLong = transitionConsent(
      req,
      { type: 'grant', fields: { employer_name: 'exact' }, durationDays: 91 },
      candidate,
      NOW + 1000,
    );
    expect(tooLong.ok).toBe(false);

    const defaultGrant = transitionConsent(
      req,
      { type: 'grant', fields: { employer_name: 'exact' } },
      candidate,
      NOW + 1000,
    );
    expect(defaultGrant.ok).toBe(true);
    if (defaultGrant.ok) {
      expect(defaultGrant.value.state.expiresAt).toBe(NOW + 1000 + 30 * DAY_MS);
    }

    // Grant validation branches: empty fields, policy forbids field, field not requested, org withdraw
    expect(
      transitionConsent(req, { type: 'grant', fields: {} }, candidate, NOW + 1000).ok,
    ).toBe(false);
    expect(
      transitionConsent(
        makeRequest('background_check'),
        { type: 'grant', fields: { fixed_pay: 'band' } },
        candidate,
        NOW + 1000,
      ).ok,
    ).toBe(false);
    expect(
      transitionConsent(
        req,
        { type: 'grant', fields: { designation: 'exact' } },
        candidate,
        NOW + 1000,
      ).ok,
    ).toBe(false);

    const orgReq = createConsentRequest(
      {
        id: 'org-g',
        grantorUid: candidate.uid,
        granteeId: 'org-1',
        granteeType: 'org',
        granteeRole: 'company',
        offerRef: 'o',
        offerRecordVersion: 1,
        purpose: 'employment_verification',
        requestedFields: ['employer_name'],
      },
      { uid: 'c1', role: 'company', orgId: 'org-1' },
      NOW,
    );
    expect(orgReq.ok).toBe(true);
    if (orgReq.ok) {
      expect(
        transitionConsent(
          orgReq.value.state,
          { type: 'withdraw' },
          { uid: 'c2', role: 'company', orgId: 'org-1' },
          NOW + 1000,
        ).ok,
      ).toBe(true);
    }
  });

  it('property: random transition sequences never reach an invalid state or fail schema validation', () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            event: fc.constantFrom<ConsentEvent>(
              { type: 'grant', fields: { employer_name: 'exact', fixed_pay: 'band' } },
              { type: 'deny' },
              { type: 'withdraw' },
              { type: 'revoke' },
              { type: 'expire' },
            ),
            actor: fc.constantFrom(...actors),
            deltaMs: fc.integer({ min: 1, max: 40 * DAY_MS }),
          }),
          { maxLength: 12 },
        ),
        (steps) => {
          let current = makeRequest();
          let clock = NOW;
          for (const step of steps) {
            clock += step.deltaMs;
            const res = transitionConsent(current, step.event, step.actor, clock);
            if (res.ok) {
              expect(consentGrantSchema.safeParse(res.value.state).success).toBe(true);
              current = res.value.state;
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe('evaluateAccess', () => {
  const baseReq = makeRequest('offer_negotiation');
  const grantedRes = transitionConsent(
    baseReq,
    { type: 'grant', fields: { employer_name: 'exact', fixed_pay: 'band' } },
    candidate,
    NOW + 1000,
  );
  if (!grantedRes.ok) throw new Error('failed setup');
  const granted = grantedRes.value.state;
  const okOffer = { outcome: 'Verified' as const, recordVersion: 2 };

  it('allows valid access and reaches every single machine-readable deny reason', () => {
    const allow = evaluateAccess({
      grant: granted,
      request: {
        actorUid: hrActor.uid,
        actorRole: 'hr',
        purpose: 'offer_negotiation',
        fields: ['employer_name', 'fixed_pay'],
      },
      now: NOW + 2000,
      offerStatus: okOffer,
    });
    expect(consentAccessDecisionSchema.safeParse(allow).success).toBe(true);
    expect(allow).toEqual({ allow: true, effect: 'allow', reasons: [], grantId: granted.id });

    const seenReasons = new Set<string>();
    const record = (decision: ReturnType<typeof evaluateAccess>) => {
      expect(decision.allow).toBe(false);
      expect(decision.effect).toBe('deny');
      for (const r of decision.reasons) seenReasons.add(r);
    };

    // role_not_allowed + not_grantee
    record(
      evaluateAccess({
        grant: granted,
        request: {
          actorUid: candidate.uid,
          actorRole: 'candidate',
          purpose: 'offer_negotiation',
          fields: ['employer_name'],
        },
        now: NOW + 2000,
        offerStatus: okOffer,
      }),
    );
    // not_granted
    record(
      evaluateAccess({
        grant: baseReq,
        request: {
          actorUid: hrActor.uid,
          actorRole: 'hr',
          purpose: 'offer_negotiation',
          fields: ['employer_name'],
        },
        now: NOW + 2000,
        offerStatus: okOffer,
      }),
    );
    // expired (by clock)
    record(
      evaluateAccess({
        grant: granted,
        request: {
          actorUid: hrActor.uid,
          actorRole: 'hr',
          purpose: 'offer_negotiation',
          fields: ['employer_name'],
        },
        now: granted.expiresAt,
        offerStatus: okOffer,
      }),
    );
    // revoked
    const revoked = transitionConsent(granted, { type: 'revoke' }, candidate, NOW + 2000);
    if (revoked.ok) {
      record(
        evaluateAccess({
          grant: revoked.value.state,
          request: {
            actorUid: hrActor.uid,
            actorRole: 'hr',
            purpose: 'offer_negotiation',
            fields: ['employer_name'],
          },
          now: NOW + 3000,
          offerStatus: okOffer,
        }),
      );
    }
    // field_not_in_scope + purpose_mismatch + policy_forbids_field + offer_not_verified + offer_changed
    record(
      evaluateAccess({
        grant: granted,
        request: {
          actorUid: hrActor.uid,
          actorRole: 'hr',
          purpose: 'background_check',
          fields: ['total_ctc'],
        },
        now: NOW + 2000,
        offerStatus: { outcome: 'Unverified', recordVersion: 3 },
      }),
    );
    // empty fields and org-based grant access
    record(
      evaluateAccess({
        grant: { ...granted, granteeType: 'org', granteeId: 'org-1' },
        request: {
          actorUid: 'u1',
          actorOrgId: 'org-1',
          actorRole: 'company',
          purpose: 'offer_negotiation',
          fields: [],
        },
        now: NOW + 2000,
        offerStatus: okOffer,
      }),
    );

    for (const reason of CONSENT_DENY_REASONS) {
      expect(seenReasons.has(reason), `missing reason ${reason}`).toBe(true);
    }
  });

  it('always denies fields outside the purpose policy, for any role or grant', () => {
    for (const role of ROLES) {
      for (const purpose of CONSENT_PURPOSES) {
        for (const field of CONSENT_FIELDS) {
          if (purposeAllowsField(purpose, field)) continue;
          const decision = evaluateAccess({
            grant: { ...granted, purpose, grantedFields: { [field]: 'exact' } },
            request: { actorUid: hrActor.uid, actorRole: role, purpose, fields: [field] },
            now: NOW + 2000,
            offerStatus: okOffer,
          });
          expect(decision.allow).toBe(false);
          expect(decision.reasons).toContain('policy_forbids_field');
        }
      }
    }
  });
});

describe('applyGranularity (unit and property tests)', () => {
  it('handles exact, band, and meets_threshold and rejects invalid params', () => {
    expect(applyGranularity('Acme', 'exact')).toEqual({
      ok: true,
      value: { kind: 'exact', value: 'Acme' },
    });
    expect(applyGranularity(1200000, 'band')).toEqual({
      ok: true,
      value: { kind: 'band', min: 1200000, max: 1400000, step: 200000 },
    });
    expect(applyGranularity(1200000, 'meets_threshold', { threshold: 1000000 })).toEqual({
      ok: true,
      value: { kind: 'meets_threshold', meets: true },
    });
    expect(applyGranularity(900000, 'meets_threshold', { threshold: 1000000 })).toEqual({
      ok: true,
      value: { kind: 'meets_threshold', meets: false },
    });
    expect(applyGranularity(100, 'meets_threshold').ok).toBe(false);
    expect(applyGranularity(100, 'meets_threshold', { threshold: -1 }).ok).toBe(false);
    expect(applyGranularity(-1, 'meets_threshold', { threshold: 0 }).ok).toBe(false);
    expect(applyGranularity('Acme', 'meets_threshold', { threshold: 1 }).ok).toBe(false);
    expect(applyGranularity('Acme', 'band').ok).toBe(false);
    expect(applyGranularity(-5, 'band').ok).toBe(false);
    expect(applyGranularity(100, 'band', { widenFactor: 0.5 }).ok).toBe(false);
    expect(applyGranularity(Number.POSITIVE_INFINITY, 'exact').ok).toBe(false);
  });

  it('property: band contains value, is never a single point, and widening never narrows', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        fc.double({ min: 1, max: 5, noNaN: true }),
        (val, widen) => {
          const narrowRes = applyGranularity(val, 'band');
          const wideRes = applyGranularity(val, 'band', { widenFactor: widen });
          expect(narrowRes.ok && wideRes.ok).toBe(true);
          if (!narrowRes.ok || !wideRes.ok) return;
          if (narrowRes.value.kind !== 'band' || wideRes.value.kind !== 'band') return;
          const n = narrowRes.value;
          const w = wideRes.value;
          expect(n.min).toBeLessThanOrEqual(val);
          expect(n.max).toBeGreaterThanOrEqual(val);
          expect(n.max).toBeGreaterThan(n.min);
          expect(w.max - w.min).toBeGreaterThanOrEqual(n.max - n.min);
        },
      ),
      { numRuns: 300 },
    );
  });

  it('property: meets_threshold always returns a boolean only', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 100_000_000 }),
        fc.integer({ min: 0, max: 100_000_000 }),
        (val, threshold) => {
          const res = applyGranularity(val, 'meets_threshold', { threshold });
          expect(res.ok).toBe(true);
          if (res.ok && res.value.kind === 'meets_threshold') {
            expect(typeof res.value.meets).toBe('boolean');
            expect(res.value.meets).toBe(val >= threshold);
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
