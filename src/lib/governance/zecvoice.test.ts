import { describe, expect, it } from 'vitest';
import {
  buildBallotBoxTestnetUA,
  buildSampleTestnetUivk,
  convertBits,
  detectSpendKeyOrSeedLeak,
  encodeBase58Check,
  encodeBech32,
  isValidTxid,
  validateUnifiedViewingKey,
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
  createCustomElection,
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

describe('Zcash Shielded Ballot Box, Viewing Key & Spend-Key Safety', () => {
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

  it('validates Bech32m Unified Viewing Keys and blocks network mismatches', () => {
    const uivk = buildSampleTestnetUivk('TEST-UIVK');
    const ok = validateUnifiedViewingKey(uivk, 'testnet');
    expect(ok.valid).toBe(true);
    expect(ok.keyType).toBe('uivk');
    expect(ok.network).toBe('testnet');

    const mismatch = validateUnifiedViewingKey(uivk, 'mainnet');
    expect(mismatch.valid).toBe(false);
    expect(mismatch.error).toContain('Network mismatch');
  });

  it('actively blocks spending keys and 12/24-word seed phrases from leaking', () => {
    const spendKey = 'secret-extended-key-main1qfakeexamplekey';
    expect(detectSpendKeyOrSeedLeak(spendKey)).toContain('SECURITY BLOCK');
    const vkCheck = validateUnifiedViewingKey(spendKey, 'mainnet');
    expect(vkCheck.valid).toBe(false);
    expect(vkCheck.keyType).toBe('spend_key_danger');

    const mnemonic =
      'abandon ability able about above absent absorb abstract absurd abuse access accident';
    expect(detectSpendKeyOrSeedLeak(mnemonic)).toContain('seed phrase');
    expect(validateZcashAddress(mnemonic).valid).toBe(false);
  });

  it('rejects network mismatch and corrupted Bech32m checksums', () => {
    const ua = buildBallotBoxTestnetUA('TEST-BOX-2');
    expect(validateZcashAddress(ua, 'mainnet').valid).toBe(false);
    const corrupted = ua.slice(0, -1) + (ua.endsWith('q') ? 'p' : 'q');
    expect(validateZcashAddress(corrupted, 'testnet').valid).toBe(false);
  });

  it('validates 64-hex Zcash TxIDs strictly', () => {
    expect(isValidTxid('a1b2c3d4'.repeat(8))).toBe(true);
    expect(isValidTxid('short-txid')).toBe(false);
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

describe('10-Check Independent Election Auditor & 5 Adversarial Attacks', () => {
  it('passes all 10/10 checks on a clean cryptographic Almaty ОСИ election', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 8,
    });
    const report = await verifyElectionBundle(live.bundle);
    expect(report.allPassed).toBe(true);
    expect(report.passedCount).toBe(10);
    expect(report.totalChecks).toBe(10);
    expect(report.validBallotCount).toBe(8);
    expect(report.rejectedBallotCount).toBe(0);
  });

  it('creates custom elections that immediately pass 10/10 audit checks', async () => {
    const custom = await createCustomElection({
      title: 'KBTU Lab Grant',
      organization: 'KBTU Council',
      description: 'Anonymous lab funding vote',
      options: ['AI Lab', 'Security Lab'],
      rosterSize: 6,
      network: 'testnet',
      ballotBoxAddress: buildBallotBoxTestnetUA('KBTU-CUSTOM'),
      viewingKeyReference: buildSampleTestnetUivk('KBTU-UIVK'),
    });
    const report = await verifyElectionBundle(custom.bundle);
    expect(report.allPassed).toBe(true);
    expect(report.passedCount).toBe(10);
    expect(custom.bundle.proposal.rosterSize).toBe(6);
  });

  it('Attack 1 (Flip 1 Vote): caught immediately by Check #5 (ECDSA_SIG)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'flip_vote');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'ECDSA_SIG')!.passed).toBe(false);
  });

  it('Attack 2 (Double-Vote): caught immediately by Check #7 (NULLIFIER_UNIQUE)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'double_vote');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'NULLIFIER_UNIQUE')!.passed).toBe(false);
  });

  it('Attack 3 (Stuff Fake Voter): caught immediately by Check #6 (MERKLE_ROSTER)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'stuff_fake_voter');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'MERKLE_ROSTER')!.passed).toBe(false);
  });

  it('Attack 4 (Inflate Tally +1): caught immediately by Check #10 (TALLY_MATCH)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 6,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'inflate_tally');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'TALLY_MATCH')!.passed).toBe(false);
  });

  it('Attack 5 (Rewrite Rules): caught immediately by Check #1 (RULES_HASH)', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[1],
      preCastCount: 4,
    });
    const { tampered } = await applyTamperAttack(live.bundle, 'rewrite_rules');
    const report = await verifyElectionBundle(tampered);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'RULES_HASH')!.passed).toBe(false);
    expect(computeProposalRulesHash(tampered.proposal)).not.toBe(
      tampered.proposal.rulesHash
    );
  });

  it('Check #3 catches leaked spending keys inside audit bundles', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 3,
    });
    const leaked = JSON.parse(JSON.stringify(live.bundle));
    leaked.proposal.viewingKeyReference = 'secret-extended-key-test1leaked';
    const report = await verifyElectionBundle(leaked);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'VIEWING_KEY_SAFE')!.passed).toBe(
      false
    );
  });

  it('Check #9 catches malformed and replayed on-chain TxIDs', async () => {
    const live = await createLiveElectionFromTemplate({
      template: KAZAKHSTAN_TEMPLATES[0],
      preCastCount: 3,
    });
    const badTx = JSON.parse(JSON.stringify(live.bundle));
    const tx = 'deadbeef'.repeat(8);
    badTx.ballots[0].txid = tx;
    badTx.ballots[1].txid = tx; // Duplicate TxID replay!
    const report = await verifyElectionBundle(badTx);
    expect(report.allPassed).toBe(false);
    expect(report.checks.find((c) => c.code === 'ONCHAIN_TXID')!.passed).toBe(false);
  });
});
