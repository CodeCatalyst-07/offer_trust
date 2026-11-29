import type { OfferFields, PayComponent } from '../shared/offer-fields.js';

export interface GroundingIssue {
  readonly field: string;
  readonly value: unknown;
  readonly reason: 'ungrounded';
}

export function normalizeForGrounding(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replace(/\s+/gu, ' ')
    .trim();
}

function stripPunctuation(text: string): string {
  return text.replace(/[.,/#!$%^&*;:{}=\-_`~()'"?<>@[\]\\]/gu, ' ').replace(/\s+/gu, ' ').trim();
}

const MONTH_NAMES_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

export function isDateGrounded(isoDate: string, normalizedLetter: string): boolean {
  if (normalizedLetter.includes(isoDate)) return true;

  const parts = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(isoDate);
  if (!parts) return false;

  const year = parts[1];
  if (!year) return false;
  const monthNum = Number(parts[2]);
  const dayNum = Number(parts[3]);
  const dayStr = String(dayNum);

  // Check formats like DD-MM-YYYY, DD/MM/YYYY, MM/DD/YYYY
  const dmY = `${dayNum}-${monthNum}-${year}`;
  const dmYSlash = `${dayNum}/${monthNum}/${year}`;
  const dmYPad = `${parts[3]}-${parts[2]}-${year}`;
  const dmYPadSlash = `${parts[3]}/${parts[2]}/${year}`;

  if (
    normalizedLetter.includes(dmY) ||
    normalizedLetter.includes(dmYSlash) ||
    normalizedLetter.includes(dmYPad) ||
    normalizedLetter.includes(dmYPadSlash)
  ) {
    return true;
  }

  // Check month names e.g. "15th March 2026" or "March 15, 2026"
  if (normalizedLetter.includes(year)) {
    for (const [mName, mVal] of Object.entries(MONTH_NAMES_MAP)) {
      if (mVal === monthNum && normalizedLetter.includes(mName)) {
        // Also check if day appears
        const dayRegex = new RegExp(`\\b0?${dayStr}(?:st|nd|rd|th)?\\b`, 'u');
        if (dayRegex.test(normalizedLetter)) {
          return true;
        }
      }
    }
  }

  return false;
}

export function extractNumericTokensFromLetter(letterText: string): Set<number> {
  const numbers = new Set<number>();
  const normalized = normalizeForGrounding(letterText);

  // 1. Suffix patterns: e.g. 12 LPA, 12.5 Lakhs, 1.2 Crore, 50k, 2 Million
  const suffixRegex =
    /(\d+(?:\.\d+)?)\s*(lpa|lakhs?|lacs?|crores?|cr|k|thousands?|millions?|m)\b/giu;
  let match: RegExpExecArray | null;
  while ((match = suffixRegex.exec(normalized)) !== null) {
    const val = Number(match[1]);
    const matchUnit = match[2];
    if (!matchUnit) continue;
    const unit = matchUnit.toLowerCase();
    let multiplier = 1;

    if (unit === 'lpa' || unit.startsWith('lak') || unit.startsWith('lac')) {
      multiplier = 100_000;
    } else if (unit.startsWith('cr')) {
      multiplier = 10_000_000;
    } else if (unit === 'k' || unit.startsWith('thous')) {
      multiplier = 1_000;
    } else if (unit === 'm' || unit.startsWith('milli')) {
      multiplier = 1_000_000;
    }

    numbers.add(val * multiplier);
  }

  // 2. Comma-separated numbers e.g. 12,00,000 or 1,200,000 or plain digits
  const plainNumRegex = /\b\d{1,3}(?:,\d{2,3})*(?:\.\d+)?\b|\b\d+(?:\.\d+)?\b/gu;
  while ((match = plainNumRegex.exec(letterText)) !== null) {
    const matchToken = match[0];
    if (!matchToken) continue;
    const clean = matchToken.replace(/,/gu, '');
    const num = Number(clean);
    if (!Number.isNaN(num)) {
      numbers.add(num);
    }
  }

  return numbers;
}

export function isNumberGrounded(target: number, letterText: string): boolean {
  if (typeof target !== 'number' || !Number.isFinite(target)) return false;

  const letterNumbers = extractNumericTokensFromLetter(letterText);
  for (const n of letterNumbers) {
    if (Math.abs(n - target) < 1e-4) {
      return true;
    }
  }

  // Check direct string representation
  const targetStr = String(target);
  if (letterText.includes(targetStr)) return true;

  return false;
}

export function isStringGrounded(value: string, letterText: string): boolean {
  const trimmed = value.trim();
  if (trimmed.length === 0) return false;

  const normVal = normalizeForGrounding(trimmed);
  const normLetter = normalizeForGrounding(letterText);

  if (normLetter.includes(normVal)) return true;

  // Punctuation-agnostic comparison
  const strippedVal = stripPunctuation(normVal);
  const strippedLetter = stripPunctuation(normLetter);
  if (strippedVal.length > 0 && strippedLetter.includes(strippedVal)) {
    return true;
  }

  return false;
}

export function groundOfferFields(
  fields: OfferFields,
  letterText: string,
): { grounded: OfferFields; ungrounded: readonly GroundingIssue[] } {
  const normLetter = normalizeForGrounding(letterText);
  const ungrounded: GroundingIssue[] = [];
  const result: Record<string, unknown> = {};

  const stringFields = [
    'candidateName',
    'candidateEmail',
    'companyName',
    'senderEmail',
    'companyWebsite',
    'roleTitle',
    'country',
    'currency',
    'signatoryName',
    'signatoryTitle',
    'registeredAddress',
    'registrationNumber',
    'issuerCode',
  ] as const;

  for (const key of stringFields) {
    const val = fields[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      if (isStringGrounded(val, letterText)) {
        result[key] = val;
      } else {
        ungrounded.push({ field: key, value: val, reason: 'ungrounded' });
      }
    }
  }

  const dateFields = ['offerDate', 'joiningDate', 'acceptanceDeadline'] as const;
  for (const key of dateFields) {
    const val = fields[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      if (isDateGrounded(val, normLetter)) {
        result[key] = val;
      } else {
        ungrounded.push({ field: key, value: val, reason: 'ungrounded' });
      }
    }
  }

  const numberFields = ['baseSalary', 'totalCompensation'] as const;
  for (const key of numberFields) {
    const val = fields[key];
    if (typeof val === 'number') {
      if (isNumberGrounded(val, letterText)) {
        result[key] = val;
      } else {
        ungrounded.push({ field: key, value: val, reason: 'ungrounded' });
      }
    }
  }

  // Array string fields: phones, urls, paymentInstructions
  const arrayStringFields = ['phones', 'urls', 'paymentInstructions'] as const;
  for (const key of arrayStringFields) {
    const arr = fields[key];
    if (Array.isArray(arr) && arr.length > 0) {
      const kept: string[] = [];
      for (const item of arr) {
        if (typeof item === 'string' && isStringGrounded(item, letterText)) {
          kept.push(item);
        } else {
          ungrounded.push({ field: `${key}[]`, value: item, reason: 'ungrounded' });
        }
      }
      if (kept.length > 0) {
        result[key] = kept;
      }
    }
  }

  // payComponents
  if (Array.isArray(fields.payComponents) && fields.payComponents.length > 0) {
    const keptComponents: PayComponent[] = [];
    for (const comp of fields.payComponents) {
      const nameOk = isStringGrounded(comp.name, letterText);
      const amountOk = isNumberGrounded(comp.amount, letterText);
      if (nameOk && amountOk) {
        keptComponents.push(comp);
      } else {
        ungrounded.push({ field: 'payComponents[]', value: comp, reason: 'ungrounded' });
      }
    }
    if (keptComponents.length > 0) {
      result.payComponents = keptComponents;
    }
  }

  // Reconcile confidence map: keep confidence only for grounded fields
  if (fields.confidence && typeof fields.confidence === 'object') {
    const conf: Record<string, 'high' | 'low'> = {};
    for (const [k, v] of Object.entries(fields.confidence)) {
      if (result[k] !== undefined) {
        conf[k] = v;
      }
    }
    result.confidence = conf;
  }

  return {
    grounded: result,
    ungrounded,
  };
}
