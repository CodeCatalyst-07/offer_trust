import type {
  AnalysisResult,
  Flag,
  OfferFields,
  ReceivedVia,
  Role,
  VerificationResult,
} from '../shared/index.js';
import { decideAction } from './actions/index.js';
import {
  duplicateFlags,
  findDuplicates,
  summarizeDocument,
  type KnownDocumentSummary,
} from './duplicates/index.js';
import { senderDomainOf } from './identifiers.js';
import { RULESET, type Ruleset } from './ruleset/index.js';
import { buildContext, runRules, type KnownBadIdentifier } from './rules/index.js';
import {
  bandFor,
  deriveHardStops,
  scoreFlags,
  sortFlags,
  validateLlmFlags,
} from './scoring/index.js';
import { evidenceText } from './text/evidence-text.js';
import { normalizeText } from './text/normalize.js';
import { skeletonHash } from './text/skeleton.js';
import { verifyOffer, type IssuerRecord, type RegisteredTemplate } from './verification/index.js';

export interface AnalyzeInput {
  /** The letter text, as read from the document or pasted. */
  readonly text: string;
  /** Fields extracted from the letter. */
  readonly fields: OfferFields;
  readonly role: Role;
  readonly receivedVia?: ReceivedVia;
  /** Id for this document in duplicate findings. */
  readonly documentId?: string;
  /** Hash of the uploaded file, when there is one. */
  readonly fileHash?: string;
  /** What the issuer registered for this letter, if the caller found a record. */
  readonly issuerRecord?: IssuerRecord;
  readonly registeredTemplates?: readonly RegisteredTemplate[];
  readonly knownDocuments?: readonly KnownDocumentSummary[];
  readonly knownBadIdentifiers?: readonly KnownBadIdentifier[];
  /** Domains that organisations have verified as theirs. */
  readonly verifiedDomains?: readonly string[];
  /** The letter claims to come from the user's own organisation (hr and company roles). */
  readonly ownOrganisationLetter?: boolean;
  /** Fields the user has confirmed after a `needs_confirmation` result. They count as full confidence. */
  readonly confirmedFields?: readonly string[];
  /** Flags proposed by a language model. Each is checked before it counts. */
  readonly llmFlags?: readonly unknown[];
}

export interface AnalyzeDeps {
  /** The current time in milliseconds since 1970. Core never reads the clock itself. */
  readonly now: number;
  /** Secret for keyed hashes of codes, names and contact details. */
  readonly pepper: string;
  readonly ruleset?: Ruleset;
}

const PAYMENT_FLAGS = new Set(['payment_demand', 'fake_check_overpayment']);

function domainsOf(input: AnalyzeInput): string[] {
  return [
    ...(input.verifiedDomains ?? []),
    ...(input.issuerRecord?.verifiedDomains ?? []),
    ...(input.registeredTemplates ?? []).flatMap((t) => t.verifiedDomains),
  ];
}

/**
 * Explains the risk signals in an offer letter and verifies it against issuer records.
 *
 * normalize, then verify, then find duplicates, then run the rules, then score, then choose
 * the next action. Pure and deterministic: the same input and deps always give the same result.
 */
export function analyzeOffer(input: AnalyzeInput, deps: AnalyzeDeps): AnalysisResult {
  const ruleset = deps.ruleset ?? RULESET;
  const normalized = normalizeText(input.text);
  const analyzable = normalized.text.length >= ruleset.thresholds.minAnalyzableChars;
  const eligible = normalized.text.length >= ruleset.thresholds.minTemplateChars;

  const verification: VerificationResult = analyzable
    ? verifyOffer({
        fields: input.fields,
        skeletonHash: eligible ? skeletonHash(normalized.text, input.fields) : '',
        skeletonEligible: eligible,
        senderDomain: senderDomainOf(input.fields.senderEmail),
        issuerRecord: input.issuerRecord,
        templates: input.registeredTemplates ?? [],
        pepper: deps.pepper,
        confirmBeforeMismatch: ruleset.verification.confirmBeforeMismatch,
        confirmedFields: new Set(input.confirmedFields ?? []),
      })
    : { status: 'unverified', reasons: ['too_short'], diffs: [] };
  const trusted =
    verification.status === 'verified' ||
    (verification.status === 'unverified' &&
      verification.reasons.includes('template_known_domain'));

  const ctx = buildContext({
    evidence: evidenceText(input.text),
    fields: input.fields,
    verification,
    knownBad: input.knownBadIdentifiers ?? [],
    verifiedDomains: domainsOf(input),
    role: input.role,
    receivedVia: input.receivedVia ?? 'unknown',
    now: deps.now,
    pepper: deps.pepper,
    ruleset,
  });

  const current = summarizeDocument({
    id: input.documentId ?? 'current',
    text: normalized.text,
    fields: input.fields,
    pepper: deps.pepper,
    fileHash: input.fileHash,
    issuerVerified: verification.status === 'verified',
  });
  const duplicates = findDuplicates(current, input.knownDocuments ?? []);
  const llm = validateLlmFlags(input.llmFlags ?? [], ctx.source, ruleset.scoring);

  const flags: Flag[] = sortFlags([
    ...runRules(ctx),
    ...duplicateFlags(duplicates, trusted, ctx.source),
    ...llm.kept,
  ]);
  const { score } = scoreFlags(flags, ruleset.scoring);
  const hardStops = deriveHardStops(flags);
  const band = bandFor(score, hardStops, ruleset.scoring);

  const action = decideAction({
    role: input.role,
    verification: verification.status,
    band,
    paymentDemanded: flags.some((f) => f.source === 'rule' && PAYMENT_FLAGS.has(f.id)),
    ownOrganisationLetter: input.ownOrganisationLetter ?? false,
    claimsLackEvidence: llm.dropped > 0,
    needsConfirmation: verification.reasons.includes('needs_confirmation'),
    tooShort: !analyzable,
  });
  if (!action.ok) throw new Error(action.error);

  return {
    flags,
    score,
    band,
    hardStops,
    verification,
    duplicates,
    action: action.value,
    rulesetVersion: ruleset.version,
    truncated: normalized.truncated,
  };
}
