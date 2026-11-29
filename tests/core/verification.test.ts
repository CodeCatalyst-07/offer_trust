import { describe, expect, it } from 'vitest';
import { canonicalIsoDate, epochMs, parseIsoDate, weekdayOf } from '../../src/core/dates.js';
import { hashIssuerCode } from '../../src/core/issuer-code/index.js';
import {
  diffFields,
  verifyOffer,
  type IssuerRecord,
  type RegisteredTemplate,
  type VerifyInput,
} from '../../src/core/verification/index.js';
import {
  VALID_ISSUER_CODES,
  withBadCheckCharacter,
} from '../../scripts/lib/fixtures/issuer-codes.js';
import type { OfferFields } from '../../src/shared/index.js';

const PEPPER = 'test-pepper';
const CODE = VALID_ISSUER_CODES[0];

const fields: OfferFields = {
  candidateName: 'Asha Rao',
  companyName: 'Acme Technologies',
  roleTitle: 'Software Engineer',
  currency: 'INR',
  baseSalary: 1200000,
  totalCompensation: 1400000,
  payComponents: [
    { name: 'Basic', amount: 800000, period: 'annual' },
    { name: 'HRA', amount: 400000, period: 'annual' },
  ],
  offerDate: '2026-03-02',
  joiningDate: '2026-04-01',
  acceptanceDeadline: '2026-03-16',
  signatoryName: 'R. Menon',
  registrationNumber: 'U12345AB2020PTC000001',
  issuerCode: CODE,
};

const record: IssuerRecord = {
  orgKey: 'acme',
  codeHash: hashIssuerCode(CODE, PEPPER),
  fields: { ...fields, issuerCode: undefined },
  verifiedDomains: ['acme.test'],
};

const base: VerifyInput = {
  fields,
  skeletonHash: 'skel-1',
  skeletonEligible: true,
  senderDomain: 'acme.test',
  issuerRecord: record,
  templates: [],
  pepper: PEPPER,
};

describe('verifyOffer with an issuer record', () => {
  it('is verified when the code is valid and every field matches', () => {
    expect(verifyOffer(base)).toEqual({
      status: 'verified',
      reasons: ['matched'],
      diffs: [],
      matchedOrgKey: 'acme',
    });
  });

  it('accepts a code typed with different spacing and case', () => {
    const noisy = { ...fields, issuerCode: CODE.toLowerCase().replaceAll('-', ' ') };
    expect(verifyOffer({ ...base, fields: noisy }).status).toBe('verified');
  });

  it.each([
    ['absent', undefined, 'code_absent'],
    ['blank', '   ', 'code_absent'],
    ['misread', withBadCheckCharacter(CODE), 'code_misread'],
    ['malformed', 'ABC', 'code_malformed'],
    ['another valid code', VALID_ISSUER_CODES[1], 'code_not_matching'],
  ])('is a mismatch when the code is %s', (_label, issuerCode, reason) => {
    const result = verifyOffer({ ...base, fields: { ...fields, issuerCode } });
    expect(result.status).toBe('mismatch');
    expect(result.reasons).toEqual([reason]);
    expect(result.matchedOrgKey).toBe('acme');
  });

  it('is a mismatch, with the difference, when one field differs', () => {
    const result = verifyOffer({ ...base, fields: { ...fields, baseSalary: 1500000 } });
    expect(result).toEqual({
      status: 'mismatch',
      reasons: ['fields_differ'],
      diffs: [{ field: 'baseSalary', presented: 1500000, expected: 1200000 }],
      matchedOrgKey: 'acme',
    });
  });

  it('reports a bad code and a differing field together', () => {
    const result = verifyOffer({
      ...base,
      fields: { ...fields, issuerCode: undefined, joiningDate: '2026-05-01' },
    });
    expect(result.reasons).toEqual(['code_absent', 'fields_differ']);
  });

  it('is a mismatch even when the sender domain is unknown', () => {
    expect(
      verifyOffer({ ...base, senderDomain: null, fields: { ...fields, issuerCode: undefined } })
        .status,
    ).toBe('mismatch');
  });
});

describe('low-confidence extraction never causes a hard stop', () => {
  const wrongSalary: OfferFields = { ...fields, baseSalary: 1500000 };
  const lowSalary: OfferFields = { ...wrongSalary, confidence: { baseSalary: 'low' } };
  const highSalary: OfferFields = { ...wrongSalary, confidence: { baseSalary: 'high' } };
  const policy = { confirmBeforeMismatch: ['low'] as const };

  it('asks for confirmation when a differing field was read with low confidence', () => {
    const result = verifyOffer({ ...base, fields: lowSalary, ...policy });
    expect(result.status).toBe('unverified');
    expect(result.reasons).toEqual(['needs_confirmation']);
    expect(result.diffs).toEqual([
      { field: 'baseSalary', presented: 1500000, expected: 1200000, needsConfirmation: true },
    ]);
    expect(result.matchedOrgKey).toBe('acme');
  });

  it('is a mismatch once the user confirms the same field', () => {
    const result = verifyOffer({
      ...base,
      fields: lowSalary,
      ...policy,
      confirmedFields: new Set(['baseSalary']),
    });
    expect(result.status).toBe('mismatch');
    expect(result.reasons).toEqual(['fields_differ']);
    expect(result.diffs[0]?.needsConfirmation).toBeUndefined();
  });

  it('is a mismatch, as before, when the differing field was read with high confidence', () => {
    expect(verifyOffer({ ...base, fields: highSalary, ...policy }).status).toBe('mismatch');
  });

  it('treats a field with no confidence entry as before unless the ruleset says otherwise', () => {
    expect(verifyOffer({ ...base, fields: wrongSalary, ...policy }).status).toBe('mismatch');
    expect(
      verifyOffer({ ...base, fields: wrongSalary, confirmBeforeMismatch: ['unknown'] }).status,
    ).toBe('unverified');
  });

  it('does nothing when the ruleset has no confirm levels', () => {
    expect(verifyOffer({ ...base, fields: lowSalary }).status).toBe('mismatch');
  });

  it('is a mismatch when one differing field is firm, and keeps the soft one marked', () => {
    const mixed: OfferFields = {
      ...lowSalary,
      companyName: 'Other Co',
      confidence: { baseSalary: 'low', companyName: 'high' },
    };
    const result = verifyOffer({ ...base, fields: mixed, ...policy });
    expect(result.status).toBe('mismatch');
    expect(result.reasons).toEqual(['fields_differ']);
    expect(result.diffs.map((d) => [d.field, d.needsConfirmation])).toEqual([
      ['companyName', undefined],
      ['baseSalary', true],
    ]);
  });

  it('never softens a wrong issuer code', () => {
    const result = verifyOffer({
      ...base,
      fields: { ...lowSalary, issuerCode: withBadCheckCharacter(CODE) },
      ...policy,
    });
    expect(result.status).toBe('mismatch');
    expect(result.reasons).not.toContain('needs_confirmation');
    expect(result.reasons.some((r) => r.startsWith('code_'))).toBe(true);
  });

  it('still verifies a letter whose fields all match, whatever the confidence', () => {
    const sure: OfferFields = { ...fields, confidence: { baseSalary: 'low' } };
    expect(verifyOffer({ ...base, fields: sure, ...policy }).status).toBe('verified');
  });

  it('marks differences from diffFields with the options given', () => {
    const diffs = diffFields(lowSalary, record.fields, { confirmLevels: ['low'] });
    expect(diffs).toEqual([
      { field: 'baseSalary', presented: 1500000, expected: 1200000, needsConfirmation: true },
    ]);
    expect(
      diffFields(lowSalary, record.fields, {
        confirmLevels: ['low'],
        confirmed: new Set(['baseSalary']),
      }),
    ).toEqual([{ field: 'baseSalary', presented: 1500000, expected: 1200000 }]);
  });
});

describe('diffFields', () => {
  it('ignores case and spacing in names and dates written in another valid form', () => {
    const presented: OfferFields = {
      ...fields,
      candidateName: '  ASHA   rao ',
      companyName: 'acme technologies',
      signatoryName: 'r.  MENON',
    };
    expect(diffFields(presented, record.fields)).toEqual([]);
  });

  it('requires amounts to match exactly', () => {
    expect(diffFields({ ...fields, baseSalary: 1200001 }, record.fields)).toHaveLength(1);
    expect(diffFields({ ...fields, totalCompensation: 1399999 }, record.fields)).toHaveLength(1);
  });

  it('requires the currency to match exactly, apart from case', () => {
    expect(diffFields({ ...fields, currency: 'inr ' }, record.fields)).toEqual([]);
    expect(diffFields({ ...fields, currency: 'USD' }, record.fields)).toEqual([
      { field: 'currency', presented: 'USD', expected: 'INR' },
    ]);
  });

  it('compares pay components as a set, ignoring order and name case', () => {
    const reordered: OfferFields = {
      ...fields,
      payComponents: [
        { name: 'hra', amount: 400000, period: 'annual' },
        { name: 'BASIC', amount: 800000, period: 'annual' },
      ],
    };
    expect(diffFields(reordered, record.fields)).toEqual([]);
    const changed: OfferFields = {
      ...fields,
      payComponents: [{ name: 'Basic', amount: 800000, period: 'annual' }],
    };
    expect(diffFields(changed, record.fields).map((d) => d.field)).toEqual(['payComponents']);
  });

  it('reports a field that the record has and the letter lacks', () => {
    const without = { ...fields, joiningDate: undefined };
    expect(diffFields(without, record.fields)).toEqual([
      { field: 'joiningDate', presented: null, expected: '2026-04-01' },
    ]);
    expect(diffFields({ ...fields, roleTitle: '  ' }, record.fields)[0]?.presented).toBeNull();
    expect(
      diffFields({ ...fields, payComponents: undefined }, record.fields)[0]?.presented,
    ).toBeNull();
  });

  it('only compares fields that the record holds', () => {
    expect(
      diffFields({ ...fields, candidateName: 'Someone Else' }, { baseSalary: 1200000 }),
    ).toEqual([]);
  });

  it('compares an unparsable date as written', () => {
    expect(diffFields({ joiningDate: '2026-02-30' }, { joiningDate: '2026-02-30' })).toEqual([]);
    expect(diffFields({ joiningDate: '2026-02-30' }, { joiningDate: '2026-03-01' })).toHaveLength(
      1,
    );
  });
});

describe('verifyOffer without an issuer record', () => {
  const template: RegisteredTemplate = {
    orgKey: 'acme',
    skeletonHash: 'skel-1',
    verifiedDomains: ['acme.test'],
  };
  const none = { ...base, issuerRecord: undefined, fields: { ...fields, issuerCode: undefined } };

  it('is unverified when there is no record and no template match', () => {
    expect(verifyOffer(none)).toEqual({ status: 'unverified', reasons: ['no_record'], diffs: [] });
    expect(
      verifyOffer({ ...none, templates: [{ ...template, skeletonHash: 'other' }] }).status,
    ).toBe('unverified');
  });

  it('is a mismatch (impersonation) when a registered template is sent from another domain', () => {
    const result = verifyOffer({ ...none, senderDomain: 'acrne.test', templates: [template] });
    expect(result).toEqual({
      status: 'mismatch',
      reasons: ['impersonation'],
      diffs: [],
      matchedOrgKey: 'acme',
    });
  });

  it('does not flag the same template sent to many candidates from a verified domain', () => {
    for (const candidateName of ['Asha Rao', 'Ravi Kumar', 'Meera Iyer']) {
      const result = verifyOffer({
        ...none,
        fields: { ...none.fields, candidateName },
        senderDomain: 'acme.test',
        templates: [template],
      });
      expect(result).toEqual({
        status: 'unverified',
        reasons: ['template_known_domain'],
        diffs: [],
        matchedOrgKey: 'acme',
      });
    }
  });

  it('accepts a subdomain of a verified domain', () => {
    const result = verifyOffer({
      ...none,
      senderDomain: 'acme.test',
      templates: [{ ...template, verifiedDomains: ['https://hr.acme.test'] }],
    });
    expect(result.reasons).toEqual(['template_known_domain']);
  });

  it('cannot call impersonation without a sender domain', () => {
    expect(verifyOffer({ ...none, senderDomain: null, templates: [template] }).status).toBe(
      'unverified',
    );
  });

  it('ignores templates for letters that are too short to match reliably', () => {
    expect(
      verifyOffer({
        ...none,
        skeletonEligible: false,
        senderDomain: 'acrne.test',
        templates: [template],
      }).status,
    ).toBe('unverified');
  });

  it('trusts the template when any matching organisation owns the sender domain', () => {
    const other: RegisteredTemplate = {
      orgKey: 'zeta',
      skeletonHash: 'skel-1',
      verifiedDomains: ['zeta.test'],
    };
    const result = verifyOffer({
      ...none,
      senderDomain: 'zeta.test',
      templates: [template, other],
    });
    expect(result.matchedOrgKey).toBe('zeta');
    expect(result.status).toBe('unverified');
    const lost = verifyOffer({ ...none, senderDomain: 'evil.test', templates: [other, template] });
    expect(lost.matchedOrgKey).toBe('acme');
    expect(lost.status).toBe('mismatch');
  });

  it('ignores a verified domain that cannot be parsed', () => {
    const odd = { ...template, verifiedDomains: ['', 'acme.test'] };
    expect(verifyOffer({ ...none, templates: [odd] }).status).toBe('unverified');
  });
});

describe('dates', () => {
  it('parses real dates and rejects impossible ones', () => {
    expect(parseIsoDate('2026-03-02')).toEqual({ year: 2026, month: 3, day: 2 });
    expect(parseIsoDate('2026-02-30')).toBeNull();
    expect(parseIsoDate('2026-13-01')).toBeNull();
    expect(parseIsoDate('2026-3-2')).toBeNull();
    expect(parseIsoDate('2024-02-29')).not.toBeNull();
    expect(parseIsoDate('2025-02-29')).toBeNull();
  });

  it('finds the weekday, in UTC', () => {
    expect(weekdayOf({ year: 2026, month: 3, day: 2 })).toBe(1); // Monday
    expect(weekdayOf({ year: 2026, month: 3, day: 1 })).toBe(0); // Sunday
  });

  it('gives epoch milliseconds and a canonical form', () => {
    expect(epochMs({ year: 1970, month: 1, day: 2 })).toBe(86_400_000);
    expect(canonicalIsoDate('2026-03-02')).toBe('2026-03-02');
    expect(canonicalIsoDate('nope')).toBeNull();
  });
});
