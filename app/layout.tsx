import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

const TITLE = 'yDelta Demo | Fixed-rate lending on Solana';
const DESCRIPTION =
  'Borrow against SOL, BTC and other assets at a rate that stays the same until the loan ends. Or lend to a Vault and earn interest from those loans.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { title: TITLE, description: DESCRIPTION, siteName: 'yDelta', type: 'website' },
  twitter: { card: 'summary', title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: '#100f0f',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
