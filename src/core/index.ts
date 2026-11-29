// Pure domain logic: explains risk signals in offer letters and verifies them against issuer
// records. No I/O, no clock, no randomness. Imports only src/shared (and tldts).
export { analyzeOffer, type AnalyzeDeps, type AnalyzeInput } from './analyze.js';
export {
  appendEntry,
  canonicalJson,
  checkpoint,
  computeEntryHash,
  genesisPrevHash,
  hashAuditDetails,
  verifyChain,
  type AuditEntryInput,
  type AuditError,
  type AuditErrorKind,
  type AuditVerifyResult,
  type CanonicalError,
  type CanonicalErrorKind,
} from './audit/index.js';
export {
  APPEAL_WINDOW_DAYS,
  CASE_EVENT_TYPES,
  CASE_TRANSITIONS,
  DRAFT_EXPIRY_DAYS,
  MAX_EXCERPT_CHARS,
  MAX_NARRATIVE_CHARS,
  MIN_DECISION_REASON_CHARS,
  NEEDS_INFO_EXPIRY_DAYS,
  applyCaseEvent,
  buildCaseIdentifier,
  findCaseTransition,
  isStrongEvidence,
  matchRegistry,
  renderCaseStatesDoc,
  replay,
  toPublicRegistryEntry,
  type CaseActor,
  type CaseAuditAction,
  type CaseAuditRecord,
  type CaseContext,
  type CaseError,
  type CaseErrorKind,
  type CaseEvent,
  type CaseEventType,
  type CaseTransitionSpec,
  type HashedIdentifier,
  type RegistryLookupEntry,
} from './cases/index.js';
export {
  applyGranularity,
  CONSENT_POLICY,
  CONSENT_POLICY_DATA,
  consentPolicySchema,
  createConsentRequest,
  DAY_MS,
  evaluateAccess,
  niceStepUp,
  parseConsentPolicy,
  purposeAllowsField,
  transitionConsent,
  type ConsentAccessRequest,
  type ConsentActor,
  type ConsentAuditAction,
  type ConsentAuditEvent,
  type ConsentError,
  type ConsentErrorKind,
  type ConsentEvent,
  type ConsentPolicy,
  type CreateConsentRequestInput,
  type EvaluateAccessInput,
  type GranularityError,
  type GranularityOutput,
  type GranularityParams,
  type OfferConsentStatus,
} from './consent/index.js';
export {
  decideAction,
  outcomeRows,
  renderOutcomesDoc,
  type ActionContext,
  type OutcomeRow,
} from './actions/index.js';
export {
  candidateKey,
  claimedIssuerKey,
  duplicateFlags,
  findDuplicates,
  summarizeDocument,
  type KnownDocumentSummary,
} from './duplicates/index.js';
export {
  displayDomain,
  emailAddress,
  extractIdentifiers,
  identifierHash,
  maskEmail,
  maskPhone,
  normalizeIdentifier,
  senderDomainOf,
  type Identifier,
  type IdentifierError,
  type IdentifierErrorKind,
  type IdentifierKind,
  type NormalizedIdentifier,
} from './identifiers.js';
export {
  hashIdentifier,
  hashIdentifierWithKid,
  keyedHash,
  lookupDigests,
  validatePepperSet,
  type KeyedDigest,
  type PepperError,
  type PepperErrorKind,
  type PepperSet,
} from './keyed-hash.js';
export {
  isValidLuhn,
  isValidVerhoeff,
  redactSensitive,
  type RedactOptions,
  type RedactResult,
} from './redact.js';
export { evidenceHolds, evidenceSource, makeFlag, resolveEvidence } from './flags.js';
export {
  formatIssuerCode,
  generateIssuerCode,
  hashIssuerCode,
  normalizeIssuerCode,
  validateIssuerCode,
  type IssuerCodeError,
} from './issuer-code/index.js';
export { MAX_INPUT_CHARS, type RandomSource } from './limits.js';
export {
  RULES,
  runRules,
  type KnownBadIdentifier,
  type Rule,
  type RuleContext,
} from './rules/index.js';
export {
  renderRulesDoc,
  RULESET,
  RULESET_VERSION,
  ruleSource,
  type Ruleset,
} from './ruleset/index.js';
export { bandFor, deriveHardStops, scoreFlags, validateLlmFlags } from './scoring/index.js';
export {
  canonicalTextHash,
  evidenceText,
  findQuote,
  normalizeText,
  skeletonHash,
  skeletonize,
} from './text/index.js';
export {
  diffFields,
  verifyOffer,
  type IssuerRecord,
  type RegisteredTemplate,
} from './verification/index.js';
