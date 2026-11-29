import type { DuplicateKind, Flag, DuplicateFinding } from '../../shared/index.js';
import { assertNever } from '../../shared/index.js';
import { leadingQuote, makeFlag, type EvidenceSource } from '../flags.js';

function signalFor(kind: DuplicateKind): string | null {
  switch (kind) {
    case 'exact_file':
    case 'exact_text':
      return 'duplicate_exact';
    case 'near_duplicate':
      return 'duplicate_near';
    case 'same_letter_different_candidate':
      return 'same_letter_other_candidate';
    case 'scam_kit':
      return 'scam_kit_template';
    case 'reused_contact':
      return 'reused_contact';
    case 'same_candidate_other_company':
      return null;
    default:
      return assertNever(kind, 'duplicate kind');
  }
}

/**
 * Turns duplicate findings into risk flags. Informational findings never become flags, and
 * nothing becomes a flag when the issuer is trusted (verified, or a registered template sent
 * from one of the organisation's verified domains). Duplication never counts against a verified issuer.
 */
export function duplicateFlags(
  findings: readonly DuplicateFinding[],
  trustedIssuer: boolean,
  source: EvidenceSource,
): Flag[] {
  if (trustedIssuer) return [];
  const flags: Flag[] = [];
  const done = new Set<string>();
  for (const f of findings) {
    const id = f.informational ? null : signalFor(f.kind);
    if (id === null || done.has(id)) continue;
    done.add(id);
    const flag = makeFlag(source, id, [{ field: 'text', quote: leadingQuote(source.text) }]);
    if (flag) flags.push(flag);
  }
  return flags;
}
