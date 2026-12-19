/**
 * Spec-compliant ZIP-321 Payment Request URI builder & parser for shielded ballot casting.
 * Reference: https://zips.z.cash/zip-0321
 */

import { validateZcashAddress, type ZcashNetwork } from './address';

export const MAX_MEMO_BYTES = 512;
export const DEFAULT_BALLOT_DUST_ZEC = '0.0001';

export function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

export function encodeZip321Memo(memoText: string): {
  base64url: string;
  byteLength: number;
} {
  const bytes = new TextEncoder().encode(memoText);
  if (bytes.length > MAX_MEMO_BYTES) {
    throw new Error(
      `Ballot memo exceeds ZIP-321 512-byte limit (${bytes.length} bytes).`
    );
  }
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  const b64 =
    typeof btoa === 'function' ? btoa(bin) : Buffer.from(bytes).toString('base64');
  return {
    base64url: b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''),
    byteLength: bytes.length,
  };
}

export function decodeZip321Memo(base64url: string): {
  text: string;
  byteLength: number;
} {
  if (!/^[A-Za-z0-9\-_]*$/.test(base64url)) {
    throw new Error('Memo must be unpadded RFC 4648 base64url.');
  }
  const padded =
    base64url.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (base64url.length % 4)) % 4);
  let bytes: Uint8Array;
  if (typeof atob === 'function') {
    const bin = atob(padded);
    bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  } else {
    bytes = new Uint8Array(Buffer.from(padded, 'base64'));
  }
  if (bytes.length > MAX_MEMO_BYTES) {
    throw new Error(`Decoded memo exceeds 512 bytes (${bytes.length}).`);
  }
  return {
    text: new TextDecoder('utf-8', { fatal: false }).decode(bytes),
    byteLength: bytes.length,
  };
}

export function buildShieldedBallotZip321(params: {
  ballotBoxAddress: string;
  memo: string;
  proposalTitle: string;
  amountZec?: string;
  network?: ZcashNetwork;
}): {
  uri: string;
  memoBytes: number;
  memoBase64Url: string;
} {
  const addrCheck = validateZcashAddress(
    params.ballotBoxAddress,
    params.network
  );
  if (!addrCheck.valid) {
    throw new Error(addrCheck.error || 'Invalid ballot box address.');
  }
  if (addrCheck.privacy !== 'shielded') {
    throw new Error(
      'Ballot box MUST use a shielded Unified or Sapling address to protect voter privacy and carry encrypted ballot memos.'
    );
  }

  const amount = params.amountZec ?? DEFAULT_BALLOT_DUST_ZEC;
  if (!/^(0|[1-9]\d*)(\.\d{1,8})?$/.test(amount)) {
    throw new Error('Invalid ZEC amount format.');
  }

  const encoded = encodeZip321Memo(params.memo);
  const label = encodeURIComponent(`ZecVoice: ${params.proposalTitle}`).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
  const message = encodeURIComponent(
    'Coercion-resistant shielded governance ballot'
  );

  return {
    uri: `zcash:${addrCheck.address}?amount=${amount}&memo=${encoded.base64url}&label=${label}&message=${message}`,
    memoBytes: encoded.byteLength,
    memoBase64Url: encoded.base64url,
  };
}

export function parseZip321Uri(uri: string): {
  valid: boolean;
  address: string;
  amountZec?: string;
  memo?: string;
  memoBytes?: number;
  errors: string[];
} {
  const errors: string[] = [];
  const trimmed = uri.trim();
  if (!trimmed.toLowerCase().startsWith('zcash:')) {
    return { valid: false, address: '', errors: ['Missing zcash: scheme.'] };
  }
  const body = trimmed.slice(6);
  const qIdx = body.indexOf('?');
  const address = qIdx === -1 ? body : body.slice(0, qIdx);
  const query = qIdx === -1 ? '' : body.slice(qIdx + 1);

  let amountZec: string | undefined;
  let memo: string | undefined;
  let memoBytes: number | undefined;

  if (query) {
    for (const pair of query.split('&').filter(Boolean)) {
      const eq = pair.indexOf('=');
      if (eq === -1) {
        errors.push(`Malformed param: ${pair}`);
        continue;
      }
      const k = pair.slice(0, eq);
      const v = pair.slice(eq + 1);
      if (k === 'amount') amountZec = v;
      if (k === 'memo') {
        try {
          const d = decodeZip321Memo(v);
          memo = d.text;
          memoBytes = d.byteLength;
        } catch (err) {
          errors.push(err instanceof Error ? err.message : 'Bad memo.');
        }
      }
    }
  }

  const check = validateZcashAddress(address);
  if (!check.valid) errors.push(check.error || 'Invalid address.');
  if (check.valid && check.privacy !== 'shielded' && memo) {
    errors.push('Transparent address cannot carry shielded memo.');
  }

  return {
    valid: errors.length === 0,
    address,
    amountZec,
    memo,
    memoBytes,
    errors,
  };
}
