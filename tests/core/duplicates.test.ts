import { describe, expect, it } from 'vitest';
import {
  duplicateFlags,
  findDuplicates,
  summarizeDocument,
  type KnownDocumentSummary,
} from '../../src/core/duplicates/index.js';
import { evidenceSource } from '../../src/core/flags.js';
import { normalizeText } from '../../src/core/text/index.js';
import { letter, type LetterParts } from './helpers/letters.js';

const PEPPER = 'pepper';

function doc(
  id: string,
  parts: LetterParts = {},
  options: { verified?: boolean; fileHash?: string; phones?: string[]; senderEmail?: string } = {},
): KnownDocumentSummary {
  const l = letter(parts);
  return summarizeDocument({
    id,
    text: l.text,
    fields: { ...l.fields, phones: options.phones, senderEmail: options.senderEmail },
    pepper: PEPPER,
    fileHash: options.fileHash,
    issuerVerified: options.verified ?? false,
  });
}

const kinds = (found: ReturnType<typeof findDuplicates>): string[] =>
  found.map((f) => `${f.kind}${f.informational ? ':info' : ''}`);

describe('summarizeDocument', () => {
  it('summarizes with hashes only and never keeps the text', () => {
    const s = doc('a', {}, { phones: ['+91 90000 00000'], senderEmail: 'hr@acme.test' });
    expect(JSON.stringify(s)).not.toContain('Asha');
    expect(s.textHash).toMatch(/^[0-9a-f]{64}$/);
    expect(s.minhash).toHaveLength(128);
    expect(s.contactHashes).toHaveLength(2);
    expect(s.issuerVerified).toBe(false);
  });

  it('gives short letters no skeleton and no signature, so they never match', () => {
    const s = summarizeDocument({
      id: 's',
      text: 'Short note.',
      fields: {},
      pepper: PEPPER,
      issuerVerified: false,
    });
    expect(s.skeletonHash).toBe('');
    expect(s.minhash).toEqual([]);
    expect(s.claimedIssuerKey).toBeNull();
    expect(s.candidateKeyHash).toBeNull();
  });

  it('keys the candidate by name, then by email', () => {
    const byEmail = summarizeDocument({
      id: 'e',
      text: 'x',
      fields: { candidateEmail: 'Asha@Example.org' },
      pepper: PEPPER,
      issuerVerified: false,
    });
    const again = summarizeDocument({
      id: 'f',
      text: 'y',
      fields: { candidateEmail: ' asha@example.org ' },
      pepper: PEPPER,
      issuerVerified: false,
    });
    expect(byEmail.candidateKeyHash).not.toBeNull();
    expect(byEmail.candidateKeyHash).toBe(again.candidateKeyHash);
  });
});

describe('findDuplicates', () => {
  it('finds an exact repeat of the text for a different candidate', () => {
    const current = doc('now');
    const known = [{ ...doc('old'), candidateKeyHash: 'someone-else' }];
    expect(kinds(findDuplicates(current, known))).toEqual(['exact_text']);
  });

  it('treats a repeat for the same candidate as information only', () => {
    expect(kinds(findDuplicates(doc('now'), [doc('old')]))).toEqual(['exact_text:info']);
  });

  it('finds an exact file repeat even when the text differs', () => {
    const current = doc('now', {}, { fileHash: 'f1' });
    const sameFile = { ...doc('old1', { candidate: 'Zed' }), fileHash: 'f1' };
    const result = findDuplicates(current, [sameFile]);
    expect(kinds(result)).toEqual(['exact_file', 'same_letter_different_candidate']);
    expect(result[0]?.documentIds).toEqual(['old1']);
  });

  it('finds a near duplicate with its similarity', () => {
    const current = doc('now', { extra: 'Please carry two passport photographs.' });
    const result = findDuplicates(current, [doc('old')]);
    expect(kinds(result)).toEqual(['near_duplicate:info']);
    expect(result[0]?.similarity).toBeGreaterThan(0.85);
  });

  it('ignores the document itself and unrelated documents', () => {
    const current = doc('now');
    const unrelated = summarizeDocument({
      id: 'u',
      text: 'a completely different letter about a warehouse role. '.repeat(10),
      fields: { companyName: 'Globex' },
      pepper: PEPPER,
      issuerVerified: false,
    });
    expect(findDuplicates(current, [current, unrelated])).toEqual([]);
  });

  it('finds the same letter sent to different candidates by one claimed issuer', () => {
    const current = doc('now', { candidate: 'Asha Rao', salary: '9,00,000' });
    const known = [doc('b', { candidate: 'Ravi Kumar', salary: '11,00,000' })];
    expect(kinds(findDuplicates(current, known))).toContain('same_letter_different_candidate');
  });

  it('finds one template under three different unverified claimed issuers, not two', () => {
    const current = doc('now', { company: 'Acme Corp' });
    const two = [doc('b', { company: 'Globex Corp' })];
    expect(kinds(findDuplicates(current, two))).not.toContain('scam_kit');
    const three = [...two, doc('c', { company: 'Initech Corp' })];
    const result = findDuplicates(current, three);
    expect(kinds(result)).toContain('scam_kit');
    expect(result.find((f) => f.kind === 'scam_kit')?.documentIds).toEqual(['b', 'c']);
  });

  it('does not count verified issuers towards a scam kit', () => {
    const current = doc('now', { company: 'Acme Corp' });
    const known = [
      doc('b', { company: 'Globex Corp' }, { verified: true }),
      doc('c', { company: 'Initech Corp' }, { verified: true }),
    ];
    expect(kinds(findDuplicates(current, known))).not.toContain('scam_kit');
  });

  it('finds a contact reused across unrelated claimed issuers', () => {
    const current = doc('now', { company: 'Acme Corp' }, { phones: ['+91 98765 43210'] });
    const known = [
      doc('b', { company: 'Globex Corp', candidate: 'Zed' }, { phones: ['+91 98765 43210'] }),
    ];
    expect(kinds(findDuplicates(current, known))).toContain('reused_contact');
  });

  it('does not call a contact reused when the claimed issuer is the same', () => {
    const current = doc('now', {}, { phones: ['+91 98765 43210'] });
    const known = [doc('b', { candidate: 'Zed' }, { phones: ['+91 98765 43210'] })];
    expect(kinds(findDuplicates(current, known))).not.toContain('reused_contact');
  });

  it('reports the same candidate at another company as information only', () => {
    const current = doc('now', { company: 'Acme Corp' });
    const known = [doc('b', { company: 'Globex Corp', salary: '1,00,000' })];
    expect(kinds(findDuplicates(current, known))).toContain('same_candidate_other_company:info');
  });

  it('never matches skeletons of short letters', () => {
    const short = (id: string, name: string): KnownDocumentSummary =>
      summarizeDocument({
        id,
        text: 'Welcome aboard.',
        fields: { candidateName: name, companyName: 'X Co' },
        pepper: PEPPER,
        issuerVerified: false,
      });
    const found = findDuplicates(short('now', 'Asha'), [short('b', 'Ravi')]);
    expect(kinds(found)).toEqual(['exact_text']);
  });

  it('is deterministic whatever order the known documents arrive in', () => {
    const current = doc('now', { company: 'Acme Corp' });
    const known = [doc('c', { company: 'Initech Corp' }), doc('b', { company: 'Globex Corp' })];
    expect(findDuplicates(current, known)).toEqual(findDuplicates(current, [...known].reverse()));
  });
});

describe('duplicateFlags', () => {
  const l = letter();
  const source = evidenceSource(normalizeText(l.text).text, l.fields);
  const finding = (
    kind: 'exact_text' | 'scam_kit' | 'same_candidate_other_company',
    informational = false,
  ) => ({
    kind,
    documentIds: ['x'],
    informational,
  });

  it('makes flags with a real quote from the letter', () => {
    const flags = duplicateFlags([finding('exact_text'), finding('scam_kit')], false, source);
    expect(flags.map((f) => f.id)).toEqual(['duplicate_exact', 'scam_kit_template']);
    for (const f of flags) expect(source.text).toContain(f.evidence[0]?.quote ?? '#');
  });

  it('never raises risk against a trusted issuer', () => {
    expect(duplicateFlags([finding('exact_text'), finding('scam_kit')], true, source)).toEqual([]);
  });

  it('ignores informational findings and merges findings with the same signal', () => {
    expect(
      duplicateFlags(
        [finding('same_candidate_other_company', true), finding('exact_text', true)],
        false,
        source,
      ),
    ).toEqual([]);
    const both = duplicateFlags(
      [
        { kind: 'exact_file' as const, documentIds: ['a'], informational: false },
        finding('exact_text'),
      ],
      false,
      source,
    );
    expect(both).toHaveLength(1);
  });

  it('skips the informational same-candidate kind even if it is marked as a risk', () => {
    expect(duplicateFlags([finding('same_candidate_other_company', false)], false, source)).toEqual(
      [],
    );
  });

  it('makes no flag when the letter is too short to quote', () => {
    const tiny = evidenceSource('hi', {});
    expect(duplicateFlags([finding('exact_text')], false, tiny)).toEqual([]);
  });
});
