import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

const TITLE = 'yDelta Demo | Fixed credit on Solana';
const DESCRIPTION =
  'Borrowers get a rate that stays the same until the loan ends. Lenders earn the interest. Lending markets can offer both to the people they already serve.';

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
