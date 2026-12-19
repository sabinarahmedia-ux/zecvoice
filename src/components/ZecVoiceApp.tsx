'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Fingerprint,
  Globe,
  KeyRound,
  Lock,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Vote,
} from 'lucide-react';
import {
  createSignedBallotMemo,
  parseBallotMemo,
  verifyBallotSignatureAndNullifier,
} from '@/lib/crypto/ballot';
import { getMerkleProof } from '@/lib/crypto/merkle';
import {
  applyTamperAttack,
  computeProposalRulesHash,
  verifyElectionBundle,
  type CastBallotRecord,
  type ElectionAuditBundle,
  type ElectionVerificationReport,
  type TamperAttackType,
} from '@/lib/governance/audit';
import {
  createLiveElectionFromTemplate,
  KAZAKHSTAN_TEMPLATES,
  type LiveElectionState,
} from '@/lib/governance/presets';
import { DICTIONARIES, LOCALE_LABELS, type Locale } from '@/lib/i18n';
import {
  buildBallotBoxTestnetUA,
  validateZcashAddress,
  type ZcashNetwork,
} from '@/lib/zcash/address';
import { buildShieldedBallotZip321 } from '@/lib/zcash/zip321';
import { AuditTamperLab } from './AuditTamperLab';
import { BallotQrPanel } from './BallotQrPanel';
import { ProtocolTrustTab } from './ProtocolTrustTab';

type ActiveTab = 'vote' | 'audit' | 'protocol';

interface GeneratedBallotPreview {
  uri: string;
  memo: string;
  memoBytes: number;
  nullifier: string;
  commitment: string;
  optionIndex: number;
  optionLabel: string;
  voterLabel: string;
}

export function ZecVoiceApp() {
  const [locale, setLocale] = useState<Locale>('en');
  const [activeTab, setActiveTab] = useState<ActiveTab>('vote');
  const [network, setNetwork] = useState<ZcashNetwork>('testnet');
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState(0);

  // Election state (clean state + optionally tampered view in Audit Lab)
  const [liveState, setLiveState] = useState<LiveElectionState | null>(null);
  const [auditBundleView, setAuditBundleView] =
    useState<ElectionAuditBundle | null>(null);
  const [auditReport, setAuditReport] =
    useState<ElectionVerificationReport | null>(null);
  const [activeAttackBanner, setActiveAttackBanner] = useState<string | null>(
    null
  );

  // Ballot Box Address configuration
  const [showBoxSettings, setShowBoxSettings] = useState(false);
  const [customBoxAddr, setCustomBoxAddr] = useState('');
  const [boxAddrError, setBoxAddrError] = useState<string | null>(null);

  // Voting Booth state
  const [selectedVoterIdx, setSelectedVoterIdx] = useState<number>(9); // first unvoted resident
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number>(0);
  const [signing, setSigning] = useState(false);
  const [generatedBallot, setGeneratedBallot] =
    useState<GeneratedBallotPreview | null>(null);
  const [ingestResult, setIngestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Manual wallet decrypted memo import
  const [walletMemoInput, setWalletMemoInput] = useState('');
  const [walletImportStatus, setWalletImportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const t = DICTIONARIES[locale];
  const activeTemplate = KAZAKHSTAN_TEMPLATES[selectedTemplateIdx];

  const initScenario = useCallback(
    async (templateIdx: number, net: ZcashNetwork, customAddr?: string) => {
      const tpl = KAZAKHSTAN_TEMPLATES[templateIdx];
      const preCast = Math.max(1, tpl.rosterCount - 3);
      const state = await createLiveElectionFromTemplate({
        template: tpl,
        network: net,
        ballotBoxAddress: customAddr,
        preCastCount: preCast,
      });
      setLiveState(state);
      setAuditBundleView(state.bundle);
      setActiveAttackBanner(null);
      setSelectedVoterIdx(preCast); // defaults to an unused eligible member
      setSelectedOptionIdx(0);
      setGeneratedBallot(null);
      setIngestResult(null);
      setWalletImportStatus(null);
      setCustomBoxAddr(state.bundle.proposal.ballotBoxAddress);
      setBoxAddrError(null);
    },
    []
  );

  useEffect(() => {
    initScenario(selectedTemplateIdx, network);
  }, [initScenario, selectedTemplateIdx, network]);

  // Recompute all 8 cryptographic audit checks whenever auditBundleView changes
  useEffect(() => {
    if (!auditBundleView) return;
    let cancelled = false;
    verifyElectionBundle(auditBundleView).then((rep) => {
      if (!cancelled) setAuditReport(rep);
    });
    return () => {
      cancelled = true;
    };
  }, [auditBundleView]);

  const localizedTitle = activeTemplate.title[locale];
  const localizedDesc = activeTemplate.description[locale];
  const localizedOptions = activeTemplate.options[locale];

  const boxAddrCheck = useMemo(
    () => validateZcashAddress(customBoxAddr, network),
    [customBoxAddr, network]
  );

  const handleApplyBallotBoxAddress = () => {
    if (!liveState) return;
    if (!boxAddrCheck.valid) {
      setBoxAddrError(boxAddrCheck.error || 'Invalid Zcash address.');
      return;
    }
    if (boxAddrCheck.privacy !== 'shielded') {
      setBoxAddrError(
        'Rejected: Transparent addresses expose amounts and cannot carry shielded ballot memos. Use a Unified Address (u1 / utest1).'
      );
      return;
    }
    setBoxAddrError(null);
    const updatedBase = {
      ...liveState.bundle.proposal,
      ballotBoxAddress: boxAddrCheck.address,
    };
    const nextProposal = {
      ...updatedBase,
      rulesHash: computeProposalRulesHash(updatedBase),
    };
    const nextBundle: ElectionAuditBundle = {
      ...liveState.bundle,
      proposal: nextProposal,
    };
    setLiveState({ ...liveState, bundle: nextBundle });
    setAuditBundleView(nextBundle);
    setActiveAttackBanner(null);
    setGeneratedBallot(null);
  };

  const handleSignAndGenerateQr = async () => {
    if (!liveState) return;
    const voter = liveState.demoVoterCredentials[selectedVoterIdx];
    if (!voter) return;

    setSigning(true);
    setIngestResult(null);
    try {
      const signed = await createSignedBallotMemo({
        proposalId: liveState.bundle.proposal.id,
        optionIndex: selectedOptionIdx,
        credential: voter,
      });
      const zip = buildShieldedBallotZip321({
        ballotBoxAddress: liveState.bundle.proposal.ballotBoxAddress,
        memo: signed.memo,
        proposalTitle: liveState.bundle.proposal.title,
        network: liveState.bundle.proposal.network,
      });
      setGeneratedBallot({
        uri: zip.uri,
        memo: signed.memo,
        memoBytes: zip.memoBytes,
        nullifier: signed.nullifier,
        commitment: signed.commitment,
        optionIndex: selectedOptionIdx,
        optionLabel:
          localizedOptions[selectedOptionIdx] ?? `Option ${selectedOptionIdx + 1}`,
        voterLabel: voter.label,
      });
    } catch (err) {
      setIngestResult({
        ok: false,
        message:
          err instanceof Error ? err.message : 'Failed to sign ballot.',
      });
    } finally {
      setSigning(false);
    }
  };

  const ingestVerifiedMemo = async (
    rawMemo: string,
    source: CastBallotRecord['source']
  ): Promise<{ ok: boolean; message: string }> => {
    if (!liveState) return { ok: false, message: 'Election not loaded.' };
    const parsed = parseBallotMemo(rawMemo);
    if (!parsed.valid || !parsed.commitment || !parsed.nullifier) {
      return {
        ok: false,
        message: parsed.error || 'No valid ZV1 shielded ballot memo found.',
      };
    }
    if (parsed.proposalId !== liveState.bundle.proposal.id) {
      return {
        ok: false,
        message: `Proposal mismatch: ballot is for "${parsed.proposalId}", expected "${liveState.bundle.proposal.id}".`,
      };
    }

    const sigCheck = await verifyBallotSignatureAndNullifier(parsed);
    if (!sigCheck.signatureValid || !sigCheck.nullifierValid) {
      return {
        ok: false,
        message: sigCheck.error || 'Cryptographic ballot verification failed.',
      };
    }

    const merkleProof = getMerkleProof(liveState.merkleTree, parsed.commitment);
    if (!merkleProof) {
      return {
        ok: false,
        message:
          'Eligibility failed: voter commitment is NOT in the locked Merkle Root (ballot stuffing blocked).',
      };
    }

    // Check 1-person-1-vote nullifier uniqueness
    const existingNullifiers = new Set(
      liveState.bundle.ballots
        .map((b) => parseBallotMemo(b.memo).nullifier)
        .filter(Boolean)
    );
    if (existingNullifiers.has(parsed.nullifier)) {
      return {
        ok: false,
        message: `Double-vote blocked! Proposal nullifier ${parsed.nullifier.slice(0, 14)}... has already been used in this election.`,
      };
    }

    const optIdx = parsed.optionIndex!;
    if (optIdx < 0 || optIdx >= liveState.bundle.proposal.options.length) {
      return { ok: false, message: 'Ballot option index is out of bounds.' };
    }

    const nextBallot: CastBallotRecord = {
      id: `BAL-${String(liveState.bundle.ballots.length + 1).padStart(3, '0')}`,
      memo: [
        'ZV1',
        parsed.proposalId,
        String(optIdx),
        parsed.nullifier,
        parsed.pubKeyB64Url,
        parsed.signatureB64Url,
      ].join('|'),
      castAt: new Date().toISOString(),
      source,
      merkleProof: merkleProof.siblings,
    };

    const nextTally = [...liveState.bundle.publishedTally];
    nextTally[optIdx] = (nextTally[optIdx] ?? 0) + 1;

    const nextBundle: ElectionAuditBundle = {
      ...liveState.bundle,
      ballots: [...liveState.bundle.ballots, nextBallot],
      publishedTally: nextTally,
    };

    const nextState: LiveElectionState = {
      ...liveState,
      bundle: nextBundle,
      votedCommitments: [...liveState.votedCommitments, parsed.commitment],
    };

    setLiveState(nextState);
    setAuditBundleView(nextBundle);
    setActiveAttackBanner(null);

    return {
      ok: true,
      message: `Ballot ${nextBallot.id} cryptographically verified (ECDSA P-256 ✓, Merkle Root ✓, Unique Nullifier ✓) and sealed into tally.`,
    };
  };

  const handleIngestGenerated = async () => {
    if (!generatedBallot) return;
    const res = await ingestVerifiedMemo(
      generatedBallot.memo,
      'zcash_decrypted_memo'
    );
    setIngestResult(res);
  };

  const handleManualWalletImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!walletMemoInput.trim()) return;
    const res = await ingestVerifiedMemo(
      walletMemoInput,
      'zcash_decrypted_memo'
    );
    setWalletImportStatus(res);
    if (res.ok) setWalletMemoInput('');
  };

  const handleRunAttack = async (attack: TamperAttackType) => {
    if (!liveState) return;
    const { tampered, description } = await applyTamperAttack(
      liveState.bundle,
      attack
    );
    setAuditBundleView(tampered);
    setActiveAttackBanner(description);
  };

  const handleRestoreClean = () => {
    if (!liveState) return;
    setAuditBundleView(liveState.bundle);
    setActiveAttackBanner(null);
  };

  const handleUploadAuditJson = (rawJson: string) => {
    try {
      const parsed = JSON.parse(rawJson) as ElectionAuditBundle;
      if (parsed.schemaVersion !== 'zecvoice-audit-v1' || !parsed.proposal) {
        setActiveAttackBanner(
          'Invalid file: expected a zecvoice-audit-v1 JSON audit bundle.'
        );
        return;
      }
      setAuditBundleView(parsed);
      setActiveAttackBanner(
        `Loaded external audit bundle (${parsed.proposal.id}) — running independent 8-check verification.`
      );
    } catch {
      setActiveAttackBanner('Could not parse uploaded JSON file.');
    }
  };

  return (
    <div className="min-h-screen bg-zv-bg text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-zv-border bg-zv-bg/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zv-gold font-mono text-lg font-black text-zv-bg shadow-md shadow-zv-gold/20">
              ⓩ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white">
                  ZecVoice
                </h1>
                <span className="rounded-full border border-zv-gold/40 bg-zv-gold/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zv-gold">
                  Governance · Cat. IV
                </span>
              </div>
              <p className="text-xs text-slate-400">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Audit Badge */}
            {auditReport && (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                  auditReport.allPassed
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-rose-500/60 bg-rose-500/20 text-rose-200'
                }`}
              >
                {auditReport.allPassed ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                Audit: {auditReport.passedCount}/{auditReport.totalChecks}
              </button>
            )}

            {/* Network Switch */}
            <div className="flex rounded-lg border border-zv-border bg-zv-surface p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setNetwork('testnet')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  network === 'testnet'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Testnet (TAZ)
              </button>
              <button
                type="button"
                onClick={() => setNetwork('mainnet')}
                className={`rounded-md px-2.5 py-1 font-medium transition ${
                  network === 'mainnet'
                    ? 'bg-zv-gold/20 text-zv-gold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Mainnet (ZEC)
              </button>
            </div>

            {/* KK / EN / RU Switcher */}
            <div className="flex items-center rounded-lg border border-zv-border bg-zv-surface p-0.5 text-xs">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
              {(['kk', 'en', 'ru'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    locale === loc
                      ? 'bg-zv-card text-zv-gold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {LOCALE_LABELS[loc]}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowBoxSettings((v) => !v)}
              className="flex items-center gap-1.5 rounded-lg border border-zv-border bg-zv-surface px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-zv-gold/60"
            >
              <Settings className="h-3.5 w-3.5" />
              Ballot Box UA
            </button>
          </div>
        </div>

        {/* Navigation Sub-bar */}
        <div className="border-t border-zv-border/60 bg-zv-surface/70">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2">
            <nav className="flex flex-wrap gap-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('vote')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                  activeTab === 'vote'
                    ? 'bg-zv-gold text-zv-bg'
                    : 'text-slate-300 hover:bg-zv-card'
                }`}
              >
                <Vote className="h-3.5 w-3.5" />
                {t.tabVote}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                  activeTab === 'audit'
                    ? 'bg-zv-gold text-zv-bg'
                    : 'text-slate-300 hover:bg-zv-card'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {t.tabAudit}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('protocol')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                  activeTab === 'protocol'
                    ? 'bg-zv-gold text-zv-bg'
                    : 'text-slate-300 hover:bg-zv-card'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {t.tabProtocol}
              </button>
            </nav>

            {/* Kazakhstan Governance Scenario Pills */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {KAZAKHSTAN_TEMPLATES.map((tpl, idx) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateIdx(idx)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    selectedTemplateIdx === idx
                      ? 'border-zv-gold/60 bg-zv-gold/15 text-zv-gold'
                      : 'border-zv-border bg-zv-bg text-slate-400 hover:text-white'
                  }`}
                >
                  {tpl.badge}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Collapsible Shielded Ballot Box Address Panel */}
      {showBoxSettings && (
        <section className="border-b border-zv-border bg-zv-surface/95">
          <div className="mx-auto max-w-7xl space-y-2.5 px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zv-gold">
                {t.ballotBoxSettingsTitle}
              </h2>
              {network === 'testnet' && (
                <button
                  type="button"
                  onClick={() => {
                    const fresh = buildBallotBoxTestnetUA(
                      `ZECVOICE-${activeTemplate.id}`
                    );
                    setCustomBoxAddr(fresh);
                    setBoxAddrError(null);
                  }}
                  className="text-[11px] text-zv-gold hover:underline"
                >
                  Reset to Sample Testnet Unified Address
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={customBoxAddr}
                onChange={(e) => setCustomBoxAddr(e.target.value)}
                placeholder="Paste your Zingo / Unstoppable Unified Address (utest1... or u1...)"
                className="min-w-[280px] flex-1 rounded-lg border border-zv-border bg-zv-bg px-3 py-2 font-mono text-xs text-white focus:border-zv-gold focus:outline-none"
              />
              <button
                type="button"
                onClick={handleApplyBallotBoxAddress}
                className="rounded-lg bg-zv-gold px-4 py-2 text-xs font-bold text-zv-bg hover:bg-zv-amber"
              >
                Update Ballot Box
              </button>
            </div>
            {boxAddrError && (
              <p className="flex items-center gap-1.5 rounded-lg bg-rose-500/15 p-2 text-xs text-rose-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                {boxAddrError}
              </p>
            )}
            {!boxAddrError && boxAddrCheck.warnings.length > 0 && (
              <p className="rounded-lg bg-amber-500/15 p-2 text-xs text-amber-300">
                {boxAddrCheck.warnings[0]}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Main Content */}
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6">
        {/* Active Proposal Header Card */}
        {liveState && (
          <section className="rounded-2xl border border-zv-border bg-zv-surface p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-zv-gold/15 px-2 py-0.5 font-mono font-bold text-zv-gold">
                    {liveState.bundle.proposal.id}
                  </span>
                  <span className="text-slate-400">
                    {liveState.bundle.proposal.organization}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-white">
                  {localizedTitle}
                </h2>
                <p className="text-xs leading-relaxed text-slate-300">
                  {localizedDesc}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-zv-border bg-zv-bg/80 px-3.5 py-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t.eligibleVotersLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-white">
                    {liveState.bundle.proposal.rosterSize}
                  </p>
                </div>
                <div className="rounded-xl border border-zv-border bg-zv-bg/80 px-3.5 py-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t.castBallotsLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-zv-gold">
                    {liveState.bundle.ballots.length} /{' '}
                    {liveState.bundle.proposal.rosterSize}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-2 border-t border-zv-border/70 pt-3 text-[11px] sm:grid-cols-2">
              <div className="flex items-center gap-2 overflow-hidden">
                <Fingerprint className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="shrink-0 text-slate-400">
                  {t.rosterRootLabel}:
                </span>
                <code className="truncate font-mono text-emerald-300">
                  {liveState.bundle.proposal.rosterMerkleRoot}
                </code>
              </div>
              <div className="flex items-center gap-2 overflow-hidden">
                <Lock className="h-3.5 w-3.5 shrink-0 text-zv-gold" />
                <span className="shrink-0 text-slate-400">Rules Hash:</span>
                <code className="truncate font-mono text-slate-300">
                  {liveState.bundle.proposal.rulesHash}
                </code>
              </div>
            </div>
          </section>
        )}

        {/* TAB 1: Shielded Voting Booth */}
        {activeTab === 'vote' && liveState && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left 7 cols: Credential + Private Choice */}
            <div className="space-y-5 lg:col-span-7">
              <div className="space-y-4 rounded-2xl border border-zv-border bg-zv-surface p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <KeyRound className="h-4 w-4 text-zv-gold" />
                  {t.voterStationTitle}
                </h3>

                {/* Anonymous Voter Credential Picker */}
                <div>
                  <label className="mb-1.5 block text-xs text-slate-400">
                    {t.selectCredentialLabel}
                  </label>
                  <select
                    value={selectedVoterIdx}
                    onChange={(e) => {
                      setSelectedVoterIdx(Number(e.target.value));
                      setGeneratedBallot(null);
                      setIngestResult(null);
                    }}
                    className="w-full rounded-xl border border-zv-border bg-zv-bg px-3 py-2.5 font-mono text-xs text-white focus:border-zv-gold focus:outline-none"
                  >
                    {liveState.demoVoterCredentials.map((cred, idx) => {
                      const alreadyVoted =
                        liveState.votedCommitments.includes(cred.commitment);
                      return (
                        <option key={cred.commitment} value={idx}>
                          {cred.label} · commit:{cred.commitment.slice(0, 10)}...{' '}
                          {alreadyVoted
                            ? '[Already Voted — test double-vote block!]'
                            : '[Eligible · Ready to Vote]'}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Private Option Selection */}
                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-300">
                    {t.chooseOptionLabel}
                  </p>
                  {localizedOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedOptionIdx(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left text-xs transition ${
                        selectedOptionIdx === idx
                          ? 'border-zv-gold bg-zv-gold/10 text-white'
                          : 'border-zv-border bg-zv-bg/70 text-slate-300 hover:border-zv-gold/40'
                      }`}
                    >
                      <span className="font-medium">
                        <strong className="mr-2 font-mono text-zv-gold">
                          #{idx + 1}
                        </strong>
                        {opt}
                      </span>
                      {selectedOptionIdx === idx && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-zv-gold" />
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={signing}
                  onClick={handleSignAndGenerateQr}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-zv-gold px-4 py-3 text-xs font-extrabold text-zv-bg shadow-lg shadow-zv-gold/15 transition hover:bg-zv-amber disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {signing ? 'Signing ECDSA P-256...' : t.signAndSealBtn}
                </button>
              </div>

              {/* Manual Wallet Decrypted Memo Import */}
              <form
                onSubmit={handleManualWalletImport}
                className="space-y-3 rounded-2xl border border-zv-border bg-zv-surface p-5"
              >
                <p className="text-xs font-semibold text-white">
                  {t.pasteWalletMemoTitle}
                </p>
                <textarea
                  rows={2}
                  value={walletMemoInput}
                  onChange={(e) => setWalletMemoInput(e.target.value)}
                  placeholder={t.pasteWalletMemoPlaceholder}
                  className="w-full rounded-xl border border-zv-border bg-zv-bg p-3 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-zv-gold focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!walletMemoInput.trim()}
                  className="rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/25 disabled:opacity-40"
                >
                  {t.verifyAndTallyBtn}
                </button>
                {walletImportStatus && (
                  <p
                    className={`rounded-lg p-2.5 text-xs ${
                      walletImportStatus.ok
                        ? 'bg-emerald-500/10 text-emerald-300'
                        : 'bg-rose-500/10 text-rose-300'
                    }`}
                  >
                    {walletImportStatus.message}
                  </p>
                )}
              </form>
            </div>

            {/* Right 5 cols: Signed Shielded ZIP-321 Ballot QR */}
            <div className="lg:col-span-5">
              {generatedBallot ? (
                <BallotQrPanel
                  uri={generatedBallot.uri}
                  memo={generatedBallot.memo}
                  memoBytes={generatedBallot.memoBytes}
                  nullifier={generatedBallot.nullifier}
                  optionLabel={generatedBallot.optionLabel}
                  voterLabel={generatedBallot.voterLabel}
                  title={t.zip321BoxTitle}
                  ingestBtnLabel={t.ingestMemoBtn}
                  onIngestToTally={handleIngestGenerated}
                  ingestResult={ingestResult}
                />
              ) : (
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-zv-border bg-zv-surface/60 p-8 text-center">
                  <div className="mb-3 rounded-2xl bg-zv-gold/10 p-3.5 text-zv-gold">
                    <Lock className="h-8 w-8" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    Client-Side ECDSA P-256 Ballot Signer Ready
                  </p>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                    Select an eligible credential and choice on the left to
                    produce an unforgeable ~225-byte Zcash shielded memo and
                    scannable ZIP-321 QR code.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: 8-Check Audit & Tamper Lab */}
        {activeTab === 'audit' && auditBundleView && (
          <AuditTamperLab
            bundle={auditBundleView}
            report={auditReport}
            activeAttackBanner={activeAttackBanner}
            t={t}
            onRunAttack={handleRunAttack}
            onRestoreClean={handleRestoreClean}
            onUploadAuditJson={handleUploadAuditJson}
          />
        )}

        {/* TAB 3: Protocol & Trust Model */}
        {activeTab === 'protocol' && <ProtocolTrustTab />}
      </main>
    </div>
  );
}
