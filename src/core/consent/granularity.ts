import { assertNever, err, ok, type ConsentGranularity, type Result } from '../../shared/index.js';

export interface GranularityParams {
  readonly threshold?: number;
  readonly widenFactor?: number;
}

export type GranularityOutput =
  | { readonly kind: 'exact'; readonly value: string | number }
  | { readonly kind: 'band'; readonly min: number; readonly max: number; readonly step: number }
  | { readonly kind: 'meets_threshold'; readonly meets: boolean };

export interface GranularityError {
  readonly kind: 'invalid_value' | 'invalid_threshold' | 'unsupported_for_string';
  readonly message: string;
}

const NICE_MULTIPLIERS = [1, 2, 5, 10] as const;

/** Rounds a positive width up to a "nice" step (1, 2, or 5 times a power of 10). */
export function niceStepUp(rawWidth: number): number {
  const width = rawWidth > 0 ? rawWidth : 1;
  const exp = Math.floor(Math.log10(width));
  const base = 10 ** exp;
  const normalized = width / base;
  const mult = NICE_MULTIPLIERS.find((m) => m >= normalized - 1e-12) ?? 10;
  return mult * base;
}

/**
 * Applies consent disclosure granularity (`exact`, `band`, `meets_threshold`).
 * - `band`: width is 10% of `value` rounded up to 1, 2, or 5 * 10^k (never a single point).
 * - `meets_threshold`: returns a boolean only.
 */
export function applyGranularity(
  value: string | number,
  granularity: ConsentGranularity,
  params: GranularityParams = {},
): Result<GranularityOutput, GranularityError> {
  switch (granularity) {
    case 'exact':
      if (typeof value === 'number' && !Number.isFinite(value)) {
        return err({ kind: 'invalid_value', message: 'Numeric value must be finite.' });
      }
      return ok({ kind: 'exact', value });
    case 'band': {
      if (typeof value !== 'number') {
        return err({
          kind: 'unsupported_for_string',
          message: 'Band granularity applies only to numeric compensation fields.',
        });
      }
      if (!Number.isFinite(value) || value < 0) {
        return err({ kind: 'invalid_value', message: 'Band value must be a finite non-negative number.' });
      }
      const factor = params.widenFactor ?? 1;
      if (!Number.isFinite(factor) || factor < 1) {
        return err({ kind: 'invalid_value', message: 'widenFactor must be finite and >= 1.' });
      }
      const step = niceStepUp(value * 0.1 * factor);
      let min = Math.floor(value / step) * step;
      let max = min + step;
      if (value > max) {
        min = max;
        max = min + step;
      }
      if (min > value) min = value;
      return ok({ kind: 'band', min, max, step });
    }
    case 'meets_threshold': {
      if (typeof value !== 'number') {
        return err({
          kind: 'unsupported_for_string',
          message: 'Threshold comparison applies only to numeric compensation fields.',
        });
      }
      if (!Number.isFinite(value) || value < 0) {
        return err({ kind: 'invalid_value', message: 'Value must be finite and non-negative.' });
      }
      const threshold = params.threshold;
      if (threshold === undefined || !Number.isFinite(threshold) || threshold < 0) {
        return err({
          kind: 'invalid_threshold',
          message: 'A finite non-negative threshold parameter is required.',
        });
      }
      return ok({ kind: 'meets_threshold', meets: value >= threshold });
    }
    default:
      return assertNever(granularity, 'granularity');
  }
}
