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

export interface GeminiProviderOptions extends ProviderHttpOptions {
  readonly apiKey: string;
  readonly model?: string;
  readonly baseUrl?: string;
}

interface GeminiCandidate {
  readonly content?: {
    readonly parts?: readonly {
      readonly text?: string;
    }[];
  };
  readonly finishReason?: string;
}

interface GeminiGenerateContentResponse {
  readonly candidates?: readonly GeminiCandidate[];
  readonly promptFeedback?: {
    readonly blockReason?: string;
  };
  readonly usageMetadata?: {
    readonly promptTokenCount?: number;
    readonly candidatesTokenCount?: number;
    readonly totalTokenCount?: number;
  };
}

export class GeminiProvider implements LlmProvider {
  readonly id = 'gemini';
  readonly model: string;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;

  constructor(opts: GeminiProviderOptions) {
    this.apiKey = opts.apiKey;
    this.model = opts.model ?? 'gemini-2.5-flash';
    this.baseUrl = (opts.baseUrl ?? 'https://generativelanguage.googleapis.com/v1beta').replace(
      /\/+$/,
      '',
    );
    this.fetchFn = opts.fetch ?? globalThis.fetch;
  }

  async complete(
    req: LlmRequest,
    opts: { signal: AbortSignal },
  ): Promise<Result<LlmResponse, LlmError>> {
    if (!this.apiKey) {
      return err(llmError('auth', 'GEMINI_API_KEY is not configured'));
    }

    const url = `${this.baseUrl}/models/${encodeURIComponent(this.model)}:generateContent`;

    const body: Record<string, unknown> = {
      contents: [{ parts: [{ text: req.user }] }],
      generationConfig: {
        maxOutputTokens: req.maxTokens ?? 2500,
        temperature: req.temperature ?? 0.0,
        responseMimeType: 'application/json',
      },
    };

    if (req.system) {
      body.system_instruction = { parts: [{ text: req.system }] };
    }

    try {
      const res = await this.fetchFn(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.apiKey,
        },
        body: JSON.stringify(body),
        signal: opts.signal,
      });

      if (!res.ok) {
        const status = res.status;
        const rawText = await res.text().catch(() => '');
        const scrubbed = scrubSecrets(rawText, [this.apiKey]);

        if (status === 401 || status === 403 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(scrubbed)) {
          return err(llmError('auth', `Gemini authentication failed (${status}): ${scrubbed}`));
        }
        if (status === 429 || /RESOURCE_EXHAUSTED/i.test(scrubbed)) {
          return err(llmError('rate_limited', `Gemini rate limit exceeded (429): ${scrubbed}`));
        }
        if (status >= 500) {
          return err(llmError('upstream', `Gemini server error (${status}): ${scrubbed}`));
        }
        return err(llmError('upstream', `Gemini unexpected error response (${status}): ${scrubbed}`));
      }

      const json = (await res.json()) as GeminiGenerateContentResponse;

      if (json.promptFeedback?.blockReason || json.candidates?.[0]?.finishReason === 'SAFETY') {
        const blockReason = json.promptFeedback?.blockReason ?? 'SAFETY';
        return err(llmError('blocked', `Gemini generation was blocked by safety filters: ${blockReason}`));
      }

      const text = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof text !== 'string' || text.trim().length === 0) {
        return err(llmError('invalid_output', 'Gemini returned an empty or missing completion'));
      }

      const usage = json.usageMetadata
        ? {
            promptTokens: json.usageMetadata.promptTokenCount,
            completionTokens: json.usageMetadata.candidatesTokenCount,
            totalTokens: json.usageMetadata.totalTokenCount,
          }
        : undefined;

      return ok({
        text,
        usage,
        raw: json,
      });
    } catch (error: unknown) {
      if (opts.signal.aborted) {
        return err(llmError('timeout', 'Gemini request timed out or was aborted', error));
      }
      const rawMsg = error instanceof Error ? error.message : String(error);
      const scrubbed = scrubSecrets(rawMsg, [this.apiKey]);
      if (/network|fetch|econnrefused|enotfound|etimedout/i.test(scrubbed)) {
        return err(llmError('network', `Gemini network error: ${scrubbed}`, error));
      }
      return err(llmError('upstream', `Gemini request failed: ${scrubbed}`, error));
    }
  }
}
