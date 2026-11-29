import type { LlmTokenUsage } from './types.js';

export interface LlmMetricRecord {
  readonly task: 'extract_fields' | 'explain_report';
  readonly providerId: string;
  readonly promptVersion: string;
  readonly durationMs: number;
  readonly status: 'success' | 'error' | 'cache_hit';
  readonly errorKind?: string;
  readonly tokenUsage?: LlmTokenUsage;
}

export type MetricsListener = (record: LlmMetricRecord) => void;

let activeListener: MetricsListener | undefined;

export function setMetricsListener(listener: MetricsListener | undefined): void {
  activeListener = listener;
}

export function recordLlmMetric(metric: LlmMetricRecord): void {
  if (activeListener) {
    try {
      activeListener(metric);
    } catch {
      // Metric listeners must not break execution
    }
  }
}
