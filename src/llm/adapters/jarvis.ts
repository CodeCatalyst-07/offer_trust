import { err, ok, type Result } from '../../shared/index.js';
import {
  llmError,
  scrubSecrets,
  type LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
  type ProviderHttpOptions,
} from '../types.js';

export interface JarvisProviderOptions extends ProviderHttpOptions {
  readonly apiKey: string;
  readonly baseUrl?: string;
  readonly model?: string;
}

interface JarvisChatCompletionResponse {
  readonly id?: string;
  readonly choices?: readonly {
    readonly index?: number;
    readonly message?: {
      readonly role?: string;
      readonly content?: string;
    };
    readonly finish_reason?: string;
  }[];
  readonly usage?: {
    readonly prompt_tokens?: number;
    readonly completion_tokens?: number;
    readonly total_tokens?: number;
  };
}

export class JarvisProvider implements LlmProvider {
  readonly id = 'jarvis';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(opts: JarvisProviderOptions) {
    this.apiKey = opts.apiKey;
    this.baseUrl = (opts.baseUrl ?? 'https://models.jarvislabs.net/v1').replace(/\/+$/, '');
    this.model = opts.model ?? 'gemma-4-31b-it';
    this.fetchFn = opts.fetch ?? globalThis.fetch;
  }

  async complete(
    req: LlmRequest,
    opts: { signal: AbortSignal },
  ): Promise<Result<LlmResponse, LlmError>> {
    if (!this.apiKey) {
      return err(llmError('auth', 'JARVISLABS_API_KEY is not configured'));
    }

    const messages = [
      ...(req.system ? [{ role: 'system', content: req.system }] : []),
      { role: 'user', content: req.user },
    ];

    const body = {
      model: this.model,
      messages,
      max_tokens: req.maxTokens ?? 2500,
      temperature: req.temperature ?? 0.0,
      chat_template_kwargs: {
        enable_thinking: false,
      },
    };

    const url = `${this.baseUrl}/chat/completions`;

    try {
      const res = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: opts.signal,
      });

      if (!res.ok) {
        const status = res.status;
        const rawText = await res.text().catch(() => '');
        const scrubbed = scrubSecrets(rawText, [this.apiKey]);

        if (status === 401 || status === 403) {
          return err(llmError('auth', `Jarvis authorization failed (${status}): ${scrubbed}`));
        }
        if (status === 429) {
          return err(llmError('rate_limited', `Jarvis rate limit exceeded (429): ${scrubbed}`));
        }
        if (status >= 500) {
          return err(llmError('upstream', `Jarvis server error (${status}): ${scrubbed}`));
        }
        return err(llmError('upstream', `Jarvis unexpected error response (${status}): ${scrubbed}`));
      }

      const json = (await res.json()) as JarvisChatCompletionResponse;
      const content = json.choices?.[0]?.message?.content;

      if (typeof content !== 'string' || content.trim().length === 0) {
        return err(llmError('invalid_output', 'Jarvis returned an empty or missing completion'));
      }

      const usage = json.usage
        ? {
            promptTokens: json.usage.prompt_tokens,
            completionTokens: json.usage.completion_tokens,
            totalTokens: json.usage.total_tokens,
          }
        : undefined;

      return ok({
        text: content,
        usage,
        raw: json,
      });
    } catch (error: unknown) {
      if (opts.signal.aborted) {
        return err(llmError('timeout', 'Jarvis request timed out or was aborted', error));
      }
      const rawMsg = error instanceof Error ? error.message : String(error);
      const scrubbed = scrubSecrets(rawMsg, [this.apiKey]);
      if (/network|fetch|econnrefused|enotfound|etimedout/i.test(scrubbed)) {
        return err(llmError('network', `Jarvis network error: ${scrubbed}`, error));
      }
      return err(llmError('upstream', `Jarvis request failed: ${scrubbed}`, error));
    }
  }
}
