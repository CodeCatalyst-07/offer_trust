import type { Result } from '../../shared/index.js';
import type { LlmError, LlmErrorKind, LlmProvider, LlmRequest, LlmResponse } from '../types.js';

const FALLBACK_ELIGIBLE_KINDS = new Set<LlmErrorKind>(['rate_limited', 'upstream', 'network']);

export class FallbackProvider implements LlmProvider {
  readonly id: string;
  readonly primary: LlmProvider;
  readonly secondary: LlmProvider;

  constructor(primary: LlmProvider, secondary: LlmProvider) {
    this.primary = primary;
    this.secondary = secondary;
    this.id = `${primary.id}+fallback:${secondary.id}`;
  }

  async complete(
    req: LlmRequest,
    opts: { signal: AbortSignal },
  ): Promise<Result<LlmResponse, LlmError>> {
    const first = await this.primary.complete(req, opts);
    if (first.ok) {
      return first;
    }

    if (FALLBACK_ELIGIBLE_KINDS.has(first.error.kind) && !opts.signal.aborted) {
      return this.secondary.complete(req, opts);
    }

    return first;
  }
}
