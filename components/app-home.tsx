'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetId, Vault } from '@/lib/sim/types.ts';
import { assetOf } from '@/lib/sim/engine.ts';
import { TipsProvider } from './tips';
import { PRO_TABS, SIMPLE_TABS, isProTab, isTab, type Tab } from '@/lib/tabs';
import type { GlyphName } from '@/lib/glyphs';
import { deposits, myLoans, walletDollars } from '@/lib/views';
import { inDays, money, weekday } from '@/lib/format';
import { Brand } from './brand';
import { Borrow } from './borrow';
import { Lend, type LendIntent } from './lend';
import { Money } from './money';
import { MyVaults } from './my-vaults';
import { StoreProvider, useStore } from './store';
import { TourProvider } from './tour';
import { KitPill, KitProvider } from './test-kit';
import { Coin, Hint, ToastView } from './ui';
import { Glyph } from './glyph';
import { AllVaults } from './vaults';
import { AheadBar } from './time';

const MODE = 'ydelta-mode-v1';

/** The demo account's wallet address. The wallet is simulated: its balances are test money. */
const ADDRESS = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

const TAB_ICON: Record<Tab, GlyphName> = {
  lend: 'arrow-up-right',
  borrow: 'arrow-down-left',
  money: 'wallet',
  vaults: 'layers',
  mine: 'vault',
};

export function AppHome() {
  return (
    <StoreProvider>
      <Home />
    </StoreProvider>
  );
}

function Home() {
  const { state: s } = useStore();
  const [tab, setTabState] = useState<Tab>('lend');
  const [pro, setPro] = useState(false);
  const [intent, setIntent] = useState<(LendIntent & { n: number }) | undefined>();

  // The tab is in the address, so a link from the landing page opens on it, and Pro is remembered.
  useEffect(() => {
    let p = false;
    try {
      p = window.localStorage.getItem(MODE) === 'pro';
    } catch {}
    const t = new URLSearchParams(window.location.search).get('tab');
    if (isTab(t)) {
      setTabState(t);
      if (isProTab(t)) p = true;
    }
    setPro(p);
  }, []);

  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    if (isProTab(t)) setPro(true);
    try {
      window.history.replaceState(null, '', `/app?tab=${t}`);
    } catch {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const switchPro = (on: boolean) => {
    setPro(on);
    try {
      window.localStorage.setItem(MODE, on ? 'pro' : 'simple');
    } catch {}
    if (!on && isProTab(tab)) setTab('lend');
  };

  const lendInto = (v: Vault) => {
    setIntent({ asset: assetOf(s, v) as AssetId, termDays: v.termDays, vaultId: v.id, n: Date.now() });
    setTab('lend');
  };

  const count = deposits(s).length + myLoans(s).length;
  // Dashboard is always last, after the Vaults.
  const tabs = pro
    ? [...SIMPLE_TABS.filter((t) => t.id !== 'money'), ...PRO_TABS, ...SIMPLE_TABS.filter((t) => t.id === 'money')]
    : SIMPLE_TABS;

  return (
    <TourProvider setTab={setTab}>
      <KitProvider goTab={setTab} pro={pro}>
      <TipsProvider goTab={setTab} lendInto={lendInto} tab={tab}>
      <div className="app">
        <header className="topbar">
          <div className="topbar-in">
            <div className="topbar-left">
              <Brand />
              <KitPill />
            </div>
            <div className="topbar-right">
              <div className="mode" role="radiogroup" aria-label="Mode">
                <button type="button" role="radio" aria-checked={!pro} onClick={() => switchPro(false)}>
                  Simple
                </button>
                <button type="button" role="radio" aria-checked={pro} onClick={() => switchPro(true)}>
                  Pro
                </button>
              </div>
              <Hint tip="pro-mode" />
              <Wallet />
            </div>
          </div>
          <div className="subnav">
            <nav className="tabs" aria-label="App">
              {tabs.map((t) => (
                <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  <Glyph name={TAB_ICON[t.id]} size={16} />
                  {t.label}
                  {t.id === 'money' && count > 0 && <span className="tab-count">{count}</span>}
                </button>
              ))}
            </nav>
          </div>
          <AheadBar />
        </header>

        <main className="app-main">
          {tab === 'lend' && <Lend key={`${intent?.n ?? 0}-${pro}`} intent={intent} stepped={!pro} onDone={() => setTab('money')} />}
          {tab === 'borrow' && <Borrow key={String(pro)} stepped={!pro} onDone={() => setTab('money')} />}
          {tab === 'money' && <Money go={setTab} pro={pro} />}
          {tab === 'vaults' && <AllVaults onLend={lendInto} go={setTab} />}
          {tab === 'mine' && <MyVaults />}
        </main>
        <ToastView />
      </div>
      </TipsProvider>
      </KitProvider>
    </TourProvider>
  );
}

/** What the last action did to the wallet, for a moment, under the wallet itself. */
function WalletPing() {
  const { walletNote } = useStore();
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!walletNote) return;
    setShown(walletNote.id);
    const t = window.setTimeout(() => setShown(null), 5000);
    return () => window.clearTimeout(t);
  }, [walletNote]);
  if (!walletNote || shown !== walletNote.id) return null;
  return (
    <div className="ping" role="status" key={walletNote.id}>
      {walletNote.lines.map((l) => (
        <div key={l.asset} className="ping-row">
          <Coin asset={l.asset} size={16} />
          <span className={l.delta < 0 ? 'ping-out' : 'tone-pos'}>
            {l.delta < 0 ? '−' : '+'}
            {money(Math.abs(l.delta), l.asset)}
          </span>
          <span className="muted">{money(l.left, l.asset)} left</span>
        </div>
      ))}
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
      <button type="button" className="wallet-btn wallet-connected" aria-expanded={open} onClick={() => setOpen((x) => !x)} aria-label={`Demo wallet ${short(ADDRESS)}, ${money(walletDollars(s), 'USDC', { cents: false })} in simulated balances`}>
        <span className="wallet-addr">
          <span className="wallet-live" aria-hidden />
          {short(ADDRESS)}
        </span>
        <span className="wallet-bal">{money(walletDollars(s), 'USDC', { cents: false })}</span>
      </button>
      <WalletPing />
      {open && (
        <div className="wallet-menu">
          <div className="wallet-id">
            <span className="wallet-live" aria-hidden />
            <span>
              <strong>{short(ADDRESS)}</strong>
              <span className="muted small">Demo wallet · Simulated balances</span>
            </span>
          </div>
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
