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
  Plus,
  Search,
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
  createCustomElection,
  createLiveElectionFromTemplate,
  KAZAKHSTAN_TEMPLATES,
  type LiveElectionState,
} from '@/lib/governance/presets';
import { DICTIONARIES, LOCALE_LABELS, type Locale } from '@/lib/i18n';
import {
  buildBallotBoxTestnetUA,
  buildSampleTestnetUivk,
  isValidTxid,
  validateUnifiedViewingKey,
  validateZcashAddress,
  type ZcashNetwork,
} from '@/lib/zcash/address';
import { buildShieldedBallotZip321 } from '@/lib/zcash/zip321';
import { AuditTamperLab } from './AuditTamperLab';
import { BallotQrPanel } from './BallotQrPanel';
import { CreateElectionModal } from './CreateElectionModal';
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
  const [selectedTemplateIdx, setSelectedTemplateIdx] = useState<number>(0);
  const [isCustomElection, setIsCustomElection] = useState(false);

  // Election state
  const [liveState, setLiveState] = useState<LiveElectionState | null>(null);
  const [auditBundleView, setAuditBundleView] =
    useState<ElectionAuditBundle | null>(null);
  const [auditReport, setAuditReport] =
    useState<ElectionVerificationReport | null>(null);
  const [activeAttackBanner, setActiveAttackBanner] = useState<string | null>(
    null
  );

  // Ballot Box Address, ZNS Lookup & Viewing Key settings
  const [showBoxSettings, setShowBoxSettings] = useState(false);
  const [customBoxAddr, setCustomBoxAddr] = useState('');
  const [customViewingKey, setCustomViewingKey] = useState('');
  const [boxAddrError, setBoxAddrError] = useState<string | null>(null);
  const [znsQuery, setZnsQuery] = useState('');
  const [znsLoading, setZnsLoading] = useState(false);
  const [znsFeedback, setZnsFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Create Custom Election Modal
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Voting Booth state
  const [selectedVoterIdx, setSelectedVoterIdx] = useState<number>(9);
  const [selectedOptionIdx, setSelectedOptionIdx] = useState<number>(0);
  const [signing, setSigning] = useState(false);
  const [generatedBallot, setGeneratedBallot] =
    useState<GeneratedBallotPreview | null>(null);
  const [ingestResult, setIngestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Manual wallet decrypted memo + optional TxID import
  const [walletMemoInput, setWalletMemoInput] = useState('');
  const [walletTxidInput, setWalletTxidInput] = useState('');
  const [walletImportStatus, setWalletImportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const t = DICTIONARIES[locale];
  const activeTemplate = KAZAKHSTAN_TEMPLATES[selectedTemplateIdx];

  const initScenario = useCallback(
    async (templateIdx: number, net: ZcashNetwork) => {
      const tpl = KAZAKHSTAN_TEMPLATES[templateIdx];
      const preCast = Math.max(1, tpl.rosterCount - 3);
      const state = await createLiveElectionFromTemplate({
        template: tpl,
        network: net,
        preCastCount: preCast,
      });
      setIsCustomElection(false);
      setLiveState(state);
      setAuditBundleView(state.bundle);
      setActiveAttackBanner(null);
      setSelectedVoterIdx(preCast);
      setSelectedOptionIdx(0);
      setGeneratedBallot(null);
      setIngestResult(null);
      setWalletImportStatus(null);
      setCustomBoxAddr(state.bundle.proposal.ballotBoxAddress);
      setCustomViewingKey(state.bundle.proposal.viewingKeyReference ?? '');
      setBoxAddrError(null);
    },
    []
  );

  useEffect(() => {
    initScenario(selectedTemplateIdx, network);
  }, [initScenario, selectedTemplateIdx, network]);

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

  const displayTitle = isCustomElection
    ? liveState?.bundle.proposal.title ?? ''
    : activeTemplate.title[locale];
  const displayDesc = isCustomElection
    ? liveState?.bundle.proposal.description ?? ''
    : activeTemplate.description[locale];
  const displayOptions = isCustomElection
    ? liveState?.bundle.proposal.options ?? []
    : activeTemplate.options[locale];

  const boxAddrCheck = useMemo(
    () => validateZcashAddress(customBoxAddr, network),
    [customBoxAddr, network]
  );
  const vkCheck = useMemo(
    () => validateUnifiedViewingKey(customViewingKey, network),
    [customViewingKey, network]
  );

  const handleZnsLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!znsQuery.trim()) return;
    setZnsLoading(true);
    setZnsFeedback(null);
    try {
      const res = await fetch(
        `/api/zns?name=${encodeURIComponent(znsQuery.trim())}&network=${network}`
      );
      const data = await res.json();
      if (data.found && data.address) {
        setCustomBoxAddr(data.address);
        if (data.validation && (!data.validation.valid || data.validation.privacy !== 'shielded')) {
          setZnsFeedback({
            ok: false,
            message: `Resolved ${data.displayName}, but: ${data.validation.error || 'transparent address not allowed for ballot boxes.'}`,
          });
        } else {
          setZnsFeedback({
            ok: true,
            message: `Resolved shielded address for "${data.displayName}" via zcash.me${data.verified ? ' (Verified)' : ''}. Click Apply Settings to lock it.`,
          });
        }
      } else {
        setZnsFeedback({
          ok: false,
          message: data.error || 'Could not resolve Zcash Name.',
        });
      }
    } catch {
      setZnsFeedback({
        ok: false,
        message: 'Could not reach zcash.me API. Paste a Unified Address directly.',
      });
    } finally {
      setZnsLoading(false);
    }
  };

  const handleApplyBallotBoxSettings = () => {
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
    if (!vkCheck.valid) {
      setBoxAddrError(vkCheck.error || 'Invalid or unsafe viewing key.');
      return;
    }

    setBoxAddrError(null);
    const updatedBase = {
      ...liveState.bundle.proposal,
      ballotBoxAddress: boxAddrCheck.address,
      viewingKeyReference: customViewingKey.trim() || undefined,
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

  const handleCreateCustomElection = async (params: {
    title: string;
    organization: string;
    description: string;
    options: string[];
    rosterSize: number;
    network: ZcashNetwork;
    ballotBoxAddress: string;
    viewingKeyReference?: string;
  }) => {
    const customState = await createCustomElection(params);
    setIsCustomElection(true);
    setLiveState(customState);
    setAuditBundleView(customState.bundle);
    setActiveAttackBanner(null);
    setSelectedVoterIdx(0);
    setSelectedOptionIdx(0);
    setGeneratedBallot(null);
    setIngestResult(null);
    setCustomBoxAddr(customState.bundle.proposal.ballotBoxAddress);
    setCustomViewingKey(customState.bundle.proposal.viewingKeyReference ?? '');
    setActiveTab('vote');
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
          displayOptions[selectedOptionIdx] ?? `Option ${selectedOptionIdx + 1}`,
        voterLabel: voter.label,
      });
    } catch (err) {
      setIngestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to sign ballot.',
      });
    } finally {
      setSigning(false);
    }
  };

  const ingestVerifiedMemo = async (
    rawMemo: string,
    source: CastBallotRecord['source'],
    optionalTxid?: string
  ): Promise<{ ok: boolean; message: string }> => {
    if (!liveState) return { ok: false, message: 'Election not loaded.' };
    const cleanTxid = optionalTxid?.trim().toLowerCase() || undefined;
    if (cleanTxid && !isValidTxid(cleanTxid)) {
      return {
        ok: false,
        message: 'Optional TxID must be a valid 64-character hexadecimal Zcash hash.',
      };
    }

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

    let onChainNote = '';
    if (cleanTxid) {
      try {
        const res = await fetch(
          `/api/zcash/tx?txid=${encodeURIComponent(cleanTxid)}&network=${liveState.bundle.proposal.network}`
        );
        const txData = await res.json();
        if (txData.foundOnChain) {
          onChainNote = ` On-chain Zcash ${liveState.bundle.proposal.network} tx confirmed (block #${txData.blockHeight ?? '?'}).`;
        } else {
          onChainNote = ` TxID attached (format verified; explorer link added in Audit Ledger).`;
        }
      } catch {
        onChainNote = ' TxID attached.';
      }
    }

    const optIdx = parsed.optionIndex!;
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
      txid: cleanTxid,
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
      message: `Ballot ${nextBallot.id} verified (ECDSA P-256 ✓, Merkle Root ✓, Unique Nullifier ✓) and sealed into tally.${onChainNote}`,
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
      'zcash_decrypted_memo',
      walletTxidInput
    );
    setWalletImportStatus(res);
    if (res.ok) {
      setWalletMemoInput('');
      setWalletTxidInput('');
    }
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
        `Loaded external audit bundle (${parsed.proposal.id}) — running independent 10-check verification.`
      );
    } catch {
      setActiveAttackBanner('Could not parse uploaded JSON file.');
    }
  };

  return (
    <div className="min-h-screen text-slate-100">
      {/* Neon Purple & Black Header */}
      <header className="sticky top-0 z-30 border-b border-purple-500/25 bg-zv-bg/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-purple-500 to-fuchsia-500 font-mono text-lg font-black text-white shadow-neon">
              ⓩ
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="bg-gradient-to-r from-white via-purple-200 to-fuchsia-300 bg-clip-text text-base font-extrabold tracking-tight text-transparent">
                  ZecVoice
                </h1>
                <span className="rounded-full border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple-200">
                  Governance · Cat. IV
                </span>
              </div>
              <p className="text-xs text-slate-400">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {auditReport && (
              <button
                type="button"
                onClick={() => setActiveTab('audit')}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                  auditReport.allPassed
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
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

            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 px-3 py-1.5 text-xs font-bold text-white shadow-neon transition hover:from-purple-500 hover:to-fuchsia-500"
            >
              <Plus className="h-3.5 w-3.5" />
              {t.createElectionBtn}
            </button>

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
                    ? 'bg-purple-500/25 text-purple-200'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                Mainnet (ZEC)
              </button>
            </div>

            {/* KK / EN / RU Switcher */}
            <div className="flex items-center rounded-lg border border-zv-border bg-zv-surface p-0.5 text-xs">
              <Globe className="mx-1.5 h-3.5 w-3.5 text-purple-400" />
              {(['kk', 'en', 'ru'] as Locale[]).map((loc) => (
                <button
                  key={loc}
                  type="button"
                  onClick={() => setLocale(loc)}
                  className={`rounded-md px-2 py-1 font-medium transition ${
                    locale === loc
                      ? 'bg-purple-600/30 text-purple-200'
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
              className="flex items-center gap-1.5 rounded-lg border border-zv-border bg-zv-surface px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-purple-400/70"
            >
              <Settings className="h-3.5 w-3.5 text-purple-300" />
              Ballot Box & ZNS
            </button>
          </div>
        </div>

        {/* Navigation Sub-bar */}
        <div className="border-t border-zv-border/70 bg-zv-surface/75">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2">
            <nav className="flex flex-wrap gap-1 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('vote')}
                className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition ${
                  activeTab === 'vote'
                    ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-neon'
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
                    ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-neon'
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
                    ? 'bg-gradient-to-r from-purple-600 to-fuchsia-600 text-white shadow-neon'
                    : 'text-slate-300 hover:bg-zv-card'
                }`}
              >
                <BookOpen className="h-3.5 w-3.5" />
                {t.tabProtocol}
              </button>
            </nav>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {KAZAKHSTAN_TEMPLATES.map((tpl, idx) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setSelectedTemplateIdx(idx);
                    initScenario(idx, network);
                  }}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                    !isCustomElection && selectedTemplateIdx === idx
                      ? 'border-purple-400/70 bg-purple-500/20 text-purple-200'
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

      {/* Collapsible Ballot Box UA, ZNS & Read-Only Viewing Key Panel */}
      {showBoxSettings && (
        <section className="border-b border-purple-500/30 bg-zv-surface/95">
          <div className="mx-auto max-w-7xl space-y-3 px-4 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-purple-300">
                {t.ballotBoxSettingsTitle}
              </h2>
              {network === 'testnet' && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomBoxAddr(
                      buildBallotBoxTestnetUA(`ZECVOICE-${activeTemplate.id}`)
                    );
                    setCustomViewingKey(
                      buildSampleTestnetUivk(`ZECVOICE-UIVK-${activeTemplate.id}`)
                    );
                    setBoxAddrError(null);
                  }}
                  className="text-[11px] text-fuchsia-300 hover:underline"
                >
                  Reset to Sample Testnet UA & UIVK
                </button>
              )}
            </div>

            <div className="grid gap-3 lg:grid-cols-3">
              {/* ZNS Lookup */}
              <form onSubmit={handleZnsLookup} className="space-y-1">
                <label className="block text-[11px] text-slate-400">
                  Resolve Ballot Box via Zcash Name (`zcash.me` / ZNS)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={znsQuery}
                    onChange={(e) => setZnsQuery(e.target.value)}
                    placeholder="e.g. zcashme or osi.zec"
                    className="flex-1 rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={znsLoading}
                    className="flex items-center gap-1 rounded-lg border border-purple-400/50 bg-purple-500/20 px-3 py-2 text-xs font-semibold text-purple-200 hover:bg-purple-500/30"
                  >
                    <Search className="h-3.5 w-3.5" />
                    {znsLoading ? '...' : 'ZNS'}
                  </button>
                </div>
                {znsFeedback && (
                  <p
                    className={`text-[11px] ${
                      znsFeedback.ok ? 'text-emerald-300' : 'text-amber-300'
                    }`}
                  >
                    {znsFeedback.message}
                  </p>
                )}
              </form>

              {/* Shielded Unified Address */}
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">
                  Ballot Box Unified Address (Shielded Only — Blocks Transparent)
                </label>
                <input
                  type="text"
                  value={customBoxAddr}
                  onChange={(e) => setCustomBoxAddr(e.target.value)}
                  placeholder="Paste your Zingo / Unstoppable Unified Address (utest1... or u1...)"
                  className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 font-mono text-xs text-white focus:border-purple-400 focus:outline-none"
                />
              </div>

              {/* Read-Only Viewing Key with Spend-Key Leak Guard */}
              <div className="space-y-1">
                <label className="block text-[11px] text-slate-400">
                  Read-Only Viewing Key (`uviewtest1` / `uivktest1` — Blocks Spend Keys)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customViewingKey}
                    onChange={(e) => setCustomViewingKey(e.target.value)}
                    placeholder="uivktest1... or uviewtest1... (optional)"
                    className="flex-1 rounded-lg border border-zv-border bg-zv-bg px-3 py-2 font-mono text-xs text-cyan-200 focus:border-purple-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyBallotBoxSettings}
                    className="rounded-lg bg-gradient-to-r from-purple-600 to-fuchsia-600 px-3.5 py-2 text-xs font-bold text-white hover:from-purple-500 hover:to-fuchsia-500"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            {boxAddrError && (
              <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 p-2.5 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {boxAddrError}
              </p>
            )}
            {!boxAddrError && !vkCheck.valid && vkCheck.error && (
              <p className="flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 p-2.5 text-xs text-rose-200">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                {vkCheck.error}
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
        {/* Active Proposal Card */}
        {liveState && (
          <section className="rounded-2xl border border-purple-500/30 bg-zv-surface/95 p-5 shadow-neon">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 font-mono font-bold text-purple-200">
                    {liveState.bundle.proposal.id}
                  </span>
                  <span className="text-slate-400">
                    {liveState.bundle.proposal.organization}
                  </span>
                </div>
                <h2 className="text-lg font-extrabold text-white">
                  {displayTitle}
                </h2>
                <p className="text-xs leading-relaxed text-slate-300">
                  {displayDesc}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl border border-zv-border bg-zv-bg/90 px-3.5 py-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t.eligibleVotersLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-white">
                    {liveState.bundle.proposal.rosterSize}
                  </p>
                </div>
                <div className="rounded-xl border border-purple-500/30 bg-zv-bg/90 px-3.5 py-2.5">
                  <p className="text-[11px] text-slate-400">
                    {t.castBallotsLabel}
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-fuchsia-300">
                    {liveState.bundle.ballots.length} /{' '}
                    {liveState.bundle.proposal.rosterSize}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-2 border-t border-zv-border/70 pt-3 text-[11px] sm:grid-cols-2">
              <div className="flex items-center gap-2 overflow-hidden">
                <Fingerprint className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                <span className="shrink-0 text-slate-400">
                  {t.rosterRootLabel}:
                </span>
                <code className="truncate font-mono text-cyan-300">
                  {liveState.bundle.proposal.rosterMerkleRoot}
                </code>
              </div>
              <div className="flex items-center gap-2 overflow-hidden">
                <Lock className="h-3.5 w-3.5 shrink-0 text-purple-400" />
                <span className="shrink-0 text-slate-400">Rules Hash:</span>
                <code className="truncate font-mono text-purple-200">
                  {liveState.bundle.proposal.rulesHash}
                </code>
              </div>
            </div>
          </section>
        )}

        {/* TAB 1: Shielded Voting Booth */}
        {activeTab === 'vote' && liveState && (
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="space-y-4 rounded-2xl border border-zv-border bg-zv-surface p-5">
                <h3 className="flex items-center gap-2 text-sm font-bold text-white">
                  <KeyRound className="h-4 w-4 text-purple-400" />
                  {t.voterStationTitle}
                </h3>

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
                    className="w-full rounded-xl border border-zv-border bg-zv-bg px-3 py-2.5 font-mono text-xs text-white focus:border-purple-400 focus:outline-none"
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

                <div className="space-y-2">
                  <p className="text-xs font-medium text-slate-300">
                    {t.chooseOptionLabel}
                  </p>
                  {displayOptions.map((opt, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedOptionIdx(idx)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3.5 text-left text-xs transition ${
                        selectedOptionIdx === idx
                          ? 'border-purple-400 bg-purple-500/15 text-white shadow-[0_0_16px_rgba(168,85,247,0.2)]'
                          : 'border-zv-border bg-zv-bg/75 text-slate-300 hover:border-purple-500/50'
                      }`}
                    >
                      <span className="font-medium">
                        <strong className="mr-2 font-mono text-fuchsia-300">
                          #{idx + 1}
                        </strong>
                        {opt}
                      </span>
                      {selectedOptionIdx === idx && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-fuchsia-400" />
                      )}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={signing}
                  onClick={handleSignAndGenerateQr}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-3 text-xs font-extrabold text-white shadow-neon transition hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-50"
                >
                  <Lock className="h-4 w-4" />
                  {signing ? 'Signing ECDSA P-256...' : t.signAndSealBtn}
                </button>
              </div>

              {/* Manual Wallet Decrypted Memo + Optional On-Chain TxID Import */}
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
                  className="w-full rounded-xl border border-zv-border bg-zv-bg p-3 font-mono text-[11px] text-slate-100 placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
                />
                <input
                  type="text"
                  value={walletTxidInput}
                  onChange={(e) => setWalletTxidInput(e.target.value)}
                  placeholder="Optional 64-hex Zcash Testnet/Mainnet TxID (verified via live explorer)"
                  className="w-full rounded-xl border border-zv-border bg-zv-bg px-3 py-2 font-mono text-[11px] text-cyan-200 placeholder:text-slate-500 focus:border-purple-400 focus:outline-none"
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
                <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-purple-500/35 bg-zv-surface/65 p-8 text-center">
                  <div className="mb-3 rounded-2xl bg-purple-500/15 p-3.5 text-fuchsia-400 shadow-neon">
                    <Lock className="h-8 w-8" />
                  </div>
                  <p className="text-sm font-semibold text-white">
                    Client-Side ECDSA P-256 Ballot Signer Ready
                  </p>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-400">
                    Select an eligible credential and choice on the left to
                    produce an unforgeable ~227-byte Zcash shielded memo and
                    scannable ZIP-321 QR code.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: 10-Check Audit & Tamper Lab */}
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

      <CreateElectionModal
        open={showCreateModal}
        network={network}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateCustomElection}
      />
    </div>
  );
}
