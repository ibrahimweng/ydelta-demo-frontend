'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AssetId, Result, State } from '@/lib/sim/types.ts';
import { advanceTo, assetOf, deposit, keeperActions, lendable, takeFrom, vaultById } from '@/lib/sim/engine.ts';
import { TOURS } from '@/lib/tours';
import type { Tab } from '@/lib/tabs';
import { YOU, deposits, myLoans, myVaults, walletDollars } from '@/lib/views';
import { day, inDays, money, moment, weekday } from '@/lib/format';
import { useStore } from './store';
import { useTour } from './tour';
import { Glyph } from './glyph';
import { MoveButtons, type MoveAction } from './moves';
import { TimeSlider } from './time';
import { Coin, unit } from './ui';

/**
 * Test mode: everything that only exists because this is a test lives in this
 * one modal, opened from the "Test mode" pill next to the logo. The pages stay
 * the real app.
 *
 * - It opens on every page load, to set the scene: what is in the demo
 *   wallet, what is lent and owed, and the test date. It can be closed.
 * - It grows out of the pill and shrinks back into it, so people learn where
 *   it lives.
 * - Nothing closes on its own, and every action has a confirm step, then a
 *   short summary of what changed and what to do next.
 */

export type KitTab = 'start' | 'wallet' | 'clock' | 'market' | 'tours';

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

/** A step waiting for a yes, then what changed. */
interface Ask {
  title: string;
  lines: string[];
  confirm: string;
  run: (s: State) => Result;
  /** Writes the summary once it has run, from the state before and after. */
  summary: (before: State, after: State) => Outcome;
}

interface Outcome {
  title: string;
  lines: string[];
  /** Where to go next in the app, if there's an obvious next step. */
  next?: { label: string; tab: Tab };
}

export function KitProvider({ children, goTab }: { children: React.ReactNode; goTab: (t: Tab) => void }) {
  const { preview } = useStore();
  const [tab, setTab] = useState<KitTab | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pulse, setPulse] = useState(false);

  // Every page load: a fresh look at the demo account.
  useEffect(() => {
    const visits = Number(read(VISITS) ?? '0') + 1;
    write(VISITS, String(visits));
    setPulse(visits <= 3);
    setTab('start');
  }, []);

  const open = useCallback((t: KitTab = 'start') => {
    setLeaving(false);
    setTab(t);
    setPulse(false);
  }, []);
  const close = useCallback(() => setLeaving(true), []);
  const gone = useCallback(() => {
    setTab(null);
    setLeaving(false);
    preview(null);
  }, [preview]);

  return (
    <Ctx.Provider value={{ open, close, isOpen: tab !== null, pulse }}>
      {children}
      {tab && <Kit tab={tab} setTab={setTab} close={close} leaving={leaving} onGone={gone} goTab={goTab} />}
    </Ctx.Provider>
  );
}

/** The pill next to the logo that opens Test mode, on every page. */
export function KitPill() {
  const { open, pulse, isOpen } = useKit();
  return (
    <button
      type="button"
      className={`kit-pill${pulse ? ' kit-pulse' : ''}${isOpen ? ' kit-pill-on' : ''}`}
      data-tour="kit-pill"
      onClick={() => open('start')}
      aria-label="Test mode: your demo account, the test clock and market tools"
    >
      <span className="kit-dot" aria-hidden />
      Test mode
    </button>
  );
}

const TABS: { id: KitTab; label: string; icon: Parameters<typeof Glyph>[0]['name'] }[] = [
  { id: 'start', label: 'Overview', icon: 'sparkles' },
  { id: 'wallet', label: 'Wallet', icon: 'wallet' },
  { id: 'clock', label: 'Clock', icon: 'clock' },
  { id: 'market', label: 'Market', icon: 'trending-up' },
  { id: 'tours', label: 'Walkthroughs', icon: 'info' },
];

/** The modal grows out of the pill and shrinks back into it. */
function usePillMotion(box: React.RefObject<HTMLDivElement>, scrim: React.RefObject<HTMLDivElement>, leaving: boolean, onGone: () => void) {
  const from = () => {
    const el = box.current;
    const pill = document.querySelector('[data-tour="kit-pill"]');
    if (!el || !pill) return 'translate(0, -24px) scale(0.92)';
    const a = el.getBoundingClientRect();
    const b = pill.getBoundingClientRect();
    const dx = b.left + b.width / 2 - (a.left + a.width / 2);
    const dy = b.top + b.height / 2 - (a.top + a.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${Math.max(0.05, b.width / a.width)})`;
  };
  const still = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useLayoutEffect(() => {
    if (still) return;
    box.current?.animate([{ transform: from(), opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    scrim.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!leaving) return;
    if (still || !box.current) {
      onGone();
      return;
    }
    const a = box.current.animate([{ transform: 'none', opacity: 1 }, { transform: from(), opacity: 0 }], { duration: 340, easing: 'cubic-bezier(0.5, 0, 0.75, 0)', fill: 'forwards' });
    scrim.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: 'ease-in', fill: 'forwards' });
    a.onfinish = onGone;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
}

function Kit({ tab, setTab, close, leaving, onGone, goTab }: { tab: KitTab; setTab: (t: KitTab) => void; close: () => void; leaving: boolean; onGone: () => void; goTab: (t: Tab) => void }) {
  const { real, act } = useStore();
  const box = useRef<HTMLDivElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  usePillMotion(box, scrim, leaving, onGone);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const pick = (t: KitTab) => {
    setAsk(null);
    setOutcome(null);
    setTab(t);
  };

  const confirm = () => {
    if (!ask) return;
    const before = real;
    let after: State | null = null;
    const ok = act((st) => {
      const r = ask.run(st);
      if (r.ok) after = r.state;
      return r;
    });
    if (ok && after) {
      setOutcome(ask.summary(before, after));
      setAsk(null);
    }
  };

  return (
    <div ref={scrim} className="scrim kit-scrim" onMouseDown={(e) => e.target === e.currentTarget && close()}>
      <div ref={box} className="kit" role="dialog" aria-modal="true" aria-labelledby="kit-title">
        <div className="kit-head">
          <div>
            <p className="kit-kicker">
              <span className="kit-dot" aria-hidden /> Test mode
            </p>
            <h2 id="kit-title">You’re testing yDelta</h2>
            <p className="muted">This is a demo account with test money. The app works as the real one would; these tools set up the test.</p>
          </div>
          <button type="button" className="kit-x" aria-label="Close" onClick={close}>
            <Glyph name="x" size={18} />
          </button>
        </div>

        <div className="kit-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id && !ask && !outcome} data-tour={`kit-tab-${t.id}`} onClick={() => pick(t.id)}>
              <Glyph name={t.icon} size={15} />
              {t.label}
            </button>
          ))}
        </div>

        <div className="kit-body">
          {ask ? (
            <AskView ask={ask} onBack={() => setAsk(null)} onConfirm={confirm} />
          ) : outcome ? (
            <OutcomeView
              outcome={outcome}
              onMore={() => setOutcome(null)}
              onGo={(t) => {
                close();
                goTab(t);
              }}
              onBack={close}
            />
          ) : (
            <>
              {tab === 'start' && <StartPane setTab={pick} close={close} />}
              {tab === 'wallet' && <WalletPane onAsk={setAsk} close={close} />}
              {tab === 'clock' && <ClockPane onAsk={setAsk} />}
              {tab === 'market' && <MarketPane onAsk={setAsk} />}
              {tab === 'tours' && <ToursPane close={close} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AskView({ ask, onBack, onConfirm }: { ask: Ask; onBack: () => void; onConfirm: () => void }) {
  return (
    <div className="kit-pane kit-ask" data-tour="kit-ask">
      <section className="kit-section">
        <h3 className="kit-ask-title">{ask.title}</h3>
        {ask.lines.map((l) => (
          <p key={l} className="kit-line">
            {l}
          </p>
        ))}
      </section>
      <div className="kit-cta-btns kit-ask-btns">
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Back
        </button>
        <button type="button" className="btn btn-primary" data-tour="kit-confirm" onClick={onConfirm}>
          {ask.confirm}
        </button>
      </div>
    </div>
  );
}

function OutcomeView({ outcome, onMore, onGo, onBack }: { outcome: Outcome; onMore: () => void; onGo: (t: Tab) => void; onBack: () => void }) {
  return (
    <div className="kit-pane kit-outcome" data-tour="kit-outcome">
      <section className="kit-section">
        <p className="kit-done">
          <span className="kit-done-mark">
            <Glyph name="check" size={14} />
          </span>
          Done
        </p>
        <h3 className="kit-ask-title">{outcome.title}</h3>
        {outcome.lines.map((l) => (
          <p key={l} className="kit-line">
            {l}
          </p>
        ))}
      </section>
      <div className="kit-cta-btns kit-ask-btns">
        <button type="button" className="btn btn-ghost" onClick={onMore}>
          More test tools
        </button>
        {outcome.next ? (
          <button type="button" className="btn btn-primary" data-tour="kit-back" onClick={() => onGo(outcome.next!.tab)}>
            {outcome.next.label}
          </button>
        ) : (
          <button type="button" className="btn btn-primary" data-tour="kit-back" onClick={onBack}>
            Back to the app
          </button>
        )}
      </div>
    </div>
  );
}

const usd = (n: number) => money(n, 'USDC', { cents: false });

/** What is lent, waiting and owed, in dollars. */
function picture(s: State) {
  const deps = deposits(s);
  const loans = myLoans(s);
  return {
    lent: deps.reduce((a, d) => a + d.value * s.prices[d.asset], 0),
    ready: deps.reduce((a, d) => a + d.ready * s.prices[d.asset], 0),
    owed: loans.reduce((a, l) => a + l.owed * s.prices[l.asset], 0),
    deps,
    loans,
  };
}

/** After time moves: what changed for you, and what to do now. */
function timeSummary(before: State, after: State): Outcome {
  const a = picture(before);
  const b = picture(after);
  const lines: string[] = [];
  let next: Outcome['next'];
  const earned = b.lent + b.ready - (a.lent + a.ready);
  if (a.deps.length && Math.abs(earned) >= 0.01) lines.push(`Your lending earned ${money(Math.max(0, earned), 'USDC')}. It's now worth ${money(b.lent + b.ready, 'USDC')}.`);
  if (b.ready > 0.01) {
    lines.push(`${money(b.ready, 'USDC')} is ready to take out. Move it to your wallet from the Dashboard.`);
    next = { label: 'Take it out', tab: 'money' };
  }
  const closed = a.loans.filter((l) => !b.loans.some((x) => x.loan.id === l.loan.id));
  for (const l of closed) lines.push(`Your ${money(l.owed, l.asset)} loan wasn't repaid in time. Some of the ${unit(l.loan.market)} you put up was sold to repay it, and the rest went back to your wallet.`);
  for (const l of b.loans) {
    if (l.overdue) {
      lines.push(`Your loan is due now: repay ${money(l.owed, l.asset)} by ${moment(l.lastDay)}, or what you put up is sold.`);
      next = { label: 'Repay it', tab: 'money' };
    } else if (l.loan.due - after.now <= 3 * 86_400_000) {
      lines.push(`Your loan is due ${inDays(l.loan.due, after.now)}: ${money(l.owed, l.asset)} by ${weekday(l.loan.due)}.`);
      next = next ?? { label: 'See your loan', tab: 'money' };
    }
  }
  if (b.loans.length && b.owed - a.owed > 0.01 && !closed.length) lines.push(`You now owe ${money(b.owed, 'USDC')}, ${money(b.owed - a.owed, 'USDC')} more in interest.`);
  if (!lines.length) lines.push('Nothing of yours changed. Lend or borrow first, then move the clock to watch it work.');
  return { title: `It's now ${weekday(after.now)}`, lines, next };
}

/** After a market move: what it did to your loans. */
function marketSummary(a: MoveAction, before: State, after: State): Outcome {
  if (a.kind === 'time') return timeSummary(before, after);
  const lines: string[] = [];
  let next: Outcome['next'];
  if (a.kind === 'rates') {
    lines.push('New quotes in every Vault moved with Project 0. Loans already open kept their rate.');
    return { title: 'Project 0 rates moved', lines };
  }
  const m = a.market!;
  lines.push(`${unit(m)} is now ${money(after.prices[m], 'USDC')}.`);
  const was = myLoans(before).filter((l) => l.loan.market === m);
  for (const l of was) {
    const now = myLoans(after).find((x) => x.loan.id === l.loan.id);
    if (!now) lines.push(`Your loan against ${unit(m)} went past its limit. Some of what you put up was sold to repay it.`);
    else if (now.loan.collateral < l.loan.collateral - 1e-9) lines.push(`Your loan went past its limit, so some of your ${unit(m)} was sold. You now owe ${money(now.owed, now.asset)}.`);
    else {
      lines.push(`Your loan is now ${Math.round(now.ltv * 100)}% of what you put up. It's sold at ${Math.round(now.loan.liqLtv * 100)}%.`);
      if (now.ltv / now.loan.liqLtv > 0.85) next = { label: 'See your loan', tab: 'money' };
    }
  }
  const jobs = keeperActions(after).length;
  if (jobs) {
    lines.push(`${jobs} keeper ${jobs === 1 ? 'job is' : 'jobs are'} waiting.`);
    next = next ?? { label: 'Open Keeper', tab: 'keeper' };
  }
  if (!was.length && !jobs) lines.push(`You have no loans against ${unit(m)}, so nothing of yours changed.`);
  return { title: `${unit(m)} moved`, lines, next };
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
            <span className="muted small">{a === 'USDC' ? 'Dollar coin' : usd((w[a] ?? 0) * s.prices[a])}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function StartPane({ setTab, close }: { setTab: (t: KitTab) => void; close: () => void }) {
  const { real: s } = useStore();
  const { start } = useTour();
  const p = picture(s);
  const nextLoan = p.loans[0];
  return (
    <div className="kit-pane">
      <section className="kit-section">
        <div className="kit-row-head">
          <h3>In your wallet</h3>
          <button type="button" className="link small" onClick={() => setTab('wallet')}>
            Add funds
          </button>
        </div>
        <Balances s={s} />
        <p className="muted small">About {usd(walletDollars(s))} to lend, or to put up when you borrow.</p>
      </section>

      <section className="kit-section">
        <h3>Where things stand</h3>
        <div className="kit-facts">
          <div>
            <span className="muted small">Test date</span>
            <strong>{weekday(s.now)}</strong>
          </div>
          <div>
            <span className="muted small">Lent out</span>
            <strong>{p.lent > 0.01 ? usd(p.lent) : 'Nothing yet'}</strong>
          </div>
          <div>
            <span className="muted small">Ready to take out</span>
            <strong>{p.ready > 0.01 ? usd(p.ready) : 'Nothing yet'}</strong>
          </div>
          <div>
            <span className="muted small">You owe</span>
            <strong>{nextLoan ? `${usd(p.owed)} by ${day(nextLoan.loan.due)}` : 'Nothing'}</strong>
          </div>
        </div>
        <p className="muted small">
          You can lend any coin in your wallet, or borrow against it. Time only moves when you move it,{' '}
          <button type="button" className="link small" onClick={() => setTab('clock')}>
            from the Clock
          </button>
          .
        </p>
      </section>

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
      <p className="muted small kit-foot">This opens each time you come in. Find it again any time from Test mode, next to the logo.</p>
    </div>
  );
}

function WalletPane({ onAsk, close }: { onAsk: (a: Ask) => void; close: () => void }) {
  const { real: s, reset } = useStore();
  const [sure, setSure] = useState(false);
  const add = (asset: AssetId, n: number) => {
    const had = s.wallets[YOU]?.[asset] ?? 0;
    onAsk({
      title: `Add ${money(n, asset)} to your test wallet?`,
      lines: [`You have ${money(had, asset)} now. You'll have ${money(had + n, asset)}.`, 'It is test money: use it to lend, to put up when you borrow, or to repay.'],
      confirm: `Add ${money(n, asset)}`,
      run: (st) => ({ ok: true, state: { ...st, wallets: { ...st.wallets, [YOU]: { ...st.wallets[YOU], [asset]: (st.wallets[YOU]?.[asset] ?? 0) + n } } } }),
      summary: (_b, a) => ({
        title: `You now have ${money(a.wallets[YOU]?.[asset] ?? 0, asset)}`,
        lines: [`Added ${money(n, asset)} of test money. Your wallet is worth about ${usd(walletDollars(a))} in all.`],
        next: { label: asset === 'USDC' ? 'Lend it' : 'Borrow against it', tab: asset === 'USDC' ? 'lend' : 'borrow' },
      }),
    });
  };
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

function ClockPane({ onAsk }: { onAsk: (a: Ask) => void }) {
  const { real: s, preview } = useStore();
  return (
    <div className="kit-pane">
      <p className="muted small">Drag to look ahead: the figures roll to that day. Nothing changes until you press Go and confirm.</p>
      <TimeSlider
        onGo={(t) => {
          const days = Math.round((t - s.now) / 86_400_000);
          preview(null);
          onAsk({
            title: `Move the test clock to ${weekday(t)}?`,
            lines: [`That's ${days === 1 ? '1 day' : `${days} days`} ahead. Interest builds, rounds end and loans come due along the way.`, 'You can’t move the clock back, but you can start over from Wallet.'],
            confirm: `Go to ${day(t)}`,
            run: (st) => advanceTo(st, t),
            summary: timeSummary,
          });
        }}
      />
    </div>
  );
}

function MarketPane({ onAsk }: { onAsk: (a: Ask) => void }) {
  const { real: s } = useStore();
  const vaults = myVaults(s);

  const borrower = (id: string, name: string): Ask => ({
    title: `Bring a sample borrower to ${name}?`,
    lines: ['They take half of what your Vault can lend, at your rate, against the first coin your Vault accepts.'],
    confirm: 'Bring them in',
    run: (st) => {
      const v = vaultById(st, id);
      const coin = assetOf(st, v) as AssetId;
      const m = Object.keys(v.settings.markets)[0] as AssetId;
      const amt = lendable(v) * 0.5;
      if (amt * st.prices[coin] < st.fees.minLoan) return { ok: false, error: 'There isn’t enough waiting money in this Vault for a loan yet. Put more in first.' };
      const terms = v.settings.markets[m as keyof typeof v.settings.markets]!;
      const coll = (amt * st.prices[coin]) / st.prices[m] / (terms.maxLtv * 0.8);
      return takeFrom(st, id, m, SAMPLE_BORROWER, amt, coll);
    },
    summary: (_b, a) => {
      const v = myVaults(a).find((x) => x.vault.id === id);
      return {
        title: 'A borrower took a loan from your Vault',
        lines: [v ? `${name} is now ${Math.round(v.lent * 100)}% lent out, earning your rate until ${day(v.vault.maturity)}.` : 'Your Vault is earning your rate.'],
        next: { label: 'See your Vault', tab: 'mine' },
      };
    },
  });

  const lenders = (id: string, name: string): Ask => ({
    title: `Bring two sample lenders to ${name}?`,
    lines: ['They put money into your Pool Vault, so it has more to lend. You earn your fee on what it makes.'],
    confirm: 'Bring them in',
    run: (st) => {
      const v = vaultById(st, id);
      let cur = st;
      for (const who of SAMPLE_LENDERS) {
        const r = deposit(cur, id, who, (25_000 + Math.round(Math.random() * 50_000)) / st.prices[assetOf(st, v) as AssetId]);
        if (!r.ok) return r;
        cur = r.state;
      }
      return { ok: true, state: cur };
    },
    summary: (_b, a) => {
      const v = myVaults(a).find((x) => x.vault.id === id);
      return {
        title: 'Two lenders joined your Vault',
        lines: [v ? `${name} now has ${v.lenders} lenders.` : 'Your Vault has more to lend.'],
        next: { label: 'See your Vault', tab: 'mine' },
      };
    },
  });

  return (
    <div className="kit-pane">
      <section className="kit-section" data-tour="keeper-work">
        <h3>Prices, rates and time</h3>
        <p className="muted small">Move the market and watch every screen react. Loans are checked again at the new prices.</p>
        <MoveButtons
          onAction={(a) =>
            onAsk({
              title: a.ask,
              lines: [a.detail],
              confirm: 'Yes, do it',
              run: a.run,
              summary: (b, af) => marketSummary(a, b, af),
            })
          }
        />
      </section>
      <section className="kit-section">
        <h3>Other people</h3>
        {vaults.length ? (
          <div className="kit-people">
            {vaults.map((v, i) => (
              <div key={v.vault.id} className="kit-person">
                <span>{v.vault.name}</span>
                <span className="kit-topup-btns">
                  <button type="button" className="chip-btn" data-tour={i === 0 ? 'vault-borrower' : undefined} onClick={() => onAsk(borrower(v.vault.id, v.vault.name))}>
                    Bring in a borrower
                  </button>
                  {v.vault.kind === 'pool' && (
                    <button type="button" className="chip-btn" onClick={() => onAsk(lenders(v.vault.id, v.vault.name))}>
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
