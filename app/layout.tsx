import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

const TITLE = 'yDelta Demo | Fixed-rate credit on Solana';
const DESCRIPTION =
  'Borrow against supported assets at a rate fixed for the loan term, or choose a lending Vault that fits your strategy. Unused capital can keep earning between loans.';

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
