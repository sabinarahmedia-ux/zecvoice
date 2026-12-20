#!/usr/bin/env node
/**
 * Standalone zero-dependency 10-Check CLI Election Auditor for ZecVoice.
 *
 * Usage:
 *   npm run verify-audit -- samples/osi-almaty-42.zecvoice-audit.json
 *   npm run verify-audit -- samples/osi-almaty-42-tampered.zecvoice-audit.json
 */

import fs from 'node:fs/promises';
import crypto from 'node:crypto';

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32_CONST = 1;
const BECH32M_CONST = 0x2bc830a3;

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}

function bech32Polymod(values) {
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

function bech32HrpExpand(hrp) {
  const ret = [];
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) >> 5);
  ret.push(0);
  for (let i = 0; i < hrp.length; i++) ret.push(hrp.charCodeAt(i) & 31);
  return ret;
}

function decodeBech32(str) {
  if (!str || str.length < 8 || str.length > 1024) return null;
  const lower = str.toLowerCase();
  const sep = lower.lastIndexOf('1');
  if (sep < 1 || sep + 7 > lower.length) return null;
  const hrp = lower.slice(0, sep);
  const data = [];
  for (const ch of lower.slice(sep + 1)) {
    const idx = BECH32_CHARSET.indexOf(ch);
    if (idx === -1) return null;
    data.push(idx);
  }
  const mod = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
  if (mod === BECH32_CONST) return { hrp, encoding: 'bech32' };
  if (mod === BECH32M_CONST) return { hrp, encoding: 'bech32m' };
  return null;
}

function hashLeaf(commitmentHex) {
  return sha256Hex(`ZV_LEAF|${commitmentHex.toLowerCase()}`);
}

function hashNode(leftHex, rightHex) {
  return sha256Hex(`ZV_NODE|${leftHex.toLowerCase()}|${rightHex.toLowerCase()}`);
}

function verifyMerkleProof(commitmentHex, siblings, expectedRoot) {
  let computed = hashLeaf(commitmentHex);
  for (const step of siblings) {
    computed =
      step.position === 'left'
        ? hashNode(step.hash, computed)
        : hashNode(computed, step.hash);
  }
  return computed === expectedRoot.trim().toLowerCase();
}

function base64UrlToBytes(b64url) {
  const padded =
    b64url.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (b64url.length % 4)) % 4);
  return new Uint8Array(Buffer.from(padded, 'base64'));
}

async function verifyEcdsaBallot(proposalId, optIdx, nullifier, pubKeyB64Url, sigB64Url) {
  try {
    const rawPub = base64UrlToBytes(pubKeyB64Url);
    const sigBytes = base64UrlToBytes(sigB64Url);
    const pubKey = await globalThis.crypto.subtle.importKey(
      'raw',
      rawPub,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );
    const msg = new TextEncoder().encode(
      `ZV_BALLOT|ZV1|${proposalId}|${optIdx}|${nullifier}`
    );
    return await globalThis.crypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      sigBytes,
      msg
    );
  } catch {
    return false;
  }
}

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error('Usage: npm run verify-audit -- <file.zecvoice-audit.json>');
    process.exit(2);
  }

  const raw = await fs.readFile(filePath, 'utf8');
  const bundle = JSON.parse(raw);
  const { proposal, ballots, publishedTally } = bundle;

  console.log(`\nZecVoice Independent 10-Check CLI Election Auditor`);
  console.log(`Proposal:    ${proposal.id} — ${proposal.title}`);
  console.log(`Merkle Root: ${proposal.rosterMerkleRoot}`);
  console.log('------------------------------------------------------------------');

  let passed = 0;
  const report = (num, name, ok, detail) => {
    if (ok) passed += 1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  #${String(num).padStart(2, '0')} ${name}: ${detail}`);
  };

  // Check 1: Rules Hash
  const canonical = JSON.stringify({
    id: proposal.id,
    title: proposal.title,
    organization: proposal.organization,
    options: proposal.options,
    network: proposal.network,
    ballotBoxAddress: proposal.ballotBoxAddress,
    closesAt: proposal.closesAt,
    rosterMerkleRoot: proposal.rosterMerkleRoot,
    rosterSize: proposal.rosterSize,
  });
  const expectedRulesHash = sha256Hex(`ZV_RULES|${canonical}`);
  report(
    1,
    'Rules & Roster Hash',
    expectedRulesHash === proposal.rulesHash,
    expectedRulesHash === proposal.rulesHash
      ? 'Matches immutable SHA-256 commitment'
      : 'MISMATCH — election parameters modified!'
  );

  // Check 2: Shielded Ballot Box Bech32m / Bech32 Checksum
  const decodedAddr = decodeBech32(String(proposal.ballotBoxAddress || ''));
  const validShieldedBox =
    decodedAddr !== null &&
    ((proposal.network === 'testnet' &&
      ((decodedAddr.hrp === 'utest' && decodedAddr.encoding === 'bech32m') ||
        (decodedAddr.hrp === 'ztestsapling' && decodedAddr.encoding === 'bech32'))) ||
      (proposal.network === 'mainnet' &&
        ((decodedAddr.hrp === 'u' && decodedAddr.encoding === 'bech32m') ||
          (decodedAddr.hrp === 'zs' && decodedAddr.encoding === 'bech32'))));
  report(
    2,
    'Shielded Ballot Box Checksum',
    validShieldedBox,
    validShieldedBox
      ? `Valid shielded ${decodedAddr.hrp} (${decodedAddr.encoding}) on ${proposal.network}`
      : 'Invalid checksum or non-shielded address'
  );

  // Check 3: Read-Only Viewing Key Safety
  const vk = String(proposal.viewingKeyReference || '').trim();
  const isDangerKey =
    vk.toLowerCase().startsWith('secret-extended-key') ||
    vk.toLowerCase().startsWith('zprv') ||
    vk.toLowerCase().startsWith('xprv');
  let vkOk = true;
  let vkDetail = 'No viewing key attached yet (zero spend keys present)';
  if (isDangerKey) {
    vkOk = false;
    vkDetail = 'SECURITY VIOLATION: spending key leaked in audit bundle!';
  } else if (vk) {
    const decVk = decodeBech32(vk);
    const validHrps =
      proposal.network === 'testnet'
        ? ['uviewtest', 'uivktest']
        : ['uview', 'uivk'];
    vkOk = decVk !== null && decVk.encoding === 'bech32m' && validHrps.includes(decVk.hrp);
    vkDetail = vkOk
      ? `Valid Bech32m read-only ${decVk.hrp} key`
      : 'Invalid Bech32m viewing key checksum or network mismatch';
  }
  report(3, 'Viewing Key & Zero-Spend-Key', vkOk, vkDetail);

  let schemaBad = 0;
  let sigBad = 0;
  let merkleBad = 0;
  let nullBad = 0;
  let boundsBad = 0;
  let txidBad = 0;
  const seenNullifiers = new Set();
  const seenTxids = new Set();
  const recomputed = proposal.options.map(() => 0);
  let validCount = 0;

  for (const b of ballots) {
    let rowHasError = false;
    if (b.txid && String(b.txid).trim() !== '') {
      const tx = String(b.txid).trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(tx) || seenTxids.has(tx)) {
        txidBad += 1;
        rowHasError = true;
      } else {
        seenTxids.add(tx);
      }
    }

    const bytes = Buffer.byteLength(b.memo || '', 'utf8');
    const parts = String(b.memo || '').split('|');
    if (bytes > 512 || parts.length !== 6 || parts[0] !== 'ZV1' || parts[1] !== proposal.id) {
      schemaBad += 1;
      continue;
    }
    const optIdx = Number(parts[2]);
    const nullifier = parts[3];
    const pubKey = parts[4];
    const sig = parts[5];

    const sigOk = await verifyEcdsaBallot(proposal.id, optIdx, nullifier, pubKey, sig);
    if (!sigOk) sigBad += 1;

    const commitment = sha256Hex(`ZV_COMMIT|${pubKey}`);
    const merkleOk = verifyMerkleProof(commitment, b.merkleProof || [], proposal.rosterMerkleRoot);
    if (!merkleOk) merkleBad += 1;

    const expectedNull = sha256Hex(`ZV_NULL|${proposal.id}|${pubKey}`).slice(0, 32);
    const nullOk = expectedNull === nullifier && !seenNullifiers.has(nullifier);
    if (!nullOk) nullBad += 1;
    else seenNullifiers.add(nullifier);

    const boundsOk = Number.isInteger(optIdx) && optIdx >= 0 && optIdx < proposal.options.length;
    if (!boundsOk) boundsBad += 1;

    if (!rowHasError && sigOk && merkleOk && nullOk && boundsOk) {
      recomputed[optIdx] += 1;
      validCount += 1;
    }
  }

  report(4, 'ZIP-321 Memo Schema (<= 512 B)', schemaBad === 0, `${ballots.length - schemaBad}/${ballots.length} valid`);
  report(5, 'ECDSA P-256 Ballot Signatures', sigBad === 0, sigBad === 0 ? 'All signatures authentic' : `${sigBad} TAMPERED signature(s)`);
  report(6, 'Merkle Eligibility Proofs', merkleBad === 0, merkleBad === 0 ? 'All voters in locked root' : `${merkleBad} UNAUTHORIZED ballot(s)`);
  report(7, 'Unique Proposal Nullifiers', nullBad === 0, nullBad === 0 ? `${seenNullifiers.size} unique nullifiers` : `${nullBad} DUPLICATE/FORGED nullifier(s)`);
  report(8, 'Choice Bounds & Roster Cap', boundsBad === 0 && validCount <= proposal.rosterSize, `Turnout ${validCount}/${proposal.rosterSize}`);
  report(9, 'On-Chain TxID Integrity', txidBad === 0, txidBad === 0 ? `${seenTxids.size} valid unique TxID(s)` : `${txidBad} INVALID/DUPLICATE TxID(s)`);

  const tallyOk =
    Array.isArray(publishedTally) &&
    publishedTally.length === recomputed.length &&
    publishedTally.every((v, i) => v === recomputed[i]);
  report(
    10,
    'Deterministic Tally Match',
    tallyOk,
    `Published [${publishedTally.join(', ')}] vs Verified [${recomputed.join(', ')}]`
  );

  console.log('------------------------------------------------------------------');
  console.log(`VERDICT: ${passed}/10 checks passed -> ${passed === 10 ? 'VALID ELECTION' : 'TAMPERING DETECTED'}\n`);
  process.exit(passed === 10 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
