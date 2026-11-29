import {
  PUBLIC_REGISTRY_NOTICE,
  err,
  ok,
  type CaseRecord,
  type PublicRegistryEntry,
  type ReportIdentifierKind,
  type Result,
} from '../../shared/index.js';
import { maskEmail, maskPhone, type IdentifierKind } from '../identifiers.js';
import type { KnownBadIdentifier } from '../rules/types.js';
import type { CaseError } from './machine.js';

/**
 * Projects a case onto the public registry whitelist. Only `published` and `appealed` cases
 * project; private fields (reporter identity, narrative, evidence, moderator names) are never
 * included.
 */
export function toPublicRegistryEntry(c: CaseRecord): Result<PublicRegistryEntry, CaseError> {
  if (c.status !== 'published' && c.status !== 'appealed') {
    return err({
      kind: 'invalid_transition',
      message: `Case in state "${c.status}" cannot be projected to the public registry.`,
    });
  }
  const primary = c.identifiers[0];
  if (!primary) {
    return err({ kind: 'invalid_payload', message: 'Case has no identifiers.' });
  }
  const identifierDisplay =
    primary.display.includes('*')
      ? primary.display
      : primary.kind === 'email'
        ? maskEmail(primary.display)
        : primary.kind === 'phone'
          ? maskPhone(primary.display)
          : primary.display;

  return ok({
    id: c.id,
    identifierDisplay,
    identifierKind: primary.kind,
    category: c.category,
    listedAt: c.listedAt ?? c.publishedAt ?? c.updatedAt,
    status: c.status === 'appealed' ? 'listed_under_appeal' : 'listed',
    notice: PUBLIC_REGISTRY_NOTICE,
  });
}

export interface RegistryLookupEntry {
  readonly kind: ReportIdentifierKind | IdentifierKind;
  readonly hash: string;
  readonly status: 'listed' | 'listed_under_appeal' | 'delisted';
}

export interface HashedIdentifier {
  readonly kind: IdentifierKind;
  readonly hash: string;
}

const REGISTRY_TO_BAD_STATUS: Readonly<
  Record<RegistryLookupEntry['status'], KnownBadIdentifier['status']>
> = {
  listed: 'blacklisted',
  listed_under_appeal: 'under_review',
  delisted: 'cleared',
};

/**
 * Matches hashed letter identifiers against registry entries and produces `KnownBadIdentifier[]`
 * compatible with the existing `registry_hit` rule in 2.1a.
 */
export function matchRegistry(
  identifiers: readonly HashedIdentifier[],
  entries: readonly RegistryLookupEntry[],
): KnownBadIdentifier[] {
  const wanted = new Set(identifiers.map((id) => `${id.kind}:${id.hash}`));
  const seen = new Set<string>();
  const out: KnownBadIdentifier[] = [];
  for (const entry of entries) {
    const key = `${entry.kind}:${entry.hash}`;
    if (!wanted.has(key) || seen.has(key)) continue;
    seen.add(key);
    out.push({
      kind: entry.kind,
      hash: entry.hash,
      status: REGISTRY_TO_BAD_STATUS[entry.status],
    });
  }
  return out;
}
