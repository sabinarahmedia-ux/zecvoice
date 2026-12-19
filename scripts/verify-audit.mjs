#!/usr/bin/env node
/**
 * Standalone zero-dependency CLI Election Auditor for ZecVoice.
 *
 * Usage:
 *   npm run verify-audit -- path/to/election.zecvoice-audit.json
 *
 * Runs all 8 independent cryptographic checks using Node.js built-in Web Crypto:
 *   1. Proposal Rules & Roster Hash Integrity
 *   2. Shielded Ballot Box Address Prefix / Format
 *   3. ZIP-321 Ballot Memo Schema & 512-Byte Budget
 *   4. ECDSA P-256 Ballot Signature Authenticity
 *   5. Domain-Separated SHA-256 Merkle Voter Eligibility Proof
 *   6. Proposal-Scoped Nullifier Derivation & 1-Person-1-Vote Deduplication
 *   7. Option Bounds & Roster Turnout Cap
 *   8. Deterministic Public Tally Recomputation
 */

import fs from 'node:fs/promises';
import crypto from 'node:crypto';

function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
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

  console.log(`\nZecVoice Independent CLI Election Auditor`);
  console.log(`Proposal: ${proposal.id} — ${proposal.title}`);
  console.log(`Merkle Root: ${proposal.rosterMerkleRoot}`);
  console.log('------------------------------------------------------------');

  let passed = 0;
  const report = (num, name, ok, detail) => {
    if (ok) passed += 1;
    console.log(`${ok ? 'PASS' : 'FAIL'}  #${num} ${name}: ${detail}`);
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
      : 'MISMATCH — election parameters modified'
  );

  // Check 2: Shielded Ballot Box
  const addrLower = String(proposal.ballotBoxAddress || '').toLowerCase();
  const isShieldedPrefix =
    (proposal.network === 'testnet' &&
      (addrLower.startsWith('utest1') || addrLower.startsWith('ztestsapling1'))) ||
    (proposal.network === 'mainnet' &&
      (addrLower.startsWith('u1') || addrLower.startsWith('zs1')));
  report(
    2,
    'Shielded Ballot Box',
    isShieldedPrefix,
    isShieldedPrefix
      ? `Shielded ${proposal.network} address (${addrLower.slice(0, 18)}...)`
      : 'Non-shielded or network-mismatched address'
  );

  let schemaBad = 0;
  let sigBad = 0;
  let merkleBad = 0;
  let nullBad = 0;
  let boundsBad = 0;
  const seenNullifiers = new Set();
  const recomputed = proposal.options.map(() => 0);
  let validCount = 0;

  for (const b of ballots) {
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

    if (sigOk && merkleOk && nullOk && boundsOk) {
      recomputed[optIdx] += 1;
      validCount += 1;
    }
  }

  report(3, 'ZIP-321 Memo Schema (<= 512 B)', schemaBad === 0, `${ballots.length - schemaBad}/${ballots.length} valid`);
  report(4, 'ECDSA P-256 Ballot Signatures', sigBad === 0, sigBad === 0 ? 'All signatures authentic' : `${sigBad} TAMPERED signature(s)`);
  report(5, 'Merkle Eligibility Proofs', merkleBad === 0, merkleBad === 0 ? 'All voters in locked root' : `${merkleBad} UNAUTHORIZED ballot(s)`);
  report(6, 'Unique Proposal Nullifiers', nullBad === 0, nullBad === 0 ? `${seenNullifiers.size} unique nullifiers` : `${nullBad} DUPLICATE/FORGED nullifier(s)`);
  report(7, 'Choice Bounds & Roster Cap', boundsBad === 0 && validCount <= proposal.rosterSize, `Turnout ${validCount}/${proposal.rosterSize}`);

  const tallyOk =
    Array.isArray(publishedTally) &&
    publishedTally.length === recomputed.length &&
    publishedTally.every((v, i) => v === recomputed[i]);
  report(
    8,
    'Deterministic Tally Match',
    tallyOk,
    `Published [${publishedTally.join(', ')}] vs Verified [${recomputed.join(', ')}]`
  );

  console.log('------------------------------------------------------------');
  console.log(`VERDICT: ${passed}/8 checks passed -> ${passed === 8 ? 'VALID ELECTION' : 'TAMPERING DETECTED'}\n`);
  process.exit(passed === 8 ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
