'use client';

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AssetId, State } from '@/lib/sim/types.ts';
import { assetOf, deposit, lendable, takeFrom, vaultById } from '@/lib/sim/engine.ts';
import { TOURS } from '@/lib/tours';
import { YOU, myVaults, walletDollars } from '@/lib/views';
import { money, weekday } from '@/lib/format';
import { useStore } from './store';
import { useTour } from './tour';
import { Glyph } from './glyph';
import { MoveButtons } from './moves';
import { TimeSlider } from './time';
import { Coin, unit } from './ui';

/**
 * Test mode: everything that only exists because this is a test (the test
 * wallet and its top-ups, the test clock, market moves, sample borrowers and
 * lenders, walkthroughs, starting over) lives in this one modal, opened from
 * the "Test mode" pill in the top bar. The pages themselves stay the real app.
 * It opens on its own the first time, to explain the demo account.
 */

export type KitTab = 'start' | 'wallet' | 'clock' | 'market' | 'tours';

const SEEN = 'ydelta-kit-seen-v1';
const VISITS = 'ydelta-kit-visits-v1';
const SAMPLE_BORROWER = 'gus';
const SAMPLE_LENDERS = ['lena', 'sade'];

const TOP_UPS: { asset: AssetId; amounts: number[] }[] = [
  { asset: 'USDC', amounts: [1_000, 10_000] },
  { asset: 'SOL', amounts: [10, 50] },
  { asset: 'BTC', amounts: [0.05, 0.5] },
  { asset: 'JITOSOL', amounts: [10, 50] },
];

interface KitCtx {
  open: (tab?: KitTab) => void;
  close: () => void;
  isOpen: boolean;
  /** Whether the pill should still draw the eye. */
  pulse: boolean;
}

const Ctx = createContext<KitCtx | null>(null);
export const useKit = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useKit outside KitProvider');
  return c;
};

const read = (k: string) => {
  try {
    return window.localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k: string, v: string) => {
  try {
    window.localStorage.setItem(k, v);
  } catch {}
};

export function KitProvider({ children }: { children: React.ReactNode }) {
  const { preview } = useStore();
  const [tab, setTab] = useState<KitTab | null>(null);
  const [pulse, setPulse] = useState(false);

  useEffect(() => {
    const visits = Number(read(VISITS) ?? '0') + 1;
    write(VISITS, String(visits));
    setPulse(visits <= 3);
    if (!read(SEEN)) {
      write(SEEN, '1');
      setTab('start');
    }
  }, []);

  const open = useCallback((t: KitTab = 'start') => {
    setTab(t);
    setPulse(false);
  }, []);
  const close = useCallback(() => {
    setTab(null);
    preview(null);
  }, [preview]);

  return (
    <Ctx.Provider value={{ open, close, isOpen: tab !== null, pulse }}>
      {children}
      {tab && <Kit tab={tab} setTab={setTab} close={close} />}
    </Ctx.Provider>
  );
}

/** The pill in the top bar that opens Test mode, from any page. */
export function KitPill() {
  const { open, pulse } = useKit();
  return (
    <button type="button" className={`kit-pill${pulse ? ' kit-pulse' : ''}`} data-tour="kit-pill" onClick={() => open('start')} aria-label="Test mode: wallet, clock and market tools">
      <span className="kit-dot" aria-hidden />
      Test mode
    </button>
  );
}

const TABS: { id: KitTab; label: string; icon: Parameters<typeof Glyph>[0]['name'] }[] = [
  { id: 'start', label: 'Start', icon: 'sparkles' },
  { id: 'wallet', label: 'Wallet', icon: 'wallet' },
  { id: 'clock', label: 'Clock', icon: 'clock' },
  { id: 'market', label: 'Market', icon: 'trending-up' },
  { id: 'tours', label: 'Walkthroughs', icon: 'info' },
];

function Kit({ tab, setTab, close }: { tab: KitTab; setTab: (t: KitTab) => void; close: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  return (
    <div className="scrim kit-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div className="kit" role="dialog" aria-modal="true" aria-labelledby="kit-title">
        <div className="kit-head">
          <div>
            <p className="kit-kicker">
              <span className="kit-dot" aria-hidden /> Test mode
            </p>
            <h2 id="kit-title">This is a demo account</h2>
            <p className="muted">Nothing here is real money. These tools set up the test; the rest of the app works as the real one would.</p>
          </div>
          <button type="button" className="kit-x" aria-label="Close" onClick={close}>
            <Glyph name="x" size={18} />
          </button>
        </div>

        <div className="kit-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} data-tour={`kit-tab-${t.id}`} onClick={() => setTab(t.id)}>
              <Glyph name={t.icon} size={15} />
              {t.label}
            </button>
          ))}
        </div>

        <div className="kit-body">
          {tab === 'start' && <StartPane setTab={setTab} close={close} />}
          {tab === 'wallet' && <WalletPane close={close} />}
          {tab === 'clock' && <ClockPane close={close} />}
          {tab === 'market' && <MarketPane />}
          {tab === 'tours' && <ToursPane close={close} />}
        </div>
      </div>
    </div>
  );
}

function Balances({ s }: { s: State }) {
  const w = s.wallets[YOU] ?? {};
  return (
    <div className="kit-balances">
      {(['USDC', 'SOL', 'BTC', 'JITOSOL'] as AssetId[]).map((a) => (
        <div key={a} className="kit-bal">
          <Coin asset={a} size={22} />
          <div>
            <strong>{money(w[a] ?? 0, a)}</strong>
            <span className="muted small">{a === 'USDC' ? 'Dollar coin' : `${money((w[a] ?? 0) * s.prices[a], 'USDC', { cents: false })}`}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function StartPane({ setTab, close }: { setTab: (t: KitTab) => void; close: () => void }) {
  const { real: s } = useStore();
  const { start } = useTour();
  return (
    <div className="kit-pane">
      <section className="kit-section">
        <div className="kit-row-head">
          <h3>Your test wallet</h3>
          <button type="button" className="link small" onClick={() => setTab('wallet')}>
            Add funds
          </button>
        </div>
        <Balances s={s} />
        <p className="muted small">About {money(walletDollars(s), 'USDC', { cents: false })} in all. This is what you lend, borrow against and repay with.</p>
      </section>

      <div className="kit-pair">
        <section className="kit-section">
          <div className="kit-row-head">
            <h3>Test clock</h3>
            <button type="button" className="link small" onClick={() => setTab('clock')}>
              Move it
            </button>
          </div>
          <p className="kit-big">{weekday(s.now)}</p>
          <p className="muted small">Time only moves when you move it, so you can skip to a due date and see what happens.</p>
        </section>
        <section className="kit-section">
          <div className="kit-row-head">
            <h3>Market</h3>
            <button type="button" className="link small" onClick={() => setTab('market')}>
              Move prices
            </button>
          </div>
          <p className="kit-big">
            SOL {money(s.prices.SOL, 'USDC', { cents: false })} <span className="muted">· BTC {money(s.prices.BTC, 'USDC', { cents: false })}</span>
          </p>
          <p className="muted small">Change prices and rates to see how loans react.</p>
        </section>
      </div>

      <section className="kit-section kit-cta">
        <div>
          <h3>Want a quick walkthrough?</h3>
          <p className="muted small">Lend $1,000 of test money and skip ahead to see it earn. About a minute.</p>
        </div>
        <div className="kit-cta-btns">
          <button type="button" className="btn btn-ghost" onClick={close}>
            I’ll explore
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              close();
              start('lend');
            }}
          >
            Show me how
          </button>
        </div>
      </section>
      <p className="muted small kit-foot">You can open Test mode any time from the pill at the top.</p>
    </div>
  );
}

function WalletPane({ close }: { close: () => void }) {
  const { real: s, act, reset } = useStore();
  const [sure, setSure] = useState(false);
  const add = (asset: AssetId, n: number) =>
    act(
      (st) => ({ ok: true, state: { ...st, wallets: { ...st.wallets, [YOU]: { ...st.wallets[YOU], [asset]: (st.wallets[YOU]?.[asset] ?? 0) + n } } } }),
      { text: `Added ${money(n, asset)} of test money to your wallet.` },
    );
  return (
    <div className="kit-pane">
      <section className="kit-section">
        <h3>Add test funds</h3>
        <div className="kit-topups">
          {TOP_UPS.map(({ asset, amounts }) => (
            <div key={asset} className="kit-topup">
              <Coin asset={asset} size={22} />
              <div className="kit-topup-main">
                <strong>{money(s.wallets[YOU]?.[asset] ?? 0, asset)}</strong>
                <span className="muted small">{unit(asset)} in your wallet</span>
              </div>
              <div className="kit-topup-btns">
                {amounts.map((n) => (
                  <button key={n} type="button" className="chip-btn" onClick={() => add(asset, n)}>
                    +{money(n, asset, { cents: false })}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="kit-section kit-danger">
        <div>
          <h3>Start over</h3>
          <p className="muted small">Your wallet goes back to the start, and everything you lent and borrowed is cleared.</p>
        </div>
        {sure ? (
          <div className="kit-cta-btns">
            <button type="button" className="btn btn-ghost" onClick={() => setSure(false)}>
              Keep going
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                reset();
                close();
              }}
            >
              Yes, start over
            </button>
          </div>
        ) : (
          <button type="button" className="btn btn-ghost" onClick={() => setSure(true)}>
            Start over
          </button>
        )}
      </section>
    </div>
  );
}

function ClockPane({ close }: { close: () => void }) {
  return (
    <div className="kit-pane">
      <p className="muted small">Drag to look ahead: the figures roll to that day. Nothing changes until you press Go.</p>
      <TimeSlider onDone={close} />
    </div>
  );
}

function MarketPane() {
  const { real: s, act } = useStore();
  const vaults = myVaults(s);

  const bringBorrower = (id: string) =>
    act(
      (st) => {
        const v = vaultById(st, id);
        const coin = assetOf(st, v) as AssetId;
        const m = Object.keys(v.settings.markets)[0] as AssetId;
        const amt = lendable(v) * 0.5;
        if (amt * st.prices[coin] < st.fees.minLoan) return { ok: false, error: 'There isn’t enough waiting money in this Vault for a loan yet. Put more in first.' };
        const terms = v.settings.markets[m as keyof typeof v.settings.markets]!;
        const coll = (amt * st.prices[coin]) / st.prices[m] / (terms.maxLtv * 0.8);
        return takeFrom(st, id, m, SAMPLE_BORROWER, amt, coll);
      },
      { text: 'A sample borrower took a loan from your Vault, at your rate.' },
    );

  const bringLenders = (id: string) =>
    act(
      (st) => {
        const v = vaultById(st, id);
        let cur = st;
        for (const who of SAMPLE_LENDERS) {
          const r = deposit(cur, id, who, (25_000 + Math.round(Math.random() * 50_000)) / st.prices[assetOf(st, v) as AssetId]);
          if (!r.ok) return r;
          cur = r.state;
        }
        return { ok: true, state: cur };
      },
      { text: 'Two sample lenders put money into your Pool Vault.' },
    );

  return (
    <div className="kit-pane">
      <section className="kit-section" data-tour="keeper-work">
        <h3>Prices, rates and time</h3>
        <p className="muted small">Move the market and watch every screen react. Loans are checked again at the new prices.</p>
        <MoveButtons />
      </section>
      <section className="kit-section">
        <h3>Other people</h3>
        {vaults.length ? (
          <div className="kit-people">
            {vaults.map((v, i) => (
              <div key={v.vault.id} className="kit-person">
                <span>{v.vault.name}</span>
                <span className="kit-topup-btns">
                  <button type="button" className="chip-btn" data-tour={i === 0 ? 'vault-borrower' : undefined} onClick={() => bringBorrower(v.vault.id)}>
                    Bring in a borrower
                  </button>
                  {v.vault.kind === 'pool' && (
                    <button type="button" className="chip-btn" onClick={() => bringLenders(v.vault.id)}>
                      Bring in lenders
                    </button>
                  )}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">In the real app other people find your Vault on their own. Create a Vault in Pro, and you can bring in sample borrowers and lenders here.</p>
        )}
      </section>
    </div>
  );
}

function ToursPane({ close }: { close: () => void }) {
  const { start } = useTour();
  return (
    <div className="kit-pane">
      <div className="kit-tours">
        {TOURS.map((t) => (
          <button
            key={t.id}
            type="button"
            className="kit-tour"
            onClick={() => {
              close();
              start(t.id);
            }}
          >
            <span>
              <strong>{t.name}</strong>
              {t.pro && <span className="pill-tag">Pro</span>}
            </span>
            <span className="muted small">{t.blurb}</span>
            <Glyph name="arrow-right" size={15} />
          </button>
        ))}
      </div>
    </div>
  );
}
