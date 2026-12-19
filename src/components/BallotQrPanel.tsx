'use client';

import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Lock,
  Send,
} from 'lucide-react';
import { MAX_MEMO_BYTES } from '@/lib/zcash/zip321';

interface BallotQrPanelProps {
  uri: string;
  memo: string;
  memoBytes: number;
  nullifier: string;
  optionLabel: string;
  voterLabel: string;
  title: string;
  ingestBtnLabel: string;
  onIngestToTally: () => void;
  ingestResult: { ok: boolean; message: string } | null;
}

export function BallotQrPanel({
  uri,
  memo,
  memoBytes,
  nullifier,
  optionLabel,
  voterLabel,
  title,
  ingestBtnLabel,
  onIngestToTally,
  ingestResult,
}: BallotQrPanelProps) {
  const [qrUrl, setQrUrl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(uri, {
      errorCorrectionLevel: 'L',
      margin: 2,
      width: 240,
      color: { dark: '#090C12', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [uri]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const pct = Math.min(100, Math.round((memoBytes / MAX_MEMO_BYTES) * 100));

  return (
    <div className="space-y-4 rounded-2xl border border-zv-gold/40 bg-zv-surface p-5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <Lock className="h-4 w-4 text-zv-gold" />
            {title}
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Signed locally by <span className="text-slate-200">{voterLabel}</span>{' '}
            → <span className="text-zv-gold">{optionLabel}</span>
          </p>
        </div>
        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
          {memoBytes} / {MAX_MEMO_BYTES} B ({pct}%)
        </span>
      </div>

      <div className="flex flex-col items-center rounded-xl border border-zv-border bg-zv-bg/80 p-4">
        {qrUrl ? (
          <div className="rounded-xl bg-white p-2.5 shadow-lg shadow-black/40">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={qrUrl}
              alt="ZIP-321 Shielded Ballot QR Code"
              className="h-52 w-52"
            />
          </div>
        ) : (
          <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
            Generating QR...
          </div>
        )}

        <p className="mt-2.5 text-center text-[11px] text-slate-400">
          Scan with Unstoppable, Zingo, or Zodl (Testnet/Mainnet) to anchor this
          encrypted ballot on Zcash.
        </p>

        <div className="mt-3 flex w-full gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-zv-border bg-zv-card px-3 py-2 text-xs font-medium text-slate-200 hover:border-zv-gold/60"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                Copied URI
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy ZIP-321
              </>
            )}
          </button>
          <a
            href={uri}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zv-gold px-3 py-2 text-xs font-semibold text-zv-bg hover:bg-zv-amber"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Wallet
          </a>
        </div>
      </div>

      <div className="space-y-2 rounded-xl border border-zv-border bg-zv-bg/70 p-3 text-xs">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>Deterministic Proposal Nullifier</span>
          <code className="font-mono text-sky-300">{nullifier}</code>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zv-surface">
          <div
            className="h-full rounded-full bg-emerald-400"
            style={{ width: `${pct}%` }}
          />
        </div>
        <details>
          <summary className="cursor-pointer text-[11px] text-slate-400 hover:text-slate-200">
            Inspect raw ZV1 ECDSA-signed shielded memo ({memoBytes} B)
          </summary>
          <code className="mt-1.5 block break-all rounded bg-zv-surface p-2 font-mono text-[10px] text-emerald-300">
            {memo}
          </code>
        </details>
      </div>

      <button
        type="button"
        onClick={onIngestToTally}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-zv-bg transition hover:bg-emerald-400"
      >
        <Send className="h-3.5 w-3.5" />
        {ingestBtnLabel}
      </button>

      {ingestResult && (
        <div
          className={`flex items-start gap-2 rounded-xl p-3 text-xs ${
            ingestResult.ok
              ? 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : 'border border-rose-500/40 bg-rose-500/10 text-rose-200'
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{ingestResult.message}</span>
        </div>
      )}
    </div>
  );
}
