# ZecVoice

> **Coercion-Resistant Shielded Zcash Governance & Public 8-Check Election Auditor for Kazakhstan ОСИ (HOAs), Universities, and Civic Budgets.**

- **Event:** Zcash Build Weekend Kazakhstan (December 19–20, 2026)
- **Category:** **IV. Governance & Coordination**
- **License:** MIT
- **Team Members:** Рахмедия Сабина (`sabinarahmedia@gmail.com`)
- **Repository URL:** *[Add your new GitHub URL, e.g. `https://github.com/sabinarahmedia-ux/zecvoice`]*
- **Commit Hash:** Submit exact 40-char `git rev-parse HEAD` in `buildz.cash/submit`
- **Demo Video (Telegram):** *[Paste your `t.me/zcashkz/595/...` message link after uploading]*

---

## 1. The Real Problem & Why Only Zcash Solves It

In Kazakhstan, high-stakes local governance—apartment building budgets (**ОСИ**), university senate/grading reforms, and participatory civic grants—suffers from a **coercion and retaliation trap**:
- **eGov, Kaspi, and Telegram polls** expose *who* voted against an influential ОСИ chairman, contractor, or department head.
- **Public blockchains (Ethereum / Solana)** make coercion worse by permanently revealing voter wallet graphs and live intermediate tallies while voting is still open.
- **Naive Zcash voting ("send 0.0001 ZEC")** fails because shielded transactions alone do not enforce voter eligibility or stop a member from voting twice.

**ZecVoice** solves all four requirements cleanly using real cryptography + Zcash shielded memos:
1. **Unforgeable Ballots (`ECDSA P-256`):** Each voter's anonymous signing key stays strictly in their browser. Every ballot is signed (`ZV1|<proposalId>|<choice>|<nullifier>|<pubKey>|<sig>`) in **~225 UTF-8 bytes**—fitting comfortably inside Zcash's **512-byte encrypted shielded memo**.
2. **Sybil & Ballot-Stuffing Resistance (Domain-Separated SHA-256 Merkle Roster):** Only commitments `SHA-256("ZV_COMMIT|" || pubKey)` are locked into the election's **Merkle Root `R`** before voting opens. Unregistered outsiders cannot stuff the ballot box.
3. **1-Person-1-Vote Deduplication (Proposal-Scoped Nullifiers):** Every ballot carries `nullifier = SHA-256("ZV_NULL|" || proposalId || "|" || pubKey)[0..32]`—deterministic per proposal (catching any double vote immediately), yet unlinkable across separate elections.
4. **Coercion Resistance + Public Viewing-Key Audit (8 Independent Checks):** Ballots stay encrypted on-chain via **ZIP-321** to a shielded Unified Ballot Box Address (`utest1...` / `u1...`). When voting closes, publishing the Ballot Box Incoming Viewing Key + `.zecvoice-audit.json` bundle lets **any citizen, journalist, or judge** verify all 8 checks in the browser or via CLI (`npm run verify-audit`).

---

## 2. Adversarial Tamper Lab (Try Breaking the Election)

Open the **8-Check Audit & Tamper Lab** tab and click any of the four built-in attacks:
1. **Attack 1 — Flip 1 Vote:** Alters Ballot #1's choice without the voter's private key → **Caught by Check #4 (`ECDSA_SIG`)**.
2. **Attack 2 — Double-Vote Injection:** Replays an already-voted member's nullifier → **Caught by Check #6 (`NULLIFIER_UNIQUE`)**.
3. **Attack 3 — Stuff Fake Voter:** Generates a real ECDSA P-256 ballot from an unregistered outsider → **Caught by Check #5 (`MERKLE_ROSTER`)**.
4. **Attack 4 — Inflate Tally (+1):** Quietly adds `+1` vote to Option 1 in the published result → **Caught by Check #8 (`TALLY_MATCH`)**.

---

## 3. Architecture & Cryptographic Modules

- [`src/lib/crypto/merkle.ts`](src/lib/crypto/merkle.ts): Domain-separated SHA-256 binary Merkle tree (`ZV_LEAF|` vs. `ZV_NODE|`) + proof generator & verifier.
- [`src/lib/crypto/ballot.ts`](src/lib/crypto/ballot.ts): Native Web Crypto **ECDSA P-256** voter credentials, deterministic proposal nullifiers, and `ZV1|...` shielded memo codec (≤ 512 bytes) supporting both raw memos and Zingo/Unstoppable JSON exports.
- [`src/lib/zcash/address.ts`](src/lib/zcash/address.ts): Pure-TypeScript **Bech32m (ZIP-316 Unified)**, **Bech32 (Sapling)**, and **Base58Check (Transparent)** validator—explicitly **blocks transparent ballot boxes** to prevent memo/privacy leaks.
- [`src/lib/zcash/zip321.ts`](src/lib/zcash/zip321.ts): Spec-compliant [ZIP-321](https://zips.z.cash/zip-0321) URI generator & parser (RFC 4648 unpadded base64url memo).
- [`src/lib/governance/audit.ts`](src/lib/governance/audit.ts): 8-check independent election auditor + 4 adversarial attack generators.
- [`scripts/verify-audit.mjs`](scripts/verify-audit.mjs): Zero-dependency standalone Node.js CLI auditor for `.zecvoice-audit.json` files.

---

## 4. Honest Privacy & Trust Boundaries

| Layer | Guarantees & Boundaries |
| :--- | :--- |
| **Zcash Protocol** | Shielded transactions to Unified (`utest1`/`u1`) or Sapling addresses encrypt ballot memos, amounts, and sender wallets on-chain; publishing the Ballot Box Incoming Viewing Key enables read-only public audit without spend risk. |
| **ZecVoice Cryptography** | Enforces unforgeable ECDSA P-256 ballot choices, Merkle-locked voter eligibility, deterministic 1-person-1-vote nullifiers, and deterministic tally recomputation. Zero spend keys or voter secrets leave the client. |
| **Honest Limitations** | 1. **Out-of-band membership verification:** Zcash cannot prove real-world apartment ownership or student status; roster commitment registration happens once at enrollment.<br>2. **Enrollment unlinkability:** In v1, revealing anonymous ECDSA `pk` at audit time requires blind enrollment (never storing a `realName → pk` map). Upgrading Merkle inclusion + signing to a Halo 2 / Semaphore ZK-SNARK removes even that enrollment trust assumption.<br>3. **Sample election fixtures:** Preloaded demo ballots use real ECDSA P-256 keys & Merkle proofs tagged `demo_cryptographic_fixture`; decrypted memos pasted from Zingo/Unstoppable/Zodl are tagged `zcash_decrypted_memo`. |

---

## 5. Quick Start, Tests & CLI Verification

```bash
# 1. Install dependencies
npm install

# 2. Run all automated cryptographic & tamper-detection tests
npm test

# 3. Run the web application (http://localhost:3001)
npm run dev

# 4. Production build check
npm run build

# 5. Independently verify any downloaded .zecvoice-audit.json from the CLI
npm run verify-audit -- path/to/osi-almaty-42.zecvoice-audit.json
```

---

## 6. Prior Work, Open-Source Libraries & AI Disclosure

- **Built During Zcash Build Weekend (Dec 19–20, 2026):** All cryptographic Merkle, ECDSA P-256 ballot, nullifier, 8-check auditor, ZIP-321, CLI verifier, UI, and test files were built fresh during Build Weekend.
- **Open-Source Dependencies:** Next.js, React, Tailwind CSS, `qrcode`, `lucide-react`, TypeScript, and Vitest (zero external crypto packages—uses standard Web Crypto `crypto.subtle` + pure-TS SHA-256/Bech32m/Base58Check).
- **AI Disclosure:** Built with AI coding assistance (Antigravity) for architecture design, TypeScript implementation, testing, and documentation; all cryptographic assumptions, threat boundaries, and test vectors were reviewed and verified.
