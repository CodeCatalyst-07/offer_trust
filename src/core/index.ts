// Pure domain logic: explains risk signals in offer letters and verifies them against issuer
// records. No I/O, no clock, no randomness. Imports only src/shared (and tldts).
export { analyzeOffer, type AnalyzeDeps, type AnalyzeInput } from './analyze.js';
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
  extractIdentifiers,
  identifierHash,
  type Identifier,
  type IdentifierKind,
} from './identifiers.js';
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
