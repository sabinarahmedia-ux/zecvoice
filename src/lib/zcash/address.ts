/**
 * Pure TypeScript Zcash address & viewing-key validator + spend-key leak guard.
 *
 * Implements:
 * - Bech32m (ZIP-316) checksum validation for Unified Addresses (u1 / utest1)
 * - Bech32m (ZIP-316) checksum validation for Unified Viewing Keys (uview1 / uviewtest1 / uivk1 / uivktest1)
 * - Bech32 (BIP-173) checksum validation for Sapling addresses (zs1 / ztestsapling1)
 * - Base58Check (double-SHA256) checksum validation for Transparent addresses (t1 / t3 / tm / t2)
 * - Active Spend-Key & BIP-39 Mnemonic Leak Guard (blocks accidental secret paste!)
 */

export type ZcashNetwork = 'mainnet' | 'testnet';
export type ZcashAddressType =
  | 'unified'
  | 'sapling'
  | 'transparent_p2pkh'
  | 'transparent_p2sh'
  | 'unknown';
export type PrivacyLevel = 'shielded' | 'transparent' | 'invalid';

export interface AddressValidationResult {
  valid: boolean;
  address: string;
  type: ZcashAddressType;
  network: ZcashNetwork | null;
  privacy: PrivacyLevel;
  warnings: string[];
  error?: string;
}

export interface ViewingKeyValidationResult {
  valid: boolean;
  keyType: 'ufvk' | 'uivk' | 'placeholder' | 'spend_key_danger' | 'invalid';
  network: ZcashNetwork | null;
  error?: string;
  warning?: string;
}

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;
const BASE58_ALPHABET =
  '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >>> i) & 1) chk ^= GEN[i];
    }
  }
  return chk >>> 0;
}

function bech32HrpExpand(hrp: string): number[] {
  const ret: number[] = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

export function decodeBech32(str: string): {
  hrp: string;
  data: number[];
  encoding: 'bech32' | 'bech32m';
} | null {
  if (str.length < 8 || str.length > 1024) return null;
  let hasLower = false;
  let hasUpper = false;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 33 || c > 126) return null;
    if (c >= 97 && c <= 122) hasLower = true;
    if (c >= 65 && c <= 90) hasUpper = true;
  }
  if (hasLower && hasUpper) return null;
  const lower = str.toLowerCase();
  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length) return null;
  const hrp = lower.slice(0, sep);
  const dataPart = lower.slice(sep + 1);
  const data: number[] = [];
  for (let i = 0; i < dataPart.length; i++) {
    const idx = BECH32_CHARSET.indexOf(dataPart[i]);
    if (idx === -1) return null;
    data.push(idx);
  }
  const mod = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
  if (mod === BECH32_CONST) {
    return { hrp, data: data.slice(0, -6), encoding: 'bech32' };
  }
  if (mod === BECH32M_CONST) {
    return { hrp, data: data.slice(0, -6), encoding: 'bech32m' };
  }
  return null;
}

export function encodeBech32(
  hrp: string,
  data: number[],
  encoding: 'bech32' | 'bech32m'
): string {
  const constant = encoding === 'bech32m' ? BECH32M_CONST : BECH32_CONST;
  const values = [...bech32HrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0];
  const polymod = bech32Polymod(values) ^ constant;
  const checksum: number[] = [];
  for (let i = 0; i < 6; i++) {
    checksum.push((polymod >>> (5 * (5 - i))) & 31);
  }
  return (
    hrp +
    '1' +
    [...data, ...checksum].map((v) => BECH32_CHARSET[v]).join('')
  );
}

export function convertBits(
  data: number[],
  fromBits: number,
  toBits: number,
  pad: boolean
): number[] | null {
  let acc = 0;
  let bits = 0;
  const ret: number[] = [];
  const maxv = (1 << toBits) - 1;
  for (const value of data) {
    if (value < 0 || value >> fromBits !== 0) return null;
    acc = (acc << fromBits) | value;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (pad) {
    if (bits > 0) ret.push((acc << (toBits - bits)) & maxv);
  } else if (bits >= fromBits || ((acc << (toBits - bits)) & maxv) !== 0) {
    return null;
  }
  return ret;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1,
  0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147,
  0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b,
  0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Bytes(bytes: Uint8Array): Uint8Array {
  const l = bytes.length;
  const bitLen = l * 8;
  const paddedLen = Math.ceil((l + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[l] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) =>
    outView.setUint32(idx * 4, val, false)
  );
  return out;
}

export function sha256Hex(input: string | Uint8Array): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const digest = sha256Bytes(bytes);
  return Array.from(digest)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function decodeBase58Check(input: string): Uint8Array | null {
  if (input.length < 6 || input.length > 100) return null;
  const bytes: number[] = [0];
  for (let i = 0; i < input.length; i++) {
    const val = BASE58_ALPHABET.indexOf(input[i]);
    if (val === -1) return null;
    let carry = val;
    for (let j = 0; j < bytes.length; j++) {
      carry += bytes[j] * 58;
      bytes[j] = carry & 0xff;
      carry >>= 8;
    }
    while (carry > 0) {
      bytes.push(carry & 0xff);
      carry >>= 8;
    }
  }
  for (let i = 0; i < input.length && input[i] === '1'; i++) bytes.push(0);
  bytes.reverse();
  if (bytes.length < 5) return null;
  const payload = new Uint8Array(bytes.slice(0, -4));
  const checksum = bytes.slice(-4);
  const hash = sha256Bytes(sha256Bytes(payload));
  for (let i = 0; i < 4; i++) {
    if (hash[i] !== checksum[i]) return null;
  }
  return payload;
}

export function encodeBase58Check(payload: Uint8Array): string {
  const checksum = sha256Bytes(sha256Bytes(payload)).slice(0, 4);
  const full = new Uint8Array(payload.length + 4);
  full.set(payload);
  full.set(checksum, payload.length);
  const digits = [0];
  for (let i = 0; i < full.length; i++) {
    let carry = full[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = Math.floor(carry / 58);
    }
    while (carry > 0) {
      digits.push(carry % 58);
      carry = Math.floor(carry / 58);
    }
  }
  let leading = '';
  for (let i = 0; i < full.length && full[i] === 0; i++) leading += '1';
  return (
    leading +
    digits
      .reverse()
      .map((d) => BASE58_ALPHABET[d])
      .join('')
  );
}

/**
 * Detects dangerous secret material (Sapling/Orchard spending keys or 12/24-word seed phrases)
 * so ZecVoice actively refuses to accept or publish spend authority!
 */
export function detectSpendKeyOrSeedLeak(raw: string): string | null {
  const trimmed = raw.trim();
  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('secret-extended-key-main') ||
    lower.startsWith('secret-extended-key-test') ||
    lower.startsWith('zprv') ||
    lower.startsWith('xprv')
  ) {
    return 'SECURITY BLOCK: Spend key detected! Never paste spending keys into a public audit tool — use a read-only Unified Viewing Key (uview1 / uviewtest1 / uivk1 / uivktest1).';
  }
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (
    (words.length === 12 || words.length === 24) &&
    words.every((w) => /^[a-z]{3,10}$/.test(w))
  ) {
    return 'SECURITY BLOCK: Possible 12/24-word recovery seed phrase detected! Never paste seed phrases here.';
  }
  return null;
}

/**
 * Validates a Zcash Unified Full/Incoming Viewing Key (ZIP-316 Bech32m) and
 * blocks any accidental spending key or mnemonic paste.
 */
export function validateUnifiedViewingKey(
  rawKey: string | undefined,
  expectedNetwork?: ZcashNetwork
): ViewingKeyValidationResult {
  const key = (rawKey ?? '').trim();
  if (!key) {
    return {
      valid: true,
      keyType: 'placeholder',
      network: expectedNetwork ?? null,
      warning: 'No viewing key attached yet (attach uviewtest1/uivktest1 at election close).',
    };
  }

  const danger = detectSpendKeyOrSeedLeak(key);
  if (danger) {
    return {
      valid: false,
      keyType: 'spend_key_danger',
      network: null,
      error: danger,
    };
  }

  const decoded = decodeBech32(key);
  if (!decoded || decoded.encoding !== 'bech32m') {
    return {
      valid: false,
      keyType: 'invalid',
      network: null,
      error: 'Viewing key must be a valid Bech32m-encoded ZIP-316 UFVK (uview1/uviewtest1) or UIVK (uivk1/uivktest1).',
    };
  }

  const bytes = convertBits(decoded.data, 5, 8, false);
  if (!bytes || bytes.length < 48) {
    return {
      valid: false,
      keyType: 'invalid',
      network: null,
      error: 'Viewing key payload is shorter than ZIP-316 minimum.',
    };
  }

  const hrpMap: Record<
    string,
    { keyType: 'ufvk' | 'uivk'; network: ZcashNetwork }
  > = {
    uview: { keyType: 'ufvk', network: 'mainnet' },
    uviewtest: { keyType: 'ufvk', network: 'testnet' },
    uivk: { keyType: 'uivk', network: 'mainnet' },
    uivktest: { keyType: 'uivk', network: 'testnet' },
  };

  const matched = hrpMap[decoded.hrp];
  if (!matched) {
    return {
      valid: false,
      keyType: 'invalid',
      network: null,
      error: `Unrecognized viewing key HRP "${decoded.hrp}". Expected uview, uviewtest, uivk, or uivktest.`,
    };
  }

  if (expectedNetwork && matched.network !== expectedNetwork) {
    return {
      valid: false,
      keyType: matched.keyType,
      network: matched.network,
      error: `Network mismatch: viewing key is for ${matched.network}, election requires ${expectedNetwork}.`,
    };
  }

  return {
    valid: true,
    keyType: matched.keyType,
    network: matched.network,
  };
}

export function validateZcashAddress(
  rawAddress: string,
  expectedNetwork?: ZcashNetwork
): AddressValidationResult {
  const address = rawAddress.trim();
  const warnings: string[] = [];
  if (!address) {
    return {
      valid: false,
      address,
      type: 'unknown',
      network: null,
      privacy: 'invalid',
      warnings,
      error: 'Address is empty.',
    };
  }

  const leak = detectSpendKeyOrSeedLeak(address);
  if (leak) {
    return {
      valid: false,
      address,
      type: 'unknown',
      network: null,
      privacy: 'invalid',
      warnings,
      error: leak,
    };
  }

  const lower = address.toLowerCase();
  if (
    lower.startsWith('u1') ||
    lower.startsWith('utest1') ||
    lower.startsWith('zs1') ||
    lower.startsWith('ztestsapling1')
  ) {
    const decoded = decodeBech32(address);
    if (!decoded) {
      return {
        valid: false,
        address,
        type: 'unknown',
        network: null,
        privacy: 'invalid',
        warnings,
        error: 'Invalid Bech32/Bech32m checksum.',
      };
    }
    const bytes = convertBits(decoded.data, 5, 8, false);
    if (!bytes) {
      return {
        valid: false,
        address,
        type: 'unknown',
        network: null,
        privacy: 'invalid',
        warnings,
        error: 'Invalid 5-to-8 bit Bech32 padding.',
      };
    }

    if (decoded.hrp === 'u' || decoded.hrp === 'utest') {
      const network: ZcashNetwork = decoded.hrp === 'u' ? 'mainnet' : 'testnet';
      if (decoded.encoding !== 'bech32m' || bytes.length < 48) {
        return {
          valid: false,
          address,
          type: 'unified',
          network,
          privacy: 'invalid',
          warnings,
          error: 'Unified Address (ZIP-316) requires Bech32m and >= 48-byte payload.',
        };
      }
      if (expectedNetwork && expectedNetwork !== network) {
        return {
          valid: false,
          address,
          type: 'unified',
          network,
          privacy: 'shielded',
          warnings,
          error: `Network mismatch: address is ${network}, election requires ${expectedNetwork}.`,
        };
      }
      return {
        valid: true,
        address,
        type: 'unified',
        network,
        privacy: 'shielded',
        warnings,
      };
    }

    if (decoded.hrp === 'zs' || decoded.hrp === 'ztestsapling') {
      const network: ZcashNetwork = decoded.hrp === 'zs' ? 'mainnet' : 'testnet';
      if (decoded.encoding !== 'bech32' || bytes.length !== 43) {
        return {
          valid: false,
          address,
          type: 'sapling',
          network,
          privacy: 'invalid',
          warnings,
          error: 'Sapling address requires Bech32 and exact 43-byte payload.',
        };
      }
      if (expectedNetwork && expectedNetwork !== network) {
        return {
          valid: false,
          address,
          type: 'sapling',
          network,
          privacy: 'shielded',
          warnings,
          error: `Network mismatch: address is ${network}, election requires ${expectedNetwork}.`,
        };
      }
      warnings.push('Legacy Sapling ballot box; Unified Address (u1/utest1) preferred.');
      return {
        valid: true,
        address,
        type: 'sapling',
        network,
        privacy: 'shielded',
        warnings,
      };
    }
  }

  const b58 = decodeBase58Check(address);
  if (b58 && b58.length === 22) {
    const prefix = (b58[0] << 8) | b58[1];
    let type: ZcashAddressType = 'unknown';
    let network: ZcashNetwork | null = null;
    if (prefix === 0x1cb8) {
      type = 'transparent_p2pkh';
      network = 'mainnet';
    } else if (prefix === 0x1cbd) {
      type = 'transparent_p2sh';
      network = 'mainnet';
    } else if (prefix === 0x1d25) {
      type = 'transparent_p2pkh';
      network = 'testnet';
    } else if (prefix === 0x1cba) {
      type = 'transparent_p2sh';
      network = 'testnet';
    }
    if (network) {
      warnings.push(
        'Ballot boxes MUST be shielded (Unified/Sapling). Transparent addresses cannot carry encrypted ballot memos.'
      );
      return {
        valid: true,
        address,
        type,
        network,
        privacy: 'transparent',
        warnings,
      };
    }
  }

  return {
    valid: false,
    address,
    type: 'unknown',
    network: null,
    privacy: 'invalid',
    warnings,
    error: 'Unrecognized or invalid Zcash address checksum.',
  };
}

export function buildBallotBoxTestnetUA(seedTag = 'ZECVOICE-OSI-ALMATY-2026'): string {
  const payload = new Uint8Array(48);
  const hash = sha256Bytes(new TextEncoder().encode(seedTag));
  payload.set(hash, 0);
  const hrpBytes = new TextEncoder().encode('utest');
  payload.set(hrpBytes, 32);
  const fiveBit = convertBits(Array.from(payload), 8, 5, true)!;
  return encodeBech32('utest', fiveBit, 'bech32m');
}

export function buildSampleTestnetUivk(seedTag = 'ZECVOICE-UIVK-ALMATY-2026'): string {
  const payload = new Uint8Array(64);
  const h1 = sha256Bytes(new TextEncoder().encode(seedTag));
  const h2 = sha256Bytes(new TextEncoder().encode(`${seedTag}-PART2`));
  payload.set(h1, 0);
  payload.set(h2, 32);
  const fiveBit = convertBits(Array.from(payload), 8, 5, true)!;
  return encodeBech32('uivktest', fiveBit, 'bech32m');
}

export function isValidTxid(txid: string): boolean {
  return /^[a-fA-F0-9]{64}$/.test(txid.trim());
}
