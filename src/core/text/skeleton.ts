import type { OfferFields } from '../../shared/index.js';
import { sha256Hex } from '../hash.js';
import { normalizeText } from './normalize.js';
import {
  CURRENCY_WORDS,
  MAX_TOKEN,
  dateLength,
  isEmail,
  isIdentifier,
  isUrl,
  numberKind,
  phoneLength,
  splitPunct,
} from './skeleton-tokens.js';

const ORG_STOP = new Set([
  'ltd',
  'pvt',
  'limited',
  'private',
  'inc',
  'llp',
  'llc',
  'corp',
  'corporation',
  'company',
  'co',
  'the',
  'and',
  'of',
  'group',
  'solutions',
  'services',
  'technologies',
  'systems',
]);

/** Lowercase word tokens of the given names, longer than two characters. */
function wordSet(values: readonly (string | undefined)[], stop: ReadonlySet<string>): Set<string> {
  const out = new Set<string>();
  for (const value of values) {
    if (value === undefined) continue;
    for (const raw of normalizeText(value).text.split(' ')) {
      const word = splitPunct(raw).core;
      if (word.length > 2 && !stop.has(word)) out.add(word);
    }
  }
  return out;
}

/**
 * Replaces the parts of a letter that change from one candidate to the next with typed
 * placeholders (`<NAME> <ORG> <DATE> <AMOUNT> <ID> <EMAIL> <URL> <PHONE>`). Two letters built
 * from the same template have the same skeleton even when names, dates and amounts differ.
 */
export function skeletonize(text: string, fields: OfferFields = {}): string {
  const people = wordSet([fields.candidateName, fields.signatoryName], new Set());
  const orgs = wordSet([fields.companyName], ORG_STOP);
  const tokens = normalizeText(text).text.split(' ');
  const pieces = tokens.map(splitPunct);
  const cores = pieces.map((p) => p.core);
  const out: string[] = [];

  const push = (lead: string, placeholder: string, trail: string): void => {
    const last = out[out.length - 1];
    if (last === `<${placeholder}>` && lead === '') {
      out[out.length - 1] = `<${placeholder}>${trail}`;
      return;
    }
    out.push(`${lead}<${placeholder}>${trail}`);
  };

  let i = 0;
  while (i < pieces.length) {
    const piece = pieces[i];
    if (piece === undefined) break;
    const { lead, core, trail } = piece;
    if (core.length === 0 || core.length > MAX_TOKEN) {
      out.push(tokens[i] ?? '');
      i++;
      continue;
    }
    const date = dateLength(cores, i);
    const phone = date === 0 ? phoneLength(cores, i) : 0;
    const span = Math.max(date, phone, 1);
    const lastTrail = pieces[i + span - 1]?.trail ?? trail;
    let kind: string | null = null;
    if (isEmail(core)) kind = 'EMAIL';
    else if (isUrl(core)) kind = 'URL';
    else if (date > 0) kind = 'DATE';
    else if (phone > 0) kind = 'PHONE';
    else kind = numberKind(core) ?? (isIdentifier(core) ? 'ID' : null);
    if (kind === null) {
      if (people.has(core)) kind = 'NAME';
      else if (orgs.has(core)) kind = 'ORG';
    }
    if (kind === null) {
      // A currency word next to an amount belongs to the amount.
      const prev = out[out.length - 1];
      if (CURRENCY_WORDS.has(core) && prev === '<AMOUNT>') {
        i++;
      } else {
        out.push(tokens[i] ?? '');
        i++;
      }
      continue;
    }
    if (kind === 'AMOUNT' && CURRENCY_WORDS.has(out[out.length - 1] ?? '')) out.pop();
    push(lead, kind, lastTrail);
    i += span;
  }
  return out.join(' ');
}

/** SHA-256 of the skeleton. Letters from the same template share this hash. */
export function skeletonHash(text: string, fields: OfferFields = {}): string {
  return sha256Hex(skeletonize(text, fields));
}
