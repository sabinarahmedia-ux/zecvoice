'use client';

import { useState } from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import {
  buildBallotBoxTestnetUA,
  buildSampleTestnetUivk,
  validateZcashAddress,
  type ZcashNetwork,
} from '@/lib/zcash/address';

interface CreateElectionModalProps {
  open: boolean;
  network: ZcashNetwork;
  onClose: () => void;
  onCreate: (params: {
    title: string;
    organization: string;
    description: string;
    options: string[];
    rosterSize: number;
    network: ZcashNetwork;
    ballotBoxAddress: string;
    viewingKeyReference?: string;
  }) => Promise<void>;
}

export function CreateElectionModal({
  open,
  network,
  onClose,
  onCreate,
}: CreateElectionModalProps) {
  const [organization, setOrganization] = useState('KBTU Student Council (Almaty)');
  const [title, setTitle] = useState('Allocate 2.4M ₸ Hackathon & Lab Equipment Fund');
  const [description, setDescription] = useState(
    'Anonymous shielded Zcash vote locked by a Merkle roster so students vote freely without pressure.'
  );
  const [opt1, setOpt1] = useState('GPU & AI Research Club Lab');
  const [opt2, setOpt2] = useState('Open-Source Privacy & Security Grants');
  const [opt3, setOpt3] = useState('24/7 Campus Study Lounge Upgrade');
  const [rosterSize, setRosterSize] = useState(8);
  const [boxAddress, setBoxAddress] = useState(() =>
    buildBallotBoxTestnetUA('ZECVOICE-CUSTOM-NEW')
  );
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const options = [opt1, opt2, opt3]
      .map((s) => s.trim())
      .filter(Boolean);
    if (!title.trim() || !organization.trim()) {
      setError('Enter both an organization and proposal title.');
      return;
    }
    if (options.length < 2) {
      setError('Provide at least 2 voting options.');
      return;
    }
    const addrCheck = validateZcashAddress(boxAddress, network);
    if (!addrCheck.valid || addrCheck.privacy !== 'shielded') {
      setError(
        addrCheck.error ||
          'Ballot box must be a valid shielded Unified (utest1/u1) or Sapling address.'
      );
      return;
    }

    setCreating(true);
    try {
      await onCreate({
        title,
        organization,
        description,
        options,
        rosterSize,
        network,
        ballotBoxAddress: addrCheck.address,
        viewingKeyReference:
          network === 'testnet'
            ? buildSampleTestnetUivk(`ZECVOICE-CUSTOM-${Date.now()}`)
            : undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create election.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create Custom Shielded Election"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-purple-500/40 bg-zv-surface p-6 shadow-neon-strong">
        <div className="mb-4 flex items-center justify-between border-b border-zv-border pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-fuchsia-400" />
            <h2 className="text-base font-bold text-white">
              Create Custom Shielded Election
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-zv-card hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-slate-400">Organization</label>
              <input
                type="text"
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-white focus:border-purple-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-slate-400">
                Eligible Roster Size (3–32)
              </label>
              <input
                type="number"
                min={3}
                max={32}
                value={rosterSize}
                onChange={(e) => setRosterSize(Number(e.target.value))}
                className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 font-mono text-white focus:border-purple-400 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-slate-400">Proposal Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-white focus:border-purple-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-slate-400">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-zv-border bg-zv-bg p-2.5 text-white focus:border-purple-400 focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-slate-400">
              Ballot Options (2–3 choices)
            </label>
            <input
              type="text"
              value={opt1}
              onChange={(e) => setOpt1(e.target.value)}
              placeholder="Option 1"
              className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-white focus:border-purple-400 focus:outline-none"
            />
            <input
              type="text"
              value={opt2}
              onChange={(e) => setOpt2(e.target.value)}
              placeholder="Option 2"
              className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-white focus:border-purple-400 focus:outline-none"
            />
            <input
              type="text"
              value={opt3}
              onChange={(e) => setOpt3(e.target.value)}
              placeholder="Option 3 (optional)"
              className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 text-white focus:border-purple-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-slate-400">
              Shielded Ballot Box Unified Address ({network.toUpperCase()})
            </label>
            <input
              type="text"
              value={boxAddress}
              onChange={(e) => setBoxAddress(e.target.value)}
              className="w-full rounded-lg border border-zv-border bg-zv-bg px-3 py-2 font-mono text-[11px] text-purple-200 focus:border-purple-400 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-500/15 p-2.5 text-rose-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={creating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 px-4 py-3 text-xs font-bold text-white shadow-neon transition hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {creating
              ? 'Generating ECDSA Keys & Merkle Root...'
              : 'Generate Roster Merkle Root & Launch Election'}
          </button>
        </form>
      </div>
    </div>
  );
}
