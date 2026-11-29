/**
 * A compact, privacy-preserving summary of a document that has been seen before. Only hashes
 * and a MinHash signature are kept, never the letter text. Core never stores these; the caller does.
 */
export interface KnownDocumentSummary {
  readonly id: string;
  /** Hash of the uploaded file, when there was one. */
  readonly fileHash?: string | undefined;
  /** Hash of the normalized text. */
  readonly textHash: string;
  /** Hash of the skeleton, or empty when the text was too short to match as a template. */
  readonly skeletonHash: string;
  /** MinHash signature, or empty when the text was too short for near-duplicate matching. */
  readonly minhash: readonly number[];
  /** Keyed hash of the company the letter claims to come from, or null. */
  readonly claimedIssuerKey: string | null;
  /** Keyed hash of the candidate the letter is addressed to, or null. */
  readonly candidateKeyHash: string | null;
  /** Keyed hashes of reusable contact points: sender email, phone numbers, payment details. */
  readonly contactHashes: readonly string[];
  /** True when the issuer verified this document. */
  readonly issuerVerified: boolean;
}
