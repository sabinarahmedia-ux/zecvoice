'use client';

import { KeyRound, Lock, Scale, ShieldAlert } from 'lucide-react';

export function ProtocolTrustTab() {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-purple-500/35 bg-zv-surface p-6 shadow-neon">
        <h2 className="text-base font-bold text-white">
          Why Kazakhstan Civic Governance Needs Zcash — Not Kaspi, Not Public
          Chains
        </h2>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
          In Kazakhstan, apartment associations (ОСИ), university senates, and
          community grant boards face a coercion trap: eGov and Telegram polls
          expose who voted against an influential chairman or dean, while public
          blockchains permanently leak wallet identities and live intermediate
          tallies. ZecVoice combines{' '}
          <strong className="text-purple-300">Zcash shielded memos</strong> with{' '}
          <strong className="text-fuchsia-300">
            ECDSA P-256 ballot signatures, Merkle eligibility roots,
            proposal-scoped nullifiers, and read-only Unified Viewing Key
            verification
          </strong>{' '}
          so ballots remain confidential during voting and mathematically
          auditable across 10 independent checks after closing.
        </p>

        <div className="mt-5 grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-zv-border bg-zv-bg/90 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-purple-300">
              <KeyRound className="h-4 w-4" />
              1. Blind Roster Lock (Merkle Root)
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              Each eligible member generates an anonymous ECDSA P-256 keypair
              locally. Only <code>SHA-256(&quot;ZV_COMMIT|&quot; || pk)</code> is
              registered into the domain-separated SHA-256 Merkle Tree. Before
              voting opens, the root <code>R</code> and <code>rulesHash</code>{' '}
              are locked—stopping ballot stuffing.
            </p>
          </div>

          <div className="rounded-xl border border-zv-border bg-zv-bg/90 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-fuchsia-300">
              <Lock className="h-4 w-4" />
              2. Shielded Zcash Ballot (≤ 512 B)
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              The voter signs{' '}
              <code>ZV1|proposalId|choice|nullifier|pk|sig</code> (~227 bytes)
              and sends it inside a Zcash shielded transaction via ZIP-321 to
              the Ballot Box Unified Address. While voting is open, ballots stay
              encrypted on-chain—preventing live-tally intimidation.
            </p>
          </div>

          <div className="rounded-xl border border-zv-border bg-zv-bg/90 p-4">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold text-cyan-300">
              <Scale className="h-4 w-4" />
              3. Viewing-Key 10-Check Audit
            </div>
            <p className="text-xs leading-relaxed text-slate-300">
              At close, publishing the read-only Unified Viewing Key
              (<code>uviewtest1</code>/<code>uivktest1</code>) + audit bundle
              lets any citizen run all 10 checks in browser or CLI. Any flipped
              vote, double vote, outsider ballot, rewritten rule, or +1 tally
              inflation fails cryptographically.
            </p>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
            What Zcash Guarantees
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-300">
            <li>
              • Shielded transactions to Unified (`u1`/`utest1`) or Sapling
              addresses encrypt the ballot memo, amount, and sender wallet
              on-chain.
            </li>
            <li>
              • No on-chain observer can link a voter&apos;s ZEC balance or
              funding history to their governance ballot.
            </li>
            <li>
              • Publishing a read-only Unified Viewing Key enables public tally
              audits while ZecVoice actively blocks accidental spending-key or
              seed-phrase leaks.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-purple-500/35 bg-purple-500/10 p-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-purple-300">
            What ZecVoice Cryptography Enforces
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-300">
            <li>
              • <strong>Unforgeability:</strong> ECDSA P-256 signatures block
              even the organizer from silently changing a voter&apos;s choice.
            </li>
            <li>
              • <strong>Anti-Stuffing:</strong> Domain-separated SHA-256
              Merkle proofs block unregistered outsiders from injecting ballots.
            </li>
            <li>
              • <strong>1-Person-1-Vote:</strong> Deterministic proposal-scoped
              nullifiers catch duplicate ballots while remaining unlinkable
              across separate proposals.
            </li>
          </ul>
        </div>

        <div className="rounded-2xl border border-fuchsia-500/35 bg-fuchsia-500/5 p-5">
          <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-fuchsia-300">
            <ShieldAlert className="h-3.5 w-3.5" />
            Honest Trust Boundaries & Next Step
          </h3>
          <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-slate-300">
            <li>
              • <strong>Out-of-band enrollment:</strong> Zcash cannot verify
              apartment deeds or student IDs; membership issuance happens once
              at roster enrollment.
            </li>
            <li>
              • <strong>Public-key unlinkability:</strong> Because v1 reveals
              the anonymous ECDSA <code>pk</code> at audit time, enrollment must
              blind-issue credentials (never map <code>pk</code> to a real
              name). Upgrading to a Halo 2 / Semaphore ZK-SNARK removes even
              that enrollment trust assumption.
            </li>
            <li>
              • <strong>Preloaded fixtures vs. on-chain:</strong> Sample demo
              ballots use real ECDSA P-256 keys tagged{' '}
              <code>demo_cryptographic_fixture</code>; live wallet memos
              imported with a Testnet/Mainnet TxID are tagged{' '}
              <code>zcash_decrypted_memo</code>.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
