import { err, ok, type Result } from '../../shared/index.js';
import {
  llmError,
  type LlmError,
  type LlmProvider,
  type LlmRequest,
  type LlmResponse,
} from '../types.js';

export interface FakeProviderOptions {
  readonly id?: string;
  readonly defaultResponse?: string | LlmResponse;
  readonly queue?: readonly (string | LlmResponse | LlmError | Result<LlmResponse, LlmError>)[];
  readonly handler?: (
    req: LlmRequest,
    signal: AbortSignal,
  ) => Promise<Result<LlmResponse, LlmError>> | Result<LlmResponse, LlmError>;
}

export class FakeProvider implements LlmProvider {
  readonly id: string;
  readonly calls: LlmRequest[] = [];
  private readonly queue: (string | LlmResponse | LlmError | Result<LlmResponse, LlmError>)[];
  private readonly defaultResponse: LlmResponse;
  private readonly handler?: FakeProviderOptions['handler'];

  constructor(opts: FakeProviderOptions = {}) {
    this.id = opts.id ?? 'fake';
    this.queue = opts.queue ? [...opts.queue] : [];
    this.handler = opts.handler;
    if (typeof opts.defaultResponse === 'string') {
      this.defaultResponse = { text: opts.defaultResponse };
    } else if (opts.defaultResponse) {
      this.defaultResponse = opts.defaultResponse;
    } else {
      this.defaultResponse = { text: '{}' };
    }
  }

  async complete(
    req: LlmRequest,
    opts: { signal: AbortSignal },
  ): Promise<Result<LlmResponse, LlmError>> {
    this.calls.push(req);

    if (opts.signal.aborted) {
      return err(llmError('timeout', 'Request was aborted before execution'));
    }

    if (this.handler) {
      return this.handler(req, opts.signal);
    }

    if (this.queue.length > 0) {
      const item = this.queue.shift();
      if (item === undefined) {
        return ok(this.defaultResponse);
      }
      if (typeof item === 'string') {
        return ok({ text: item });
      }
      if ('ok' in item) {
        return item;
      }
      if ('kind' in item && 'message' in item) {
        return err(item);
      }
      return ok(item);
    }

    return ok(this.defaultResponse);
  }
}
