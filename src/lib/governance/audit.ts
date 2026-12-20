/**
 * Independent 10-Check Cryptographic Election Auditor & 5-Attack Tamper Simulator.
 *
 * Anyone holding the published `.zecvoice-audit.json` bundle (published alongside
 * the Ballot Box Unified Viewing Key after voting closes) can run all 10 checks
 * locally in the browser or via `npm run verify-audit`.
 */

import {
  createSignedBallotMemo,
  generateVoterCredential,
  parseBallotMemo,
  verifyBallotSignatureAndNullifier,
  type VoterCredential,
} from '../crypto/ballot';
import { verifyMerkleProof, type MerkleSibling } from '../crypto/merkle';
import {
  isValidTxid,
  sha256Hex,
  validateUnifiedViewingKey,
  validateZcashAddress,
  type ZcashNetwork,
} from '../zcash/address';

export interface ElectionProposal {
  id: string;
  title: string;
  organization: string;
  description: string;
  options: string[];
  network: ZcashNetwork;
  ballotBoxAddress: string;
  viewingKeyReference?: string;
  createdAt: string;
  closesAt: string;
  rosterMerkleRoot: string;
  rosterSize: number;
  rulesHash: string;
}

export interface CastBallotRecord {
  id: string;
  memo: string;
  castAt: string;
  txid?: string;
  source: 'zcash_decrypted_memo' | 'demo_cryptographic_fixture';
  merkleProof: MerkleSibling[];
}

export interface ElectionAuditBundle {
  schemaVersion: 'zecvoice-audit-v1';
  proposal: ElectionProposal;
  ballots: CastBallotRecord[];
  publishedTally: number[];
}

export interface AuditCheckResult {
  id: number;
  code: string;
  name: string;
  passed: boolean;
  summary: string;
  details: string[];
}

export interface BallotInspectionRow {
  ballotId: string;
  valid: boolean;
  optionIndex?: number;
  nullifier?: string;
  commitmentShort?: string;
  txid?: string;
  source: CastBallotRecord['source'];
  signatureOk: boolean;
  merkleOk: boolean;
  nullifierUnique: boolean;
  errors: string[];
}

export interface ElectionVerificationReport {
  allPassed: boolean;
  passedCount: number;
  totalChecks: number;
  checks: AuditCheckResult[];
  recomputedTally: number[];
  validBallotCount: number;
  rejectedBallotCount: number;
  turnoutPct: number;
  ballotRows: BallotInspectionRow[];
}

export type TamperAttackType =
  | 'flip_vote'
  | 'double_vote'
  | 'stuff_fake_voter'
  | 'inflate_tally'
  | 'rewrite_rules';

export function computeProposalRulesHash(
  proposal: Omit<ElectionProposal, 'rulesHash'>
): string {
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
  return sha256Hex(`ZV_RULES|${canonical}`);
}

/**
 * Runs all 10 independent cryptographic checks on an Election Audit Bundle.
 */
export async function verifyElectionBundle(
  bundle: ElectionAuditBundle
): Promise<ElectionVerificationReport> {
  const { proposal, ballots, publishedTally } = bundle;
  const checks: AuditCheckResult[] = [];
  const ballotRows: BallotInspectionRow[] = [];

  // Check 1: Proposal & Rules Hash Integrity
  const expectedRulesHash = computeProposalRulesHash({
    id: proposal.id,
    title: proposal.title,
    organization: proposal.organization,
    description: proposal.description,
    options: proposal.options,
    network: proposal.network,
    ballotBoxAddress: proposal.ballotBoxAddress,
    viewingKeyReference: proposal.viewingKeyReference,
    createdAt: proposal.createdAt,
    closesAt: proposal.closesAt,
    rosterMerkleRoot: proposal.rosterMerkleRoot,
    rosterSize: proposal.rosterSize,
  });
  const c1Pass = expectedRulesHash === proposal.rulesHash;
  checks.push({
    id: 1,
    code: 'RULES_HASH',
    name: 'Proposal Rules & Roster Hash Integrity',
    passed: c1Pass,
    summary: c1Pass
      ? 'Proposal title, options, ballot box, and locked Merkle root match rulesHash.'
      : 'Rules hash mismatch — election parameters or roster root were silently altered!',
    details: c1Pass
      ? [`SHA-256: ${expectedRulesHash.slice(0, 24)}...`]
      : [`Expected: ${expectedRulesHash}`, `Found:    ${proposal.rulesHash}`],
  });

  // Check 2: Shielded Zcash Ballot Box Address
  const addrRes = validateZcashAddress(
    proposal.ballotBoxAddress,
    proposal.network
  );
  const c2Pass = addrRes.valid && addrRes.privacy === 'shielded';
  checks.push({
    id: 2,
    code: 'SHIELDED_BOX',
    name: 'Shielded Ballot Box Address Checksum',
    passed: c2Pass,
    summary: c2Pass
      ? `Valid shielded ${addrRes.type} address on Zcash ${addrRes.network}.`
      : addrRes.error ||
        'Ballot box is not a valid shielded Zcash address (transparent boxes leak votes).',
    details: [
      `Address: ${proposal.ballotBoxAddress.slice(0, 28)}...`,
      `Type: ${addrRes.type} · Privacy: ${addrRes.privacy}`,
    ],
  });

  // Check 3: Published Viewing Key Safety (ZIP-316 Bech32m UFVK/UIVK + Zero Spend Keys)
  const vkRes = validateUnifiedViewingKey(
    proposal.viewingKeyReference,
    proposal.network
  );
  checks.push({
    id: 3,
    code: 'VIEWING_KEY_SAFE',
    name: 'Read-Only Viewing Key & Zero-Spend-Key Safety',
    passed: vkRes.valid,
    summary: vkRes.valid
      ? vkRes.keyType === 'placeholder'
        ? 'Zero spending keys or seeds present (attach uview/uivk at election close).'
        : `Valid read-only ${vkRes.keyType.toUpperCase()} (${vkRes.network}) verified via Bech32m checksum — zero spend authority exposed.`
      : vkRes.error || 'Invalid or unsafe viewing key detected.',
    details: vkRes.error ? [vkRes.error] : vkRes.warning ? [vkRes.warning] : [],
  });

  // Per-ballot cryptographic verification for Checks 4..9
  const schemaErrors: string[] = [];
  const sigErrors: string[] = [];
  const merkleErrors: string[] = [];
  const nullifierErrors: string[] = [];
  const boundsErrors: string[] = [];
  const txidErrors: string[] = [];

  const seenNullifiers = new Set<string>();
  const seenTxids = new Set<string>();
  const recomputedTally = proposal.options.map(() => 0);
  let validBallotCount = 0;
  let onChainTxCount = 0;

  for (const b of ballots) {
    const rowErrors: string[] = [];
    const parsed = parseBallotMemo(b.memo);

    if (b.txid && b.txid.trim() !== '') {
      const normalizedTx = b.txid.trim().toLowerCase();
      if (!isValidTxid(normalizedTx)) {
        const msg = `${b.id}: Malformed 64-hex Zcash TxID "${b.txid}".`;
        txidErrors.push(msg);
        rowErrors.push(msg);
      } else if (seenTxids.has(normalizedTx)) {
        const msg = `${b.id}: Duplicate on-chain TxID ${normalizedTx.slice(0, 14)}... reused across ballots.`;
        txidErrors.push(msg);
        rowErrors.push(msg);
      } else {
        seenTxids.add(normalizedTx);
        onChainTxCount += 1;
      }
    }

    if (!parsed.valid || parsed.proposalId !== proposal.id) {
      const msg = !parsed.valid
        ? `${b.id}: ${parsed.error || 'Malformed ZV1 memo.'}`
        : `${b.id}: Proposal ID mismatch (${parsed.proposalId} != ${proposal.id}).`;
      schemaErrors.push(msg);
      rowErrors.push(msg);
      ballotRows.push({
        ballotId: b.id,
        valid: false,
        txid: b.txid,
        source: b.source,
        signatureOk: false,
        merkleOk: false,
        nullifierUnique: false,
        errors: rowErrors,
      });
      continue;
    }

    // Check 5: ECDSA P-256 Signature
    const sigCheck = await verifyBallotSignatureAndNullifier(parsed);
    if (!sigCheck.signatureValid) {
      const msg = `${b.id}: ECDSA P-256 signature INVALID (ballot choice or payload was tampered!).`;
      sigErrors.push(msg);
      rowErrors.push(msg);
    }

    // Check 6: Merkle Eligibility Inclusion Proof
    const merkleOk = parsed.commitment
      ? verifyMerkleProof(
          parsed.commitment,
          b.merkleProof,
          proposal.rosterMerkleRoot
        )
      : false;
    if (!merkleOk) {
      const msg = `${b.id}: Commitment ${parsed.commitment?.slice(0, 12)}... is NOT in locked Roster Merkle Root (unauthorized / stuffed ballot!).`;
      merkleErrors.push(msg);
      rowErrors.push(msg);
    }

    // Check 7: Deterministic Nullifier & Deduplication
    let nullifierUnique = true;
    if (!sigCheck.nullifierValid) {
      const msg = `${b.id}: Nullifier does not match deterministic derivation for voter pubkey.`;
      nullifierErrors.push(msg);
      rowErrors.push(msg);
      nullifierUnique = false;
    } else if (parsed.nullifier && seenNullifiers.has(parsed.nullifier)) {
      const msg = `${b.id}: Duplicate nullifier ${parsed.nullifier.slice(0, 14)}... detected (double-vote attempt!).`;
      nullifierErrors.push(msg);
      rowErrors.push(msg);
      nullifierUnique = false;
    } else if (parsed.nullifier) {
      seenNullifiers.add(parsed.nullifier);
    }

    // Check 8: Option Choice Bounds
    const choiceInBounds =
      parsed.optionIndex !== undefined &&
      parsed.optionIndex >= 0 &&
      parsed.optionIndex < proposal.options.length;
    if (!choiceInBounds) {
      const msg = `${b.id}: Option index ${parsed.optionIndex} out of bounds (0..${proposal.options.length - 1}).`;
      boundsErrors.push(msg);
      rowErrors.push(msg);
    }

    const rowValid =
      rowErrors.length === 0 &&
      sigCheck.signatureValid &&
      merkleOk &&
      nullifierUnique &&
      choiceInBounds;

    if (rowValid && parsed.optionIndex !== undefined) {
      recomputedTally[parsed.optionIndex] += 1;
      validBallotCount += 1;
    }

    ballotRows.push({
      ballotId: b.id,
      valid: rowValid,
      optionIndex: parsed.optionIndex,
      nullifier: parsed.nullifier,
      commitmentShort: parsed.commitment?.slice(0, 14),
      txid: b.txid,
      source: b.source,
      signatureOk: sigCheck.signatureValid,
      merkleOk,
      nullifierUnique,
      errors: rowErrors,
    });
  }

  checks.push({
    id: 4,
    code: 'MEMO_SCHEMA',
    name: 'ZIP-321 Ballot Memo Schema & 512-Byte Budget',
    passed: schemaErrors.length === 0,
    summary:
      schemaErrors.length === 0
        ? `All ${ballots.length} shielded memos conform to ZV1 schema (<= 512 bytes) and match ${proposal.id}.`
        : `${schemaErrors.length} ballot(s) failed ZV1 memo schema or proposal binding.`,
    details: schemaErrors,
  });

  checks.push({
    id: 5,
    code: 'ECDSA_SIG',
    name: 'ECDSA P-256 Ballot Signature Authenticity',
    passed: sigErrors.length === 0,
    summary:
      sigErrors.length === 0
        ? `All ${ballots.length} ballots carry valid unforgeable ECDSA P-256 signatures.`
        : `${sigErrors.length} ballot(s) FAILED ECDSA signature check — choice tampering detected!`,
    details: sigErrors,
  });

  checks.push({
    id: 6,
    code: 'MERKLE_ROSTER',
    name: 'Merkle Voter Eligibility Proof (Anti-Stuffing)',
    passed: merkleErrors.length === 0,
    summary:
      merkleErrors.length === 0
        ? `Every cast ballot proves membership in locked Merkle Root (${proposal.rosterSize} eligible voters).`
        : `${merkleErrors.length} ballot(s) FAILED Merkle eligibility proof — ballot-box stuffing detected!`,
    details: merkleErrors,
  });

  checks.push({
    id: 7,
    code: 'NULLIFIER_UNIQUE',
    name: 'Proposal Nullifier Derivation & 1-Person-1-Vote',
    passed: nullifierErrors.length === 0,
    summary:
      nullifierErrors.length === 0
        ? `All ${seenNullifiers.size} proposal nullifiers are cryptographically valid and unique.`
        : `${nullifierErrors.length} duplicate or forged nullifier(s) detected!`,
    details: nullifierErrors,
  });

  checks.push({
    id: 8,
    code: 'CHOICE_BOUNDS',
    name: 'Ballot Option Bounds & Roster Turnout Cap',
    passed:
      boundsErrors.length === 0 && validBallotCount <= proposal.rosterSize,
    summary:
      boundsErrors.length === 0 && validBallotCount <= proposal.rosterSize
        ? `All choices are within 0..${proposal.options.length - 1} and turnout (${validBallotCount}/${proposal.rosterSize}) respects roster cap.`
        : 'Out-of-bounds choice or turnout exceeds eligible roster size.',
    details: boundsErrors,
  });

  checks.push({
    id: 9,
    code: 'ONCHAIN_TXID',
    name: 'On-Chain TxID Integrity & Replay Protection',
    passed: txidErrors.length === 0,
    summary:
      txidErrors.length === 0
        ? onChainTxCount > 0
          ? `${onChainTxCount} attached Zcash TxID(s) passed 64-hex integrity and uniqueness checks.`
          : 'No malformed or replayed TxIDs (attach Testnet/Mainnet TxIDs when importing from wallet).'
        : `${txidErrors.length} invalid or duplicate TxID(s) detected!`,
    details: txidErrors,
  });

  // Check 10: Deterministic Tally Recomputation
  const tallyMatches =
    publishedTally.length === recomputedTally.length &&
    publishedTally.every((count, i) => count === recomputedTally[i]);
  checks.push({
    id: 10,
    code: 'TALLY_MATCH',
    name: 'Deterministic Public Tally Recomputation',
    passed: tallyMatches,
    summary: tallyMatches
      ? `Recomputed tally [${recomputedTally.join(', ')}] matches published result exactly.`
      : `Tally mismatch! Published [${publishedTally.join(', ')}] vs. cryptographically verified [${recomputedTally.join(', ')}].`,
    details: tallyMatches
      ? []
      : proposal.options.map(
          (opt, idx) =>
            `${opt}: published=${publishedTally[idx] ?? 0}, verified=${recomputedTally[idx]}`
        ),
  });

  const passedCount = checks.filter((c) => c.passed).length;
  const rejectedBallotCount = ballots.length - validBallotCount;
  const turnoutPct =
    proposal.rosterSize > 0
      ? Math.round((validBallotCount / proposal.rosterSize) * 100)
      : 0;

  return {
    allPassed: passedCount === checks.length,
    passedCount,
    totalChecks: checks.length,
    checks,
    recomputedTally,
    validBallotCount,
    rejectedBallotCount,
    turnoutPct,
    ballotRows,
  };
}

/**
 * Generates an adversarial tampered copy of an election bundle to prove the
 * 10-check verifier catches every real-world governance attack.
 */
export async function applyTamperAttack(
  original: ElectionAuditBundle,
  attack: TamperAttackType
): Promise<{
  tampered: ElectionAuditBundle;
  description: string;
}> {
  const clone: ElectionAuditBundle = JSON.parse(JSON.stringify(original));

  if (attack === 'flip_vote') {
    if (clone.ballots.length === 0) {
      throw new Error('Need at least 1 ballot to simulate vote flipping.');
    }
    const target = clone.ballots[0];
    const parts = target.memo.split('|');
    const oldOpt = Number(parts[2]);
    const newOpt = (oldOpt + 1) % clone.proposal.options.length;
    parts[2] = String(newOpt);
    target.memo = parts.join('|');
    return {
      tampered: clone,
      description: `Attack 1 simulated: Corrupted ${target.id} by flipping choice from Option ${oldOpt + 1} → Option ${newOpt + 1} without the voter's private key.`,
    };
  }

  if (attack === 'double_vote') {
    if (clone.ballots.length === 0) {
      throw new Error('Need at least 1 ballot to simulate double voting.');
    }
    const dup: CastBallotRecord = {
      ...JSON.parse(JSON.stringify(clone.ballots[0])),
      id: `BAL-DUP-${clone.ballots.length + 1}`,
    };
    clone.ballots.push(dup);
    return {
      tampered: clone,
      description: `Attack 2 simulated: Injected a second ballot (${dup.id}) reusing ${clone.ballots[0].id}'s voter nullifier.`,
    };
  }

  if (attack === 'stuff_fake_voter') {
    const intruder: VoterCredential = await generateVoterCredential(
      'Unauthorized Intruder'
    );
    const signed = await createSignedBallotMemo({
      proposalId: clone.proposal.id,
      optionIndex: 0,
      credential: intruder,
    });
    const fakeBallot: CastBallotRecord = {
      id: `BAL-STUFFED-${clone.ballots.length + 1}`,
      memo: signed.memo,
      castAt: new Date().toISOString(),
      source: 'demo_cryptographic_fixture',
      merkleProof: clone.ballots[0]?.merkleProof ?? [],
    };
    clone.ballots.push(fakeBallot);
    return {
      tampered: clone,
      description: `Attack 3 simulated: Generated a real ECDSA P-256 ballot from an unregistered outsider (${fakeBallot.id}) and stuffed it into the ballot box.`,
    };
  }

  if (attack === 'rewrite_rules') {
    clone.proposal.title = `${clone.proposal.title} [SECRETLY ALTERED TERMS]`;
    return {
      tampered: clone,
      description:
        'Attack 5 simulated: Secretly modified the proposal title/terms after voting closed without re-hashing the locked rulesHash.',
    };
  }

  // inflate_tally
  const nextTally = [...clone.publishedTally];
  nextTally[0] = (nextTally[0] ?? 0) + 1;
  clone.publishedTally = nextTally;
  return {
    tampered: clone,
    description:
      'Attack 4 simulated: Quietly added +1 vote to Option 1 in the published tally without altering any shielded ballots.',
  };
}
