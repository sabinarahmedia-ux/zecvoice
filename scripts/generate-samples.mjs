#!/usr/bin/env node
/**
 * Generates reproducible cryptographic sample audit bundles for CLI verification:
 *   - samples/osi-almaty-42.zecvoice-audit.json           (10/10 PASS)
 *   - samples/osi-almaty-42-tampered.zecvoice-audit.json  (FAIL — flipped vote caught!)
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const BECH32M_CONST = 0x2bc830a3;

function sha256Bytes(buf) {
  return crypto.createHash('sha256').update(buf).digest();
}
function sha256Hex(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest('hex');
}
function bech32Polymod(values) {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >>> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) if ((top >>> i) & 1) chk ^= GEN[i];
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
function convertBits(data, fromBits, toBits, pad) {
  let acc = 0, bits = 0;
  const ret = [], maxv = (1 << toBits) - 1;
  for (const v of data) {
    acc = (acc << fromBits) | v;
    bits += fromBits;
    while (bits >= toBits) {
      bits -= toBits;
      ret.push((acc >> bits) & maxv);
    }
  }
  if (pad && bits > 0) ret.push((acc << (toBits - bits)) & maxv);
  return ret;
}
function encodeBech32m(hrp, bytes) {
  const data = convertBits(Array.from(bytes), 8, 5, true);
  const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...data, 0, 0, 0, 0, 0, 0]) ^ BECH32M_CONST;
  const chk = Array.from({ length: 6 }, (_, i) => (polymod >>> (5 * (5 - i))) & 31);
  return `${hrp}1${[...data, ...chk].map((v) => BECH32_CHARSET[v]).join('')}`;
}
function bytesToBase64Url(bytes) {
  return Buffer.from(bytes).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function hashLeaf(c) {
  return sha256Hex(`ZV_LEAF|${c.toLowerCase()}`);
}
function hashNode(l, r) {
  return sha256Hex(`ZV_NODE|${l.toLowerCase()}|${r.toLowerCase()}`);
}

async function main() {
  const subtle = globalThis.crypto.subtle;
  const proposalId = 'OSI-ALMATY-42';
  const rosterSize = 12;
  const castCount = 9;
  const voters = [];

  for (let i = 0; i < rosterSize; i++) {
    const kp = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const rawPub = new Uint8Array(await subtle.exportKey('raw', kp.publicKey));
    const pubKeyB64Url = bytesToBase64Url(rawPub);
    const commitment = sha256Hex(`ZV_COMMIT|${pubKeyB64Url}`);
    voters.push({ kp, pubKeyB64Url, commitment });
  }

  // Build Merkle Tree
  const layers = [voters.map((v) => hashLeaf(v.commitment))];
  while (layers[layers.length - 1].length > 1) {
    const cur = layers[layers.length - 1];
    const next = [];
    for (let i = 0; i < cur.length; i += 2) {
      next.push(hashNode(cur[i], i + 1 < cur.length ? cur[i + 1] : cur[i]));
    }
    layers.push(next);
  }
  const merkleRoot = layers[layers.length - 1][0];
  const getProof = (idx) => {
    const siblings = [];
    let cursor = idx;
    for (let lvl = 0; lvl < layers.length - 1; lvl++) {
      const layer = layers[lvl];
      const isRight = cursor % 2 === 1;
      const sibIdx = isRight ? cursor - 1 : cursor + 1;
      siblings.push({
        hash: sibIdx < layer.length ? layer[sibIdx] : layer[cursor],
        position: isRight ? 'left' : 'right',
      });
      cursor = Math.floor(cursor / 2);
    }
    return siblings;
  };

  // Build valid Bech32m testnet Unified Address & UIVK
  const uaPayload = Buffer.alloc(48);
  sha256Bytes('ZECVOICE-OSI-ALMATY-42').copy(uaPayload, 0);
  Buffer.from('utest').copy(uaPayload, 32);
  const ballotBoxAddress = encodeBech32m('utest', uaPayload);

  const uivkPayload = Buffer.alloc(64);
  sha256Bytes('ZECVOICE-UIVK-OSI-ALMATY-42').copy(uivkPayload, 0);
  sha256Bytes('ZECVOICE-UIVK-OSI-ALMATY-42-P2').copy(uivkPayload, 32);
  const viewingKeyReference = encodeBech32m('uivktest', uivkPayload);

  const options = [
    'Contractor A — 14.5M ₸ (24-month warranty, itemized audit)',
    'Contractor B — 12.8M ₸ (12-month warranty)',
    'Reject both bids & demand open re-tender',
  ];

  const proposalBase = {
    id: proposalId,
    title: 'Approve 14.5M ₸ Elevator & Roof Renovation Tender',
    organization: 'ОСИ «Алатау-42» (Almaty)',
    description:
      'Coercion-resistant apartment owners vote. Ballots stay encrypted in Zcash shielded memos until closing.',
    options,
    network: 'testnet',
    ballotBoxAddress,
    viewingKeyReference,
    createdAt: '2026-12-20T10:00:00.000Z',
    closesAt: '2026-12-22T10:00:00.000Z',
    rosterMerkleRoot: merkleRoot,
    rosterSize,
  };

  const canonical = JSON.stringify({
    id: proposalBase.id,
    title: proposalBase.title,
    organization: proposalBase.organization,
    options: proposalBase.options,
    network: proposalBase.network,
    ballotBoxAddress: proposalBase.ballotBoxAddress,
    closesAt: proposalBase.closesAt,
    rosterMerkleRoot: proposalBase.rosterMerkleRoot,
    rosterSize: proposalBase.rosterSize,
  });
  const proposal = { ...proposalBase, rulesHash: sha256Hex(`ZV_RULES|${canonical}`) };

  const choices = [0, 2, 0, 1, 0, 2, 0, 1, 2];
  const tally = [0, 0, 0];
  const ballots = [];

  for (let i = 0; i < castCount; i++) {
    const v = voters[i];
    const optIdx = choices[i];
    const nullifier = sha256Hex(`ZV_NULL|${proposalId}|${v.pubKeyB64Url}`).slice(0, 32);
    const msg = new TextEncoder().encode(`ZV_BALLOT|ZV1|${proposalId}|${optIdx}|${nullifier}`);
    const sigBuf = await subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, v.kp.privateKey, msg);
    const sigB64Url = bytesToBase64Url(new Uint8Array(sigBuf));
    const memo = ['ZV1', proposalId, String(optIdx), nullifier, v.pubKeyB64Url, sigB64Url].join('|');
    ballots.push({
      id: `BAL-${String(i + 1).padStart(3, '0')}`,
      memo,
      castAt: new Date(Date.parse('2026-12-20T11:00:00.000Z') + i * 300_000).toISOString(),
      source: 'demo_cryptographic_fixture',
      merkleProof: getProof(i),
    });
    tally[optIdx] += 1;
  }

  const cleanBundle = {
    schemaVersion: 'zecvoice-audit-v1',
    proposal,
    ballots,
    publishedTally: tally,
  };

  // Tampered fixture: secretly flip Ballot #1 from Option 0 to Option 1
  const tamperedBundle = JSON.parse(JSON.stringify(cleanBundle));
  const parts = tamperedBundle.ballots[0].memo.split('|');
  parts[2] = '1';
  tamperedBundle.ballots[0].memo = parts.join('|');

  const outDir = path.join(process.cwd(), 'samples');
  await fs.mkdir(outDir, { recursive: true });
  await fs.writeFile(
    path.join(outDir, 'osi-almaty-42.zecvoice-audit.json'),
    JSON.stringify(cleanBundle, null, 2),
    'utf8'
  );
  await fs.writeFile(
    path.join(outDir, 'osi-almaty-42-tampered.zecvoice-audit.json'),
    JSON.stringify(tamperedBundle, null, 2),
    'utf8'
  );
  console.log('Generated clean and tampered sample audit bundles in samples/.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
