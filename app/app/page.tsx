import type { Metadata } from 'next';
import { AppHome } from '@/components/app-home';

export const metadata: Metadata = {
  title: 'yDelta · Test the app',
  description: 'Lend and borrow at a fixed rate with a test wallet.',
};

export default function AppPage() {
  return <AppHome />;
}
