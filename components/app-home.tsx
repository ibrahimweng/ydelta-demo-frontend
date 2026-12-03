'use client';

import { useEffect, useRef, useState } from 'react';
import type { AssetId } from '@/lib/sim/types.ts';
import { deposits, myLoans, walletDollars } from '@/lib/views';
import { money, weekday } from '@/lib/format';
import { Brand } from './brand';
import { Borrow } from './borrow';
import { Lend } from './lend';
import { Money } from './money';
import { StoreProvider, useStore } from './store';
import { Coin, ToastView } from './ui';

type Tab = 'lend' | 'borrow' | 'money';
const TABS: { id: Tab; label: string }[] = [
  { id: 'lend', label: 'Lend' },
  { id: 'borrow', label: 'Borrow' },
  { id: 'money', label: 'Your money' },
];

export function AppHome() {
  return (
    <StoreProvider>
      <Home />
    </StoreProvider>
  );
}

function Home() {
  const { state: s } = useStore();
  const [tab, setTab] = useState<Tab>('lend');

  // The tab is in the address, so a link from the landing page opens on it.
  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'lend' || t === 'borrow' || t === 'money') setTab(t);
  }, []);
  const go = (t: Tab) => {
    setTab(t);
    try {
      window.history.replaceState(null, '', `/app?tab=${t}`);
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const count = deposits(s).length + myLoans(s).length;

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-in">
          <Brand tag="Test mode" />
          <nav className="tabs" aria-label="App">
            {TABS.map((t) => (
              <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
                {t.label}
                {t.id === 'money' && count > 0 && <span className="tab-count">{count}</span>}
              </button>
            ))}
          </nav>
          <div className="topbar-right">
            <span className="today" title="The test runs on its own clock. Skip ahead from Your money.">
              {weekday(s.now)}
            </span>
            <Wallet />
          </div>
        </div>
      </header>

      <main className="app-main">
        {tab === 'lend' && <Lend onDone={() => go('money')} />}
        {tab === 'borrow' && <Borrow onDone={() => go('money')} />}
        {tab === 'money' && <Money go={go} />}
      </main>
      <ToastView />
    </div>
  );
}

function Wallet() {
  const { state: s } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const w = s.wallets.you ?? {};
  return (
    <div className="wallet" ref={box}>
      <button type="button" className="wallet-btn" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <span className="wallet-dot" aria-hidden />
        {money(walletDollars(s), 'USDC', { cents: false })}
      </button>
      {open && (
        <div className="wallet-menu">
          <p className="muted small">Test wallet. Not real money.</p>
          {(Object.keys(w) as AssetId[]).map((a) => (
            <div key={a} className="wallet-row">
              <Coin asset={a} size={18} />
              <span>{money(w[a] ?? 0, a)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
