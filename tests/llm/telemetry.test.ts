import { describe, expect, it } from 'vitest';
import {
  recordLlmMetric,
  setMetricsListener,
  type LlmMetricRecord,
} from '../../src/llm/telemetry.js';

describe('LLM Telemetry', () => {
  it('delivers metric events to registered listener', () => {
    const events: LlmMetricRecord[] = [];
    setMetricsListener((rec) => events.push(rec));

    const sample: LlmMetricRecord = {
      task: 'extract_fields',
      providerId: 'jarvis',
      promptVersion: 'extraction_v1',
      durationMs: 120,
      status: 'success',
      tokenUsage: { totalTokens: 150 },
    };

    recordLlmMetric(sample);
    expect(events.length).toBe(1);
    expect(events[0]).toEqual(sample);

    // Unregister listener
    setMetricsListener(undefined);
    recordLlmMetric(sample);
    expect(events.length).toBe(1);
  });

  it('tolerates listener exceptions without crashing', () => {
    setMetricsListener(() => {
      throw new Error('Listener crash');
    });

    expect(() => {
      recordLlmMetric({
        task: 'explain_report',
        providerId: 'gemini',
        promptVersion: 'explanation_v1',
        durationMs: 50,
        status: 'error',
      });
    }).not.toThrow();

    setMetricsListener(undefined);
  });
});
