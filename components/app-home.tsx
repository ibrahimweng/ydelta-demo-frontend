'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssetId, Vault } from '@/lib/sim/types.ts';
import { assetOf } from '@/lib/sim/engine.ts';
import { PRO_TABS, SIMPLE_TABS, isProTab, isTab, type Tab } from '@/lib/tabs';
import type { GlyphName } from '@/lib/glyphs';
import { deposits, myLoans, walletDollars } from '@/lib/views';
import { inDays, money, weekday } from '@/lib/format';
import { Brand } from './brand';
import { Borrow } from './borrow';
import { Keeper } from './keeper';
import { Lend, type LendIntent } from './lend';
import { Money } from './money';
import { Moves } from './moves';
import { MyVaults } from './my-vaults';
import { StoreProvider, useStore } from './store';
import { HelpMenu, TourOffer, TourProvider } from './tour';
import { Coin, ToastView } from './ui';
import { Glyph } from './glyph';
import { TimeSlider } from './time';
import { AllVaults } from './vaults';

const MODE = 'ydelta-mode-v1';

const TAB_ICON: Record<Tab, GlyphName> = {
  lend: 'arrow-up-right',
  borrow: 'arrow-down-left',
  money: 'wallet',
  vaults: 'layers',
  mine: 'vault',
  keeper: 'wrench',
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
  const tabs = pro ? [...SIMPLE_TABS, ...PRO_TABS] : SIMPLE_TABS;

  return (
    <TourProvider setTab={setTab}>
      <div className="app">
        <header className="topbar">
          <div className={`topbar-in${pro ? ' topbar-pro' : ''}`}>
            <div className="topbar-left">
              <Brand tag="Test mode" />
              <div className="mode" role="radiogroup" aria-label="Mode">
                <button type="button" role="radio" aria-checked={!pro} onClick={() => switchPro(false)}>
                  Simple
                </button>
                <button type="button" role="radio" aria-checked={pro} onClick={() => switchPro(true)}>
                  Pro
                </button>
              </div>
            </div>
            <nav className="tabs" aria-label="App">
              {tabs.map((t) => (
                <button key={t.id} type="button" className="tab" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  <Glyph name={TAB_ICON[t.id]} size={16} />
                  {t.label}
                  {t.id === 'money' && count > 0 && <span className="tab-count">{count}</span>}
                </button>
              ))}
            </nav>
            <div className="topbar-right">
              <Clock />
              {pro && <Moves />}
              <HelpMenu pro={pro} />
              <Wallet />
            </div>
          </div>
        </header>

        <Ahead />
        <main className="app-main">
          <TourOffer tab={tab} pro={pro} />
          {tab === 'lend' && <Lend key={intent?.n ?? 0} intent={intent} onDone={() => setTab('money')} />}
          {tab === 'borrow' && <Borrow onDone={() => setTab('money')} />}
          {tab === 'money' && <Money go={setTab} pro={pro} />}
          {tab === 'vaults' && <AllVaults onLend={lendInto} />}
          {tab === 'mine' && <MyVaults />}
          {tab === 'keeper' && <Keeper />}
        </main>
        <ToastView />
      </div>
    </TourProvider>
  );
}

/** The date in the top bar: the test clock, opened from anywhere. */
function Clock() {
  const { real, previewAt } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="wallet" ref={box}>
      <button type="button" className={`clock-btn${previewAt ? ' clock-ahead' : ''}`} aria-expanded={open} onClick={() => setOpen((x) => !x)} data-tour="clock">
        <Glyph name="clock" size={16} />
        <span className="clock-date">{weekday(previewAt ?? real.now)}</span>
      </button>
      {open && (
        <div className="wallet-menu clock-menu">
          <TimeSlider compact />
        </div>
      )}
    </div>
  );
}

/** While you look ahead, a slim bar says so on every screen, with the way back and the way forward. */
function Ahead() {
  const { real, previewAt, preview, commit } = useStore();
  if (!previewAt) return null;
  return (
    <div className="ahead" role="status">
      <Glyph name="fast-forward" size={16} />
      <span>
        Looking ahead to <strong>{weekday(previewAt)}</strong> <span className="muted">({inDays(previewAt, real.now)})</span>
      </span>
      <span className="ahead-grow" />
      <button type="button" className="link" onClick={() => preview(null)}>
        Back to today
      </button>
      <button type="button" className="btn btn-primary btn-sm" onClick={() => commit()}>
        Go to {weekday(previewAt)}
      </button>
    </div>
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
      <button type="button" className="wallet-btn" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <Glyph name="wallet" size={16} />
        {money(walletDollars(s), 'USDC', { cents: false })}
      </button>
      <WalletPing />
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
