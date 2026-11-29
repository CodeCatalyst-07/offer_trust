import type { VerificationReason, VerificationResult } from '../../shared/index.js';
import { hashIssuerCode, validateIssuerCode } from '../issuer-code/index.js';
import { parseHost } from '../net/host.js';
import { diffFields } from './compare.js';
import type { RegisteredTemplate, VerifyInput } from './types.js';

function registrable(domain: string): string | null {
  const parsed = parseHost(domain);
  return parsed.ok ? parsed.value.registrableDomain : null;
}

const hasDomain = (template: RegisteredTemplate, senderDomain: string): boolean =>
  template.verifiedDomains.some((d) => registrable(d) === senderDomain);

function codeProblem(input: VerifyInput, codeHash: string): VerificationReason | null {
  const code = input.fields.issuerCode;
  if (code === undefined || code.trim() === '') return 'code_absent';
  const valid = validateIssuerCode(code);
  if (!valid.ok) return valid.error.kind === 'misread' ? 'code_misread' : 'code_malformed';
  return hashIssuerCode(code, input.pepper) === codeHash ? null : 'code_not_matching';
}

/**
 * Compares the letter with what the issuer registered.
 *
 * 1. An issuer record exists, the code is valid and matches, and every field matches: verified.
 * 2. An issuer record exists but the code is missing or wrong, or a field differs and the
 *    extraction of that field is trusted: mismatch, with the differences. This is a hard stop.
 *    A difference only in fields read with low confidence is unverified (`needs_confirmation`),
 *    never a mismatch, until the user confirms those fields.
 * 3. No record, but the letter matches a registered template and the sender's domain is not
 *    one of that organisation's verified domains: mismatch (impersonation).
 * 4. No record and the sender's domain is verified for the matched template: unverified, and
 *    not flagged. One verified issuer sending a template to many candidates is normal.
 * 5. Otherwise: unverified. Only the risk assessment applies.
 */
export function verifyOffer(input: VerifyInput): VerificationResult {
  const record = input.issuerRecord;
  if (record) {
    const reasons: VerificationReason[] = [];
    const problem = codeProblem(input, record.codeHash);
    if (problem !== null) reasons.push(problem);
    const diffs = diffFields(input.fields, record.fields, {
      confirmLevels: input.confirmBeforeMismatch ?? [],
      confirmed: input.confirmedFields ?? new Set(),
    });
    const firm = diffs.filter((d) => d.needsConfirmation !== true);
    if (firm.length > 0) reasons.push('fields_differ');
    if (reasons.length === 0 && diffs.length === 0) {
      return { status: 'verified', reasons: ['matched'], diffs: [], matchedOrgKey: record.orgKey };
    }
    if (reasons.length === 0) {
      // Every difference is in a field that was read with low confidence. Ask, do not accuse.
      return {
        status: 'unverified',
        reasons: ['needs_confirmation'],
        diffs,
        matchedOrgKey: record.orgKey,
      };
    }
    return { status: 'mismatch', reasons, diffs, matchedOrgKey: record.orgKey };
  }

  const matches = input.skeletonEligible
    ? input.templates
        .filter((t) => t.skeletonHash === input.skeletonHash)
        .sort((a, b) => (a.orgKey < b.orgKey ? -1 : 1))
    : [];
  const first = matches[0];
  if (first === undefined || input.senderDomain === null) {
    return { status: 'unverified', reasons: ['no_record'], diffs: [] };
  }
  const sender = input.senderDomain;
  const trusted = matches.find((t) => hasDomain(t, sender));
  if (trusted) {
    return {
      status: 'unverified',
      reasons: ['template_known_domain'],
      diffs: [],
      matchedOrgKey: trusted.orgKey,
    };
  }
  return { status: 'mismatch', reasons: ['impersonation'], diffs: [], matchedOrgKey: first.orgKey };
}
