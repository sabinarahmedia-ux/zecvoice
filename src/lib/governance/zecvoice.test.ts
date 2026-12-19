import { describe, expect, it } from 'vitest';
import {
  buildBallotBoxTestnetUA,
  convertBits,
  encodeBase58Check,
  encodeBech32,
  validateZcashAddress,
} from '../zcash/address';
import {
  buildShieldedBallotZip321,
  decodeZip321Memo,
  encodeZip321Memo,
  parseZip321Uri,
} from '../zcash/zip321';
import {
  buildMerkleTree,
  getMerkleProof,
  hashLeaf,
  hashNode,
  verifyMerkleProof,
} from '../crypto/merkle';
import {
  createSignedBallotMemo,
  deriveNullifier,
  generateVoterCredential,
  parseBallotMemo,
  verifyBallotSignatureAndNullifier,
} from '../crypto/ballot';
import {
  applyTamperAttack,
  computeProposalRulesHash,
  verifyElectionBundle,
} from './audit';
import {
  createLiveElectionFromTemplate,
  KAZAKHSTAN_TEMPLATES,
} from './presets';

function makeValidTransparent(prefix: [number, number]): string {
  const payload = new Uint8Array(22);
  payload[0] = prefix[0];
  payload[1] = prefix[1];
  for (let i = 2; i < 22; i++) payload[i] = i * 3;
  return encodeBase58Check(payload);
}

function makeValidSapling(hrp: 'zs' | 'ztestsapling'): string {
  const payload = new Uint8Array(43);
  for (let i = 0; i < 43; i++) payload[i] = (i * 9 + 1) & 0xff;
  return encodeBech32(hrp, convertBits(Array.from(payload), 8, 5, true)!, 'bech32');
}

describe('Zcash Shielded Ballot Box & ZIP-321 Guarantees', () => {
  it('accepts valid testnet Unified and Sapling ballot boxes', () => {
    const ua = buildBallotBoxTestnetUA('TEST-BOX-1');
    const rUa = validateZcashAddress(ua, 'testnet');
    expect(rUa.valid).toBe(true);
    expect(rUa.privacy).toBe('shielded');
    expect(rUa.type).toBe('unified');

    const sap = makeValidSapling('ztestsapling');
    const rSap = validateZcashAddress(sap, 'testnet');
    expect(rSap.valid).toBe(true);
    expect(rSap.privacy).toBe('shielded');
  });

  it('rejects transparent addresses for ballot boxes to prevent memo/privacy leak', () => {
    const tAddr = makeValidTransparent([0x1d, 0x25]);
    const check = validateZcashAddress(tAddr, 'testnet');
    expect(check.privacy).toBe('transparent');
    expect(() =>
      buildShieldedBallotZip321({
        ballotBoxAddress: tAddr,
        memo: 'ZV1|TEST|0|abc',
        proposalTitle: 'Test Vote',
        network: 'testnet',
      })
    ).toThrow(/shielded/i);
  });

  it('rejects network mismatch and corrupted Bech32m checksums', () => {
    const ua = buildBallotBoxTestnetUA('TEST-BOX-2');
    expect(validateZcashAddress(ua, 'mainnet').valid).toBe(false);
    const corrupted = ua.slice(0, -1) + (ua.endsWith('q') ? 'p' : 'q');
    expect(validateZcashAddress(corrupted, 'testnet').valid).toBe(false);
  });

  it('encodes and round-trips signed ballots cleanly inside ZIP-321 (<= 512 bytes)', async () => {
    const voter = await generateVoterCredential('Apt #1');
    const signed = await createSignedBallotMemo({
      proposalId: 'OSI-ALMATY-42',
      optionIndex: 1,
      credential: voter,
    });
    expect(signed.byteLength).toBeLessThanOrEqual(512);
    expect(signed.byteLength).toBeGreaterThan(150);

    const ua = buildBallotBoxTestnetUA('OSI-BOX');
    const zip = buildShieldedBallotZip321({
      ballotBoxAddress: ua,
      memo: signed.memo,
      proposalTitle: 'OSI Renovation Vote',
      network: 'testnet',
    });
    expect(zip.memoBase64Url).not.toContain('=');

    const parsedUri = parseZip321Uri(zip.uri);
    expect(parsedUri.valid).toBe(true);
    expect(parsedUri.memo).toBe(signed.memo);

    const dec = decodeZip321Memo(encodeZip321Memo(signed.memo).base64url);
    expect(dec.text).toBe(signed.memo);
  });
});

describe('Domain-Separated Merkle Tree for Anonymous Voter Rosters', () => {
  it('generates and verifies proofs for odd and even roster sizes', () => {
    const commitments = Array.from({ length: 11 }, (_, i) =>
      `${i.toString(16).padStart(2, '0')}`.repeat(32)
    );
    const tree = buildMerkleTree(commitments);
    for (const c of commitments) {
      const proof = getMerkleProof(tree, c)!;
      expect(proof).not.toBeNull();
      expect(verifyMerkleProof(c, proof.siblings, tree.root)).toBe(true);
    }

    // Outsider commitment must fail verification against locked root
    const outsider = 'ff'.repeat(32);
    const stolenProof = getMerkleProof(tree, commitments[0])!;
    expect(verifyMerkleProof(outsider, stolenProof.siblings, tree.root)).toBe(
      false
    );
  });

  it('strictly domain-separates leaves from internal nodes', () => {
    const a = 'aa'.repeat(32);
    expect(hashLeaf(a)).not.toBe(hashNode(a, a));
  });
});

describe('ECDSA P-256 Ballot Signatures & Proposal-Scoped Nullifiers', () => {
  it('produces deterministic nullifiers per proposal and unlinkable nullifiers across proposals', async () => {
    const v = await generateVoterCredential('Student #7');
    const n1a = deriveNullifier('PROP-A', v.pubKeyB64Url);
    const n1b = deriveNullifier('PROP-A', v.pubKeyB64Url);
    const n2 = deriveNullifier('PROP-B', v.pubKeyB64Url);
    expect(n1a).toBe(n1b);
    expect(n1a).not.toBe(n2);
    expect(n1a).toHaveLength(32);
  });

  it('verifies authentic ballot signatures and rejects 1-bit choice tampering', async () => {
    const v = await generateVoterCredential('Apt #5');
    const signed = await createSignedBallotMemo({
      proposalId: 'OSI-ALMATY-42',
      optionIndex: 0,
      credential: v,
    });
    const parsed = parseBallotMemo(signed.memo);
    expect(parsed.valid).toBe(true);
    const ok = await verifyBallotSignatureAndNullifier(parsed);
    expect(ok.signatureValid).toBe(true);
    expect(ok.nullifierValid).toBe(true);

    // Flip choice from 0 to 2
    const tamperedMemo = signed.memo.replace('|0|', '|2|');
    const tamperedParsed = parseBallotMemo(tamperedMemo);
    const bad = await verifyBallotSignatureAndNullifier(tamperedParsed);
    expect(bad.signatureValid).toBe(false);
  });

  it('extracts ZV1 ballot memos cleanly from Zingo/Unstoppable JSON exports', async () => {
    const v = await generateVoterCredential('Resident #3');
    const signed = await createSignedBallotMemo({
      proposalId: 'CIVIC-ASTANA-GRANT',
      optionIndex: 2,
      credential: v,
    });
    const walletJson = JSON.stringify({
      txid: 'b'.repeat(64),
      memos: [signed.memo],
    });
    const parsed = parseBallotMemo(walletJson);
    expect(parsed.valid).toBe(true);
    expect(parsed.optionIndex).toBe(2);
    expect(parsed.proposalId).toBe('CIVIC-ASTANA-GRANT');
  });
});

describe('8-Check Independent Election Auditor & Adversarial Attacks', () => {
  it('passes all 8/8 checks on a clean cryptographic Almaty ОСИ election', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 8,
    });
    const report = await verifyElectionBundle(live.bundle);
    expect(report.allPassed).toBe(true);
    expect(report.passedCount).toBe(8);
    expect(report.totalChecks).toBe(8);
    expect(report.validBallotCount).toBe(8);
    expect(report.rejectedBallotCount).toBe(0);
  });

  it('Attack 1 (Flip 1 Vote): caught immediately by Check 4 (ECDSA_SIG)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'flip_vote');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    const sigCheck = report.checks.find((c) => c.code === 'ECDSA_SIG')!;
    expect(sigCheck.passed).toBe(false);
  });

  it('Attack 2 (Double-Vote): caught immediately by Check 6 (NULLIFIER_UNIQUE)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'double_vote');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    const nullCheck = report.checks.find((c) => c.code === 'NULLIFIER_UNIQUE')!;
    expect(nullCheck.passed).toBe(false);
  });

  it('Attack 3 (Stuff Fake Voter): caught immediately by Check 5 (MERKLE_ROSTER)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(
      live.bundle,
      'stuff_fake_voter'
    );
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    const merkleCheck = report.checks.find((c) => c.code === 'MERKLE_ROSTER')!;
    expect(merkleCheck.passed).toBe(false);
  });

  it('Attack 4 (Inflate Tally +1): caught immediately by Check 8 (TALLY_MATCH)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'inflate_tally');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    const tallyCheck = report.checks.find((c) => c.code === 'TALLY_MATCH')!;
    expect(tallyCheck.passed).toBe(false);
  });

  it('catches tampered proposal title/rules via Check 1 (RULES_HASH)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[1],
      preCastCount: 4,
    });
    const altered = JSON.parse(JSON.stringify(live.bundle));
    altered.proposal.title = 'Secretly rewritten proposal title';
    const report = await verifyElectionBundle(altered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'RULES_HASH')!.passed).toBe(
      false
    );
    // Recomputing rulesHash confirms mismatch
    expect(computeProposalRulesHash(altered.proposal)).not.toBe(
      altered.proposal.rulesHash
    );
  });
});
