# ZecVoice

> **Coercion-Resistant Shielded Zcash Governance & 10-Check Independent Election Auditor for Kazakhstan ОСИ (HOAs), Universities, and Civic Budgets.**

- **Event:** Zcash Build Weekend Kazakhstan (December 19–20, 2026)
- **Category:** **IV. Governance & Coordination**
- **License:** MIT
- **Team Members:** Рахмедия Сабина (`sabinarahmedia@gmail.com`)
- **Repository URL:** https://github.com/sabinarahmedia-ux/zecvoice
- **Commit Hash:** Submit exact 40-char `git rev-parse HEAD` in `buildz.cash/submit`
- **Demo Video (Telegram):** *[Paste your `t.me/zcashkz/595/...` message link after uploading]*

---

## 1. The Real Problem & Why Only Zcash Solves It

In Kazakhstan, high-stakes local governance—apartment building budgets (**ОСИ**), university senate/grading reforms, and participatory civic grants—suffers from a **coercion and retaliation trap**:
- **eGov, Kaspi, and Telegram polls** expose *who* voted against an influential ОСИ chairman, contractor, or department head.
- **Public blockchains (Ethereum / Solana)** make coercion worse by permanently revealing voter wallet graphs and live intermediate tallies while voting is still open.
- **Naive Zcash voting ("send 0.0001 ZEC")** fails because shielded transactions alone do not enforce voter eligibility or stop a member from voting twice.

**ZecVoice** solves all four requirements cleanly using real cryptography + Zcash shielded memos:
1. **Unforgeable Ballots (`ECDSA P-256`):** Each voter's anonymous signing key stays strictly in their browser. Every ballot is signed (`ZV1|<proposalId>|<choice>|<nullifier>|<pubKey>|<sig>`) in **~227 UTF-8 bytes**—fitting comfortably inside Zcash's **512-byte encrypted shielded memo**.
2. **Sybil & Ballot-Stuffing Resistance (Domain-Separated SHA-256 Merkle Roster):** Only commitments `SHA-256("ZV_COMMIT|" || pubKey)` are locked into the election's **Merkle Root `R`** before voting opens. Unregistered outsiders cannot stuff the ballot box.
3. **1-Person-1-Vote Deduplication (Proposal-Scoped Nullifiers):** Every ballot carries `nullifier = SHA-256("ZV_NULL|" || proposalId || "|" || pubKey)[0..32]`—deterministic per proposal (catching any double vote immediately), yet unlinkable across separate elections.
4. **Coercion Resistance, ZNS Lookup, Spend-Key Leak Guard & 10-Check Public Audit:**
   - Ballots stay encrypted on-chain via **ZIP-321** to a shielded Unified Ballot Box Address (`utest1...` / `u1...`), resolvable via **Zcash Name Service (`zcash.me`)**. Transparent ballot boxes are explicitly rejected.
   - Read-only Unified Viewing Keys (`uview1` / `uviewtest1` / `uivk1` / `uivktest1`) are verified via Bech32m checksums while an active **Spend-Key & Seed-Phrase Leak Guard** blocks accidental `secret-extended-key` or 12/24-word mnemonic pastes.
   - Optional Testnet/Mainnet **64-hex TxID lookup** verifies on-chain transaction anchoring via `/api/zcash/tx`.
   - Any citizen, journalist, or judge can create custom elections or verify all **10 independent checks** in-browser or from the CLI (`npm run verify-audit`).

---

## 2. Adversarial Tamper Lab (Try Breaking the Election)

Open the **10-Check Audit & Tamper Lab** tab and click any of the **5 built-in real-world attacks**:
1. **Attack 1 — Flip 1 Vote:** Alters Ballot #1's choice without the voter's private key → **Caught by Check #5 (`ECDSA_SIG`)**.
2. **Attack 2 — Double-Vote Injection:** Replays an already-voted member's nullifier → **Caught by Check #7 (`NULLIFIER_UNIQUE`)**.
3. **Attack 3 — Stuff Fake Voter:** Generates a real ECDSA P-256 ballot from an unregistered outsider → **Caught by Check #6 (`MERKLE_ROSTER`)**.
4. **Attack 4 — Inflate Tally (+1):** Quietly adds `+1` vote to Option 1 in the published result → **Caught by Check #10 (`TALLY_MATCH`)**.
5. **Attack 5 — Rewrite Election Rules:** Secretly alters proposal terms after closing → **Caught by Check #1 (`RULES_HASH`)**.

---

## 3. Instant CLI Verification for Judges (Zero Setup!)

Pre-generated cryptographic sample bundles are committed under `samples/` so judges can test the standalone zero-dependency 10-check auditor in 2 seconds:

```bash
# Clean Almaty ОСИ election -> 10/10 PASS (exit code 0)
npm run verify-audit -- samples/osi-almaty-42.zecvoice-audit.json

# Tampered election (1 vote silently flipped) -> FAIL caught by Check #5 & #10 (exit code 1)
npm run verify-audit -- samples/osi-almaty-42-tampered.zecvoice-audit.json
```

---

## 4. Architecture & Cryptographic Modules

- [`src/lib/crypto/merkle.ts`](src/lib/crypto/merkle.ts): Domain-separated SHA-256 binary Merkle tree (`ZV_LEAF|` vs. `ZV_NODE|`) + proof generator & verifier.
- [`src/lib/crypto/ballot.ts`](src/lib/crypto/ballot.ts): Native Web Crypto **ECDSA P-256** voter credentials, deterministic proposal nullifiers, and `ZV1|...` shielded memo codec (≤ 512 bytes) supporting both raw memos and Zingo/Unstoppable JSON exports.
- [`src/lib/zcash/address.ts`](src/lib/zcash/address.ts): Pure-TypeScript **Bech32m (ZIP-316 Unified & Viewing Keys)**, **Bech32 (Sapling)**, **Base58Check (Transparent)** validator, and **Spend-Key / Seed-Phrase Leak Guard**.
- [`src/lib/zcash/zip321.ts`](src/lib/zcash/zip321.ts): Spec-compliant [ZIP-321](https://zips.z.cash/zip-0321) URI generator & parser (RFC 4648 unpadded base64url memo).
- [`src/lib/governance/audit.ts`](src/lib/governance/audit.ts): 10-check independent election auditor + 5 adversarial attack generators.
- [`src/app/api/zns/route.ts`](src/app/api/zns/route.ts) & [`src/app/api/zcash/tx/route.ts`](src/app/api/zcash/tx/route.ts): Live `zcash.me` ZNS resolution and read-only Testnet/Mainnet TxID explorer verification.
- [`scripts/verify-audit.mjs`](scripts/verify-audit.mjs): Zero-dependency standalone Node.js 10-check CLI auditor.

---

## 5. Honest Privacy & Trust Boundaries

| Layer | Guarantees & Boundaries |
| :--- | :--- |
| **Zcash Protocol** | Shielded transactions to Unified (`utest1`/`u1`) or Sapling addresses encrypt ballot memos, amounts, and sender wallets on-chain; publishing a read-only Unified Viewing Key (`uview`/`uivk`) enables public audit without spend risk. |
| **ZecVoice Cryptography** | Enforces unforgeable ECDSA P-256 ballot choices, Merkle-locked voter eligibility, deterministic 1-person-1-vote nullifiers, spend-key leak blocking, and deterministic tally recomputation. Zero spend keys or voter secrets leave the client. |
| **Honest Limitations** | 1. **Out-of-band membership verification:** Zcash cannot prove real-world apartment ownership or student status; roster commitment registration happens once at enrollment.<br>2. **Enrollment unlinkability:** Because v1 reveals the anonymous ECDSA `pk` at audit time, enrollment must blind-issue credentials (never map `realName → pk`). Upgrading Merkle inclusion + signing to a Halo 2 / Semaphore ZK-SNARK removes even that enrollment trust assumption.<br>3. **Sample fixtures vs. on-chain:** Preloaded demo ballots use real ECDSA P-256 keys & Merkle proofs tagged `demo_cryptographic_fixture`; decrypted memos pasted from Zingo/Unstoppable/Zodl (with optional Testnet/Mainnet TxID) are tagged `zcash_decrypted_memo`. |

---

## 6. Quick Start & Automated Tests

```bash
# 1. Install dependencies
npm install

# 2. Run all 21 automated cryptographic & tamper-detection tests
npm test

# 3. Start the web application (http://localhost:3001)
npm run dev

# 4. Production build check
npm run build
```

---

## 7. Prior Work, Open-Source Libraries & AI Disclosure

- **Built During Zcash Build Weekend (Dec 19–20, 2026):** All cryptographic Merkle, ECDSA P-256 ballot, nullifier, 10-check auditor, ZIP-321, UFVK/spend-key guard, CLI verifier, UI, sample fixtures, and test files were built fresh during Build Weekend.
- **Open-Source Dependencies:** Next.js, React, Tailwind CSS, `qrcode`, `lucide-react`, TypeScript, and Vitest (zero external crypto packages—uses standard Web Crypto `crypto.subtle` + pure-TS SHA-256/Bech32m/Base58Check).
- **AI Disclosure:** Built with AI coding assistance (Antigravity) for architecture design, TypeScript implementation, testing, and documentation; all cryptographic assumptions, threat boundaries, and test vectors were reviewed and verified.
