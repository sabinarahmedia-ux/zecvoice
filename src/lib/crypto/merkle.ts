/**
 * Domain-separated SHA-256 Binary Merkle Tree for anonymous voter eligibility rosters.
 *
 * Security properties:
 * - Leaf hash:     SHA-256("ZV_LEAF|" || commitmentHex)
 * - Internal hash: SHA-256("ZV_NODE|" || leftHex || "|" || rightHex)
 *   (Strict domain separation prevents leaf/node second-preimage attacks.)
 * - Works identically in browser and Node.js.
 */

import { sha256Hex } from '../zcash/address';

export interface MerkleSibling {
  hash: string;
  position: 'left' | 'right';
}

export interface MerkleProof {
  commitment: string;
  leafHash: string;
  leafIndex: number;
  siblings: MerkleSibling[];
  root: string;
}

export interface MerkleTree {
  root: string;
  commitments: string[];
  layers: string[][];
}

export function hashLeaf(commitmentHex: string): string {
  return sha256Hex(`ZV_LEAF|${commitmentHex.toLowerCase()}`);
}

export function hashNode(leftHex: string, rightHex: string): string {
  return sha256Hex(
    `ZV_NODE|${leftHex.toLowerCase()}|${rightHex.toLowerCase()}`
  );
}

/**
 * Builds a deterministic Merkle tree over an ordered list of voter commitments.
 */
export function buildMerkleTree(commitments: string[]): MerkleTree {
  const normalized = commitments.map((c) => c.trim().toLowerCase());
  if (normalized.length === 0) {
    return {
      root: sha256Hex('ZV_EMPTY_ROSTER'),
      commitments: [],
      layers: [],
    };
  }

  const leafLayer = normalized.map(hashLeaf);
  const layers: string[][] = [leafLayer];

  let current = leafLayer;
  while (current.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < current.length; i += 2) {
      const left = current[i];
      const right = i + 1 < current.length ? current[i + 1] : current[i];
      next.push(hashNode(left, right));
    }
    layers.push(next);
    current = next;
  }

  return {
    root: current[0],
    commitments: normalized,
    layers,
  };
}

export function getMerkleProof(
  tree: MerkleTree,
  commitmentHex: string
): MerkleProof | null {
  const target = commitmentHex.trim().toLowerCase();
  const idx = tree.commitments.indexOf(target);
  if (idx === -1) return null;

  const siblings: MerkleSibling[] = [];
  let cursor = idx;

  for (let level = 0; level < tree.layers.length - 1; level++) {
    const layer = tree.layers[level];
    const isRight = cursor % 2 === 1;
    const siblingIdx = isRight ? cursor - 1 : cursor + 1;
    const siblingHash =
      siblingIdx < layer.length ? layer[siblingIdx] : layer[cursor];
    siblings.push({
      hash: siblingHash,
      position: isRight ? 'left' : 'right',
    });
    cursor = Math.floor(cursor / 2);
  }

  return {
    commitment: target,
    leafHash: tree.layers[0][idx],
    leafIndex: idx,
    siblings,
    root: tree.root,
  };
}

/**
 * Independently verifies a voter commitment's membership against a locked Merkle Root.
 */
export function verifyMerkleProof(
  commitmentHex: string,
  siblings: MerkleSibling[],
  expectedRoot: string
): boolean {
  let computed = hashLeaf(commitmentHex);
  for (const step of siblings) {
    computed =
      step.position === 'left'
        ? hashNode(step.hash, computed)
        : hashNode(computed, step.hash);
  }
  return computed === expectedRoot.trim().toLowerCase();
}
