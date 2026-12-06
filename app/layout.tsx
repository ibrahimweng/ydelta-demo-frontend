import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: 'yDelta · Fixed rates for on-chain lending',
  description: 'yDelta adds fixed-rate Vaults on top of a lending market. Built on Project 0, on Solana.',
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
