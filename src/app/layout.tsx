import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ZecVoice — Coercion-Resistant Shielded Zcash Governance',
  description:
    'Cryptographically verifiable, coercion-resistant voting for Kazakhstan ОСИ, universities, and civic budgets using Zcash shielded memos, ECDSA P-256 ballots, Merkle rosters, and an 8-check public auditor.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-zv-gold/30 selection:text-zv-gold">
        {children}
      </body>
    </html>
  );
}
