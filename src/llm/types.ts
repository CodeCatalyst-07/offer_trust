import type { Result, RiskBand, Severity, VerificationStatus } from '../shared/index.js';

export type LlmErrorKind =
  | 'timeout'
  | 'rate_limited'
  | 'upstream'
  | 'auth'
  | 'invalid_output'
  | 'blocked'
  | 'network';

export interface LlmError {
  readonly kind: LlmErrorKind;
  readonly message: string;
  readonly cause?: unknown;
}

export function llmError(kind: LlmErrorKind, message: string, cause?: unknown): LlmError {
  return { kind, message, cause };
}

export interface LlmRequest {
  readonly system?: string;
  readonly user: string;
  readonly maxTokens?: number;
  readonly temperature?: number;
}

export interface LlmTokenUsage {
  readonly promptTokens?: number;
  readonly completionTokens?: number;
  readonly totalTokens?: number;
}

export interface LlmResponse {
  readonly text: string;
  readonly usage?: LlmTokenUsage;
  readonly raw?: unknown;
}

export interface LlmProvider {
  readonly id: string;
  complete(req: LlmRequest, opts: { signal: AbortSignal }): Promise<Result<LlmResponse, LlmError>>;
}

export interface ProviderHttpOptions {
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
}

export function scrubSecrets(message: string, secrets: readonly (string | undefined)[]): string {
  let clean = message;
  for (const secret of secrets) {
    if (secret && secret.length >= 4) {
      clean = clean.replaceAll(secret, '[REDACTED_SECRET]');
    }
  }
  return clean;
}

export interface ExplainReportInputFlag {
  readonly id: string;
  readonly severity: Severity;
  readonly quote?: string;
  readonly title?: string;
}

export interface ExplainReportInput {
  readonly outcome: VerificationStatus;
  readonly band: RiskBand;
  readonly flags: readonly ExplainReportInputFlag[];
  readonly actionIds: readonly string[];
  readonly language?: 'en' | 'hi';
}

export interface PerFlagExplanation {
  readonly flagId: string;
  readonly text: string;
}

export interface Explanation {
  readonly summary: string;
  readonly perFlag: readonly PerFlagExplanation[];
  readonly nextSteps: readonly string[];
}

export interface ExplainReportResult {
  readonly explanation: Explanation;
  readonly source: 'ai' | 'template';
  readonly lang: 'en' | 'hi';
}
