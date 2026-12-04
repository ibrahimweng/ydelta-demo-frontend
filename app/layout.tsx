import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/inter';
import './globals.css';

export const metadata: Metadata = {
  title: 'yDelta · Borrow and lend at a fixed rate',
  description: 'Fixed-rate loans on Solana. You know the rate and the due date before you start.',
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
