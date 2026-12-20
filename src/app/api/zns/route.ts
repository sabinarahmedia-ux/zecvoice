import { NextRequest, NextResponse } from 'next/server';
import { validateZcashAddress, type ZcashNetwork } from '@/lib/zcash/address';

export const dynamic = 'force-dynamic';

function normalizeName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/\.zec$/, '')
    .replace(/\.zcash\.me$/, '')
    .replace(/[^a-z0-9._-]/g, '');
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const rawName = searchParams.get('name') ?? '';
  const networkParam = searchParams.get('network');
  const expectedNetwork: ZcashNetwork | undefined =
    networkParam === 'mainnet' || networkParam === 'testnet'
      ? networkParam
      : undefined;

  const username = normalizeName(rawName);
  if (!username) {
    return NextResponse.json(
      { found: false, error: 'Enter a valid Zcash Name (e.g. zcashme or osi.zec).' },
      { status: 400 }
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const res = await fetch(
      `https://zcash.me/api/lookup/${encodeURIComponent(username)}`,
      {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      return NextResponse.json(
        {
          found: false,
          username,
          error:
            res.status === 404
              ? `No Zcash.me / ZNS profile found for "${username}".`
              : `Zcash.me API returned HTTP ${res.status}.`,
        },
        { status: res.status === 404 ? 404 : 502 }
      );
    }

    const json = (await res.json()) as Record<string, unknown>;
    const profile =
      (json.profile as Record<string, unknown> | undefined) ??
      (json.data as Record<string, unknown> | undefined) ??
      json;
    const address = [
      profile.address,
      profile.zcash_address,
      profile.zcashAddress,
      profile.unified_address,
      json.address,
    ].find((v): v is string => typeof v === 'string' && v.trim().length > 10);

    if (!address) {
      return NextResponse.json(
        { found: false, username, error: 'Profile found, but no Zcash address published.' },
        { status: 404 }
      );
    }

    const validation = validateZcashAddress(address, expectedNetwork);
    return NextResponse.json({
      found: true,
      username,
      displayName:
        (typeof profile.display_name === 'string' && profile.display_name) ||
        (typeof profile.name === 'string' && profile.name) ||
        username,
      verified: Boolean(profile.verified ?? profile.is_verified ?? false),
      address: address.trim(),
      validation,
      source: 'zcash.me',
    });
  } catch {
    return NextResponse.json(
      {
        found: false,
        username,
        error: 'Could not reach zcash.me API (offline or timeout). Paste a Unified Address directly.',
      },
      { status: 503 }
    );
  } finally {
    clearTimeout(timer);
  }
}
