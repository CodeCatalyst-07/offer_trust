import { describe, expect, it, vi } from 'vitest';
import { createJsonLogger } from '../../src/server/logger.js';
import { FIXED_NOW } from './helpers.js';

describe('createJsonLogger', () => {
  it('writes one JSON object per line with level, event, time and fields', () => {
    const write = vi.fn<(level: 'info' | 'error', line: string) => void>();
    const logger = createJsonLogger(() => FIXED_NOW, write);

    logger.info('request', { requestId: 'r1', status: 200 });
    logger.error('unhandled_error', { requestId: 'r2' });

    expect(write).toHaveBeenNthCalledWith(1, 'info', expect.any(String));
    expect(JSON.parse(write.mock.calls[0]?.[1] ?? '')).toEqual({
      level: 'info',
      event: 'request',
      time: FIXED_NOW.toISOString(),
      requestId: 'r1',
      status: 200,
    });
    expect(write.mock.calls[1]?.[0]).toBe('error');
  });

  it('works without fields', () => {
    const write = vi.fn<(level: 'info' | 'error', line: string) => void>();
    createJsonLogger(() => FIXED_NOW, write).info('started');
    expect(JSON.parse(write.mock.calls[0]?.[1] ?? '')).toEqual({
      level: 'info',
      event: 'started',
      time: FIXED_NOW.toISOString(),
    });
  });

  it('defaults to console output, using console.error for errors', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const logger = createJsonLogger(() => FIXED_NOW);
    logger.info('a');
    logger.error('b');
    expect(log).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    log.mockRestore();
    error.mockRestore();
  });
});
