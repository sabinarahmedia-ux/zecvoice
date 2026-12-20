import { NextRequest, NextResponse } from 'next/server';
import { isValidTxid, type ZcashNetwork } from '@/lib/zcash/address';

export const dynamic = 'force-dynamic';

async function fetchJson(url: string, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Live read-only Zcash on-chain transaction lookup.
 * Confirms tx existence and block height on public explorers while remembering
 * that shielded memos and amounts remain encrypted on-chain.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const txid = (searchParams.get('txid') ?? '').trim().toLowerCase();
  const network: ZcashNetwork =
    searchParams.get('network') === 'mainnet' ? 'mainnet' : 'testnet';

  if (!isValidTxid(txid)) {
    return NextResponse.json(
      { validFormat: false, error: 'TxID must be a 64-character hexadecimal string.' },
      { status: 400 }
    );
  }

  const explorerUrl =
    network === 'mainnet'
      ? `https://mainnet.zcashexplorer.app/transactions/${txid}`
      : `https://testnet.zcashexplorer.app/transactions/${txid}`;

  // Try public CipherScan / Blockchair read-only APIs
  if (network === 'testnet') {
    const cs = await fetchJson(
      `https://testnet.cipherscan.app/api/tx/${encodeURIComponent(txid)}`
    );
    if (cs && (cs.txid || cs.hash || cs.blockHeight || cs.height)) {
      return NextResponse.json({
        validFormat: true,
        foundOnChain: true,
        network,
        txid,
        blockHeight: cs.blockHeight ?? cs.height ?? null,
        confirmations: cs.confirmations ?? null,
        explorerUrl,
        source: 'cipherscan-testnet',
        note: 'Confirmed on Zcash Testnet. Shielded memo & amount remain encrypted on-chain and are verified locally using the ballot box viewing key.',
      });
    }
  } else {
    const bc = await fetchJson(
      `https://api.blockchair.com/zcash/dashboards/transaction/${encodeURIComponent(txid)}`
    );
    const txData = bc?.data?.[txid]?.transaction;
    if (txData) {
      return NextResponse.json({
        validFormat: true,
        foundOnChain: true,
        network,
        txid,
        blockHeight: txData.block_id ?? null,
        confirmations: null,
        explorerUrl,
        source: 'blockchair-mainnet',
        note: 'Confirmed on Zcash Mainnet. Shielded memo & amount remain encrypted on-chain.',
      });
    }
  }

  return NextResponse.json({
    validFormat: true,
    foundOnChain: false,
    network,
    txid,
    explorerUrl,
    source: 'format-verified',
    note: 'Valid 64-hex Zcash TxID format. Live explorer lookup did not return a confirmed block (unconfirmed, offline, or explorer rate-limited).',
  });
}
