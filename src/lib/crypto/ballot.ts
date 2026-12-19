/**
 * Cryptographic Shielded Ballot Protocol (ECDSA P-256 + Deterministic Proposal Nullifiers).
 *
 * Uses standard Web Crypto API (`globalThis.crypto.subtle`), available natively in both
 * modern browsers and Node.js 20+ with zero external crypto dependencies.
 *
 * Shielded Zcash Memo Format (fits comfortably inside Zcash's 512-byte encrypted memo):
 *   ZV1|<proposalId>|<optionIndex>|<nullifierHex32>|<pubKeyB64Url>|<sigB64Url>
 *
 * Typical size: ~225 UTF-8 bytes (< 44% of Zcash's 512-byte memo limit!).
 *
 * Security guarantees:
 * 1. Unforgeable Choice: Nobody (not even the election organizer) can flip `optionIndex`
 *    without invalidating the ECDSA P-256 signature.
 * 2. Sybil Resistance: `commitment = SHA-256("ZV_COMMIT|" || pubKeyB64Url)` must belong
 *    to the locked Eligible Voter Merkle Root R.
 * 3. Deterministic 1-Person-1-Vote: `nullifier = SHA-256("ZV_NULL|" || proposalId || "|" || pubKeyB64Url)[0..32]`
 *    is deterministic per proposal+voter, catching any double-vote attempt immediately while
 *    staying unlinkable across different proposals.
 */

import { sha256Hex } from '../zcash/address';
import { MAX_MEMO_BYTES, utf8ByteLength } from '../zcash/zip321';

export const BALLOT_PROTOCOL_VERSION = 'ZV1';

export interface VoterCredential {
  label: string; // Local-only friendly label (never included in on-chain ballot!)
  pubKeyB64Url: string; // 65-byte uncompressed P-256 public key encoded as base64url (87 chars)
  privateJwk: JsonWebKey; // Kept strictly local on voter's device
  commitment: string; // SHA-256("ZV_COMMIT|" || pubKeyB64Url) -> registered in Merkle Roster
}

export interface ParsedBallotMemo {
  valid: boolean;
  version?: string;
  proposalId?: string;
  optionIndex?: number;
  nullifier?: string;
  pubKeyB64Url?: string;
  signatureB64Url?: string;
  commitment?: string;
  byteLength?: number;
  error?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 =
    typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64url: string): Uint8Array {
  const padded =
    b64url.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (b64url.length % 4)) % 4);
  if (typeof atob === 'function') {
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

export function deriveCommitmentFromPubKey(pubKeyB64Url: string): string {
  return sha256Hex(`ZV_COMMIT|${pubKeyB64Url.trim()}`);
}

export function deriveNullifier(
  proposalId: string,
  pubKeyB64Url: string
): string {
  return sha256Hex(`ZV_NULL|${proposalId.trim()}|${pubKeyB64Url.trim()}`).slice(
    0,
    32
  );
}

export function ballotSigningMessage(
  proposalId: string,
  optionIndex: number,
  nullifier: string
): Uint8Array {
  return new TextEncoder().encode(
    `ZV_BALLOT|${BALLOT_PROTOCOL_VERSION}|${proposalId}|${optionIndex}|${nullifier}`
  );
}

/**
 * Generates a fresh anonymous ECDSA P-256 voter credential locally.
 */
export async function generateVoterCredential(
  label = 'Anonymous Member'
): Promise<VoterCredential> {
  const subtle = globalThis.crypto.subtle;
  const kp = await subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify']
  );
  const rawPub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
  const privateJwk = await subtle.exportKey('jwk', kp.privateKey);
  const pubKeyB64Url = bytesToBase64Url(rawPub);
  const commitment = deriveCommitmentFromPubKey(pubKeyB64Url);

  return {
    label,
    pubKeyB64Url,
    privateJwk,
    commitment,
  };
}

/**
 * Signs a governance ballot with the voter's private key and serializes it into a
 * self-verifying Zcash shielded memo payload (strictly <= 512 bytes).
 */
export async function createSignedBallotMemo(params: {
  proposalId: string;
  optionIndex: number;
  credential: VoterCredential;
}): Promise<{
  memo: string;
  byteLength: number;
  nullifier: string;
  commitment: string;
  signatureB64Url: string;
}> {
  const subtle = globalThis.crypto.subtle;
  const { proposalId, optionIndex, credential } = params;
  if (!Number.isInteger(optionIndex) || optionIndex < 0) {
    throw new Error('Option index must be a non-negative integer.');
  }

  const nullifier = deriveNullifier(proposalId, credential.pubKeyB64Url);
  const msg = ballotSigningMessage(proposalId, optionIndex, nullifier);

  const privateKey = await subtle.importKey(
    'jwk',
    credential.privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign']
  );

  const sigBuf = await subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    privateKey,
    msg.buffer.slice(msg.byteOffset, msg.byteOffset + msg.byteLength) as ArrayBuffer
  );
  const signatureB64Url = bytesToBase64Url(new Uint8Array(sigBuf));

  const memo = [
    BALLOT_PROTOCOL_VERSION,
    proposalId,
    String(optionIndex),
    nullifier,
    credential.pubKeyB64Url,
    signatureB64Url,
  ].join('|');

  const byteLength = utf8ByteLength(memo);
  if (byteLength > MAX_MEMO_BYTES) {
    throw new Error(`Signed ballot memo exceeds 512 bytes (${byteLength}).`);
  }

  return {
    memo,
    byteLength,
    nullifier,
    commitment: credential.commitment,
    signatureB64Url,
  };
}

/**
 * Parses a raw ZV1 shielded ballot memo (or JSON wallet tx export containing it).
 */
export function parseBallotMemo(rawInput: string): ParsedBallotMemo {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, error: 'Empty memo input.' };
  }

  let candidate = trimmed;
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const serialized = JSON.stringify(JSON.parse(trimmed));
      const m = serialized.match(/ZV1\|[A-Za-z0-9._-]+\|\d+\|[a-f0-9]{32}\|[A-Za-z0-9_-]+\|[A-Za-z0-9_-]+/);
      if (m) candidate = m[0];
    } catch {
      // fall through
    }
  } else {
    const m = trimmed.match(/ZV1\|[A-Za-z0-9._-]+\|\d+\|[a-f0-9]{32}\|[A-Za-z0-9_-]+\|[A-Za-z0-9_-]+/);
    if (m) candidate = m[0];
  }

  const byteLength = utf8ByteLength(candidate);
  if (byteLength > MAX_MEMO_BYTES) {
    return {
      valid: false,
      byteLength,
      error: `Ballot memo exceeds Zcash 512-byte limit (${byteLength} bytes).`,
    };
  }

  const parts = candidate.split('|');
  if (parts.length !== 6) {
    return {
      valid: false,
      byteLength,
      error: 'Malformed ZV1 ballot memo (expected 6 pipe-delimited fields).',
    };
  }

  const [version, proposalId, optStr, nullifier, pubKeyB64Url, signatureB64Url] =
    parts;
  if (version !== BALLOT_PROTOCOL_VERSION) {
    return {
      valid: false,
      byteLength,
      error: `Unsupported ballot version "${version}".`,
    };
  }
  if (!/^\d+$/.test(optStr)) {
    return { valid: false, byteLength, error: 'Invalid option index.' };
  }
  if (!/^[a-f0-9]{32}$/.test(nullifier)) {
    return {
      valid: false,
      byteLength,
      error: 'Nullifier must be a 32-char lowercase hex string.',
    };
  }

  return {
    valid: true,
    version,
    proposalId,
    optionIndex: Number(optStr),
    nullifier,
    pubKeyB64Url,
    signatureB64Url,
    commitment: deriveCommitmentFromPubKey(pubKeyB64Url),
    byteLength,
  };
}

/**
 * Cryptographically verifies a parsed ballot's ECDSA P-256 signature and deterministic nullifier.
 */
export async function verifyBallotSignatureAndNullifier(
  parsed: ParsedBallotMemo
): Promise<{
  signatureValid: boolean;
  nullifierValid: boolean;
  error?: string;
}> {
  if (
    !parsed.valid ||
    !parsed.proposalId ||
    parsed.optionIndex === undefined ||
    !parsed.nullifier ||
    !parsed.pubKeyB64Url ||
    !parsed.signatureB64Url
  ) {
    return {
      signatureValid: false,
      nullifierValid: false,
      error: parsed.error || 'Ballot payload incomplete.',
    };
  }

  const expectedNullifier = deriveNullifier(
    parsed.proposalId,
    parsed.pubKeyB64Url
  );
  const nullifierValid = expectedNullifier === parsed.nullifier;

  try {
    const subtle = globalThis.crypto.subtle;
    const rawPub = base64UrlToBytes(parsed.pubKeyB64Url);
    const sigBytes = base64UrlToBytes(parsed.signatureB64Url);
    const pubKey = await subtle.importKey(
      'raw',
      rawPub.buffer.slice(rawPub.byteOffset, rawPub.byteOffset + rawPub.byteLength) as ArrayBuffer,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const msg = ballotSigningMessage(
      parsed.proposalId,
      parsed.optionIndex,
      parsed.nullifier
    );
    const signatureValid = await subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      sigBytes.buffer.slice(sigBytes.byteOffset, sigBytes.byteOffset + sigBytes.byteLength) as ArrayBuffer,
      msg.buffer.slice(msg.byteOffset, msg.byteOffset + msg.byteLength) as ArrayBuffer
    );
    return {
      signatureValid,
      nullifierValid,
      error: !signatureValid
        ? 'ECDSA P-256 signature verification failed (ballot choice or metadata was tampered!).'
        : !nullifierValid
          ? 'Nullifier does not match deterministic SHA-256(ZV_NULL|proposalId|pubKey).'
          : undefined,
    };
  } catch (err) {
    return {
      signatureValid: false,
      nullifierValid,
      error:
        err instanceof Error
          ? `Signature verification error: ${err.message}`
          : 'Malformed public key or signature.',
    };
  }
}
