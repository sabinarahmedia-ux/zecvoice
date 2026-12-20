'use client';

import {
  AlertOctagon,
  CheckCircle2,
  Download,
  ExternalLink,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react';
import type {
  ElectionAuditBundle,
  ElectionVerificationReport,
  TamperAttackType,
} from '@/lib/governance/audit';
import type { Dictionary } from '@/lib/i18n';

interface AuditTamperLabProps {
  bundle: ElectionAuditBundle;
  report: ElectionVerificationReport | null;
  activeAttackBanner: string | null;
  t: Dictionary;
  onRunAttack: (attack: TamperAttackType) => void;
  onRestoreClean: () => void;
  onUploadAuditJson: (rawJson: string) => void;
}

export function AuditTamperLab({
  bundle,
  report,
  activeAttackBanner,
  t,
  onRunAttack,
  onRestoreClean,
  onUploadAuditJson,
}: AuditTamperLabProps) {
  const handleDownload = () => {
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bundle.proposal.id.toLowerCase()}.zecvoice-audit.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onUploadAuditJson(text);
    e.target.value = '';
  };

  const totalValid = report?.validBallotCount ?? 0;
  const explorerBase =
    bundle.proposal.network === 'mainnet'
      ? 'https://mainnet.zcashexplorer.app/transactions/'
      : 'https://testnet.zcashexplorer.app/transactions/';

  return (
    <div className="space-y-5">
      {/* Verdict Banner */}
      {report && (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5 ${
            report.allPassed
              ? 'border-emerald-500/40 bg-emerald-500/10 shadow-[0_0_24px_rgba(16,185,129,0.16)]'
              : 'border-rose-500/60 bg-rose-500/15 shadow-[0_0_28px_rgba(244,63,94,0.22)]'
          }`}
        >
          <div className="flex items-start gap-3">
            {report.allPassed ? (
              <ShieldCheck className="mt-0.5 h-7 w-7 shrink-0 text-emerald-400" />
            ) : (
              <AlertOctagon className="mt-0.5 h-7 w-7 shrink-0 text-rose-400" />
            )}
            <div>
              <h2
                className={`text-base font-extrabold tracking-tight ${
                  report.allPassed ? 'text-emerald-200' : 'text-rose-200'
                }`}
              >
                {report.allPassed ? t.auditBannerPass : t.auditBannerFail}
              </h2>
              <p className="mt-0.5 text-xs text-slate-300">
                {report.passedCount} / {report.totalChecks} independent checks
                passed · {report.validBallotCount} valid ballots ·{' '}
                {report.rejectedBallotCount} rejected · Turnout{' '}
                {report.turnoutPct}% ({report.validBallotCount}/
                {bundle.proposal.rosterSize})
              </p>
              {activeAttackBanner && (
                <p className="mt-2 rounded-lg bg-rose-950/75 px-3 py-1.5 text-xs font-medium text-rose-200">
                  {activeAttackBanner}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeAttackBanner && (
              <button
                type="button"
                onClick={onRestoreClean}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-zv-bg hover:bg-emerald-400"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t.restoreCleanBtn}
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              className="flex items-center gap-1.5 rounded-lg border border-purple-500/40 bg-zv-card px-3 py-2 text-xs font-medium text-purple-100 hover:border-fuchsia-400"
            >
              <Download className="h-3.5 w-3.5" />
              {t.exportAuditBtn}
            </button>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-zv-border bg-zv-card px-3 py-2 text-xs font-medium text-slate-200 hover:border-purple-400">
              <Upload className="h-3.5 w-3.5" />
              Verify Uploaded JSON
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleFileChange}
                className="hidden"
              />
            </label>
          </div>
        </div>
      )}

      {/* 5-Attack Adversarial Tamper Simulator */}
      <div className="rounded-2xl border border-rose-500/40 bg-zv-surface p-5">
        <div className="mb-3">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <ShieldAlert className="h-4 w-4 text-rose-400" />
            {t.tamperLabTitle}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">{t.tamperLabDesc}</p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <button
            type="button"
            onClick={() => onRunAttack('flip_vote')}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            <p className="text-xs font-bold text-rose-200">{t.attackFlip}</p>
            <p className="mt-0.5 text-[11px] text-rose-300/80">
              Caught by Check #5 (ECDSA P-256)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onRunAttack('double_vote')}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            <p className="text-xs font-bold text-rose-200">{t.attackDouble}</p>
            <p className="mt-0.5 text-[11px] text-rose-300/80">
              Caught by Check #7 (Nullifier)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onRunAttack('stuff_fake_voter')}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            <p className="text-xs font-bold text-rose-200">{t.attackStuff}</p>
            <p className="mt-0.5 text-[11px] text-rose-300/80">
              Caught by Check #6 (Merkle Root)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onRunAttack('inflate_tally')}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            <p className="text-xs font-bold text-rose-200">{t.attackInflate}</p>
            <p className="mt-0.5 text-[11px] text-rose-300/80">
              Caught by Check #10 (Tally)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onRunAttack('rewrite_rules')}
            className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-3 text-left transition hover:border-rose-400 hover:bg-rose-500/20"
          >
            <p className="text-xs font-bold text-rose-200">{t.attackRules}</p>
            <p className="mt-0.5 text-[11px] text-rose-300/80">
              Caught by Check #1 (Rules Hash)
            </p>
          </button>
        </div>
      </div>

      {/* Tally + 10 Independent Checks */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 rounded-2xl border border-zv-border bg-zv-surface p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-white">
            Verified Tally Breakdown
          </h3>
          <div className="space-y-3">
            {bundle.proposal.options.map((opt, idx) => {
              const verifiedCount = report?.recomputedTally[idx] ?? 0;
              const publishedCount = bundle.publishedTally[idx] ?? 0;
              const mismatch = verifiedCount !== publishedCount;
              const pct =
                totalValid > 0
                  ? Math.round((verifiedCount / totalValid) * 100)
                  : 0;
              return (
                <div
                  key={idx}
                  className={`rounded-xl border p-3.5 ${
                    mismatch
                      ? 'border-rose-500/60 bg-rose-500/10'
                      : 'border-zv-border bg-zv-bg/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-100">
                      Option {idx + 1}: {opt}
                    </span>
                    <span className="whitespace-nowrap font-mono font-bold text-purple-300">
                      {verifiedCount} ({pct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-zv-surface">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-400 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {mismatch && (
                    <p className="mt-1.5 font-mono text-[11px] text-rose-300">
                      MISMATCH: Published count = {publishedCount}, Verified ={' '}
                      {verifiedCount}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-zv-border bg-zv-surface p-5 lg:col-span-7">
          <h3 className="mb-3 text-sm font-semibold text-white">
            10 Independent Cryptographic Verification Checks
          </h3>
          <div className="space-y-2">
            {(report?.checks ?? []).map((chk) => (
              <div
                key={chk.id}
                className={`rounded-xl border p-3 text-xs ${
                  chk.passed
                    ? 'border-emerald-500/25 bg-emerald-500/5'
                    : 'border-rose-500/60 bg-rose-500/15'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    {chk.passed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    )}
                    <div>
                      <p className="font-semibold text-white">
                        #{chk.id} · {chk.name}
                      </p>
                      <p
                        className={`mt-0.5 text-[11px] ${
                          chk.passed ? 'text-slate-300' : 'text-rose-200'
                        }`}
                      >
                        {chk.summary}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                      chk.passed
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-rose-500/30 text-rose-200'
                    }`}
                  >
                    {chk.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
                {chk.details.length > 0 && !chk.passed && (
                  <ul className="mt-2 space-y-1 rounded-lg bg-black/40 p-2 font-mono text-[10px] text-rose-200">
                    {chk.details.map((d, i) => (
                      <li key={i}>• {d}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Decrypted Ballot Ledger */}
      {report && (
        <div className="rounded-2xl border border-zv-border bg-zv-surface p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">
              Decrypted Shielded Ballot Ledger (Zero Voter Identities Exposed)
            </h3>
            <span className="text-[11px] text-slate-400">
              CLI:{' '}
              <code className="rounded bg-zv-bg px-1.5 py-0.5 font-mono text-purple-300">
                npm run verify-audit -- samples/osi-almaty-42.zecvoice-audit.json
              </code>
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-zv-border text-slate-400">
                  <th className="pb-2 pr-3">Ballot</th>
                  <th className="pb-2 pr-3">Choice</th>
                  <th className="pb-2 pr-3">Proposal Nullifier</th>
                  <th className="pb-2 pr-3 text-center">ECDSA</th>
                  <th className="pb-2 pr-3 text-center">Merkle</th>
                  <th className="pb-2 pr-3 text-center">Unique</th>
                  <th className="pb-2">Source / TxID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zv-border/50">
                {report.ballotRows.map((row) => (
                  <tr
                    key={row.ballotId}
                    className={row.valid ? '' : 'bg-rose-500/10'}
                  >
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono font-semibold text-white">
                      {row.ballotId}
                    </td>
                    <td className="whitespace-nowrap py-2.5 pr-3 font-mono text-purple-300">
                      {row.optionIndex !== undefined
                        ? `Opt ${row.optionIndex + 1}`
                        : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-cyan-300">
                      {row.nullifier ? `${row.nullifier.slice(0, 18)}...` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-mono">
                      {row.signatureOk ? (
                        <span className="text-emerald-400">✓</span>
                      ) : (
                        <span className="font-bold text-rose-400">✗</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-mono">
                      {row.merkleOk ? (
                        <span className="text-emerald-400">✓</span>
                      ) : (
                        <span className="font-bold text-rose-400">✗</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-center font-mono">
                      {row.nullifierUnique ? (
                        <span className="text-emerald-400">✓</span>
                      ) : (
                        <span className="font-bold text-rose-400">✗</span>
                      )}
                    </td>
                    <td className="py-2.5 text-[11px]">
                      {!row.valid ? (
                        <span className="text-rose-300">
                          {row.errors[0] || 'Rejected'}
                        </span>
                      ) : row.txid ? (
                        <a
                          href={`${explorerBase}${row.txid}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono text-fuchsia-300 hover:underline"
                        >
                          tx:{row.txid.slice(0, 10)}...
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="rounded-full bg-purple-500/15 px-2 py-0.5 text-purple-200">
                          {row.source === 'zcash_decrypted_memo'
                            ? 'Wallet Memo'
                            : 'Crypto Fixture'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
