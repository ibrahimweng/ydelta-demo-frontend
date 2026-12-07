'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AssetId, MarketId, Result, State } from '@/lib/sim/types.ts';
import { advanceTo, assetOf, deposit, lendable, setPrice, takeFrom, vaultById } from '@/lib/sim/engine.ts';
import { DAY, HOUR } from '@/lib/sim/rates.ts';
import { TOURS, tourById } from '@/lib/tours';
import type { Tab } from '@/lib/tabs';
import { YOU, deposits, myLoans, myVaults, walletDollars } from '@/lib/views';
import { aheadText, clock, day, deadline, inDays, money, weekday } from '@/lib/format';
import { useStore } from './store';
import { useTour } from './tour';
import { Glyph } from './glyph';
import { MoveButtons, type MoveAction } from './moves';
import { TimeSlider, marksOf } from './time';
import { Coin, Hint, unit } from './ui';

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

export type KitTab = 'start' | 'wallet' | 'clock' | 'market';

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
  run?: (s: State) => Result;
  /** Instead of run: take the test back to this moment. */
  rewind?: number;
  /** Writes the summary once it has run, from the state before and after. */
  summary: (before: State, after: State) => Outcome;
}

interface Outcome {
  title: string;
  lines: string[];
  /** Where to go next in the app, if there's an obvious next step. */
  next?: { label: string; tab: Tab };
}

export function KitProvider({ children, goTab, pro }: { children: React.ReactNode; goTab: (t: Tab) => void; pro: boolean }) {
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
      {tab && <Kit tab={tab} setTab={setTab} close={close} leaving={leaving} onGone={gone} goTab={goTab} pro={pro} />}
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

function Kit({ tab, setTab, close, leaving, onGone, goTab, pro }: { tab: KitTab; setTab: (t: KitTab) => void; close: () => void; leaving: boolean; onGone: () => void; goTab: (t: Tab) => void; pro: boolean }) {
  const { real, act, rewind } = useStore();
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
    let ok = false;
    if (ask.rewind !== undefined) {
      after = rewind(ask.rewind);
      ok = !!after;
    } else if (ask.run) {
      const run = ask.run;
      ok = act((st) => {
        const r = run(st);
        if (r.ok) after = r.state;
        return r;
      });
    }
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
            <h2 id="kit-title">Demo account</h2>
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
              {tab === 'start' && <StartPane pro={pro} setTab={pick} close={close} onAsk={setAsk} goTab={(t) => { close(); goTab(t); }} />}
              {tab === 'wallet' && <WalletPane onAsk={setAsk} close={close} />}
              {tab === 'clock' && <ClockPane onAsk={setAsk} />}
              {tab === 'market' && <MarketPane onAsk={setAsk} />}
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
    lines.push(`${money(b.ready, 'USDC')} is ready to withdraw. Withdraw it to your wallet from the Dashboard.`);
    next = { label: 'Withdraw to wallet', tab: 'money' };
  }
  const closed = a.loans.filter((l) => !b.loans.some((x) => x.loan.id === l.loan.id));
  for (const l of closed) lines.push(`Your ${money(l.owed, l.asset)} loan wasn't repaid by the grace deadline. Part of your ${unit(l.loan.market)} collateral was liquidated to recover it, and the rest went back to your wallet.`);
  for (const l of b.loans) {
    if (l.overdue) {
      lines.push(`Your loan is past maturity: repay ${money(l.owed, l.asset)} by the grace deadline, ${deadline(l.lastDay)}, or your collateral is liquidated.`);
      next = { label: 'Repay it', tab: 'money' };
    } else if (l.loan.due - after.now <= 3 * 86_400_000) {
      lines.push(`Your loan reaches maturity ${inDays(l.loan.due, after.now)}: ${money(l.owed, l.asset)} by ${weekday(l.loan.due)}.`);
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
    if (!now) lines.push(`Your loan against ${unit(m)} passed its Liquidation LTV. Its collateral was liquidated to repay it.`);
    else if (now.loan.collateral < l.loan.collateral - 1e-9) lines.push(`Your loan passed its Liquidation LTV, so part of your ${unit(m)} collateral was liquidated. You now owe ${money(now.owed, now.asset)}.`);
    else {
      lines.push(`Your loan's LTV is now ${Math.round(now.ltv * 100)}%. Its Liquidation LTV is ${Math.round(now.loan.liqLtv * 100)}%.`);
      if (now.ltv / now.loan.liqLtv > 0.85) next = { label: 'See your loan', tab: 'money' };
    }
  }
  if (!was.length) lines.push(`You have no loans against ${unit(m)}, so nothing of yours changed.`);
  return { title: `${unit(m)} moved`, lines, next };
}


/** The one thing that most needs you right now, if anything does. */
function attention(s: State): { tone: 'neg' | 'warn' | 'pos'; text: string; action: string; tab: Tab } | null {
  const p = picture(s);
  const overdue = p.loans.find((l) => l.overdue);
  if (overdue) return { tone: 'neg', text: `Loan past maturity. Repay ${money(overdue.owed, overdue.asset)} by ${deadline(overdue.lastDay)}.`, action: 'Repay', tab: 'money' };
  const soon = p.loans.find((l) => l.loan.due - s.now <= 3 * DAY);
  if (soon) return { tone: 'warn', text: `Loan due ${inDays(soon.loan.due, s.now)}: ${money(soon.owed, soon.asset)}.`, action: 'View', tab: 'money' };
  if (p.ready > 0.01) return { tone: 'pos', text: `${usd(p.ready)} ready to withdraw.`, action: 'Withdraw', tab: 'money' };
  return null;
}

const FLOWS: Record<'simple' | 'pro', { id: string; icon: Parameters<typeof Glyph>[0]['name'] }[]> = {
  simple: [
    { id: 'lend', icon: 'arrow-up-right' },
    { id: 'borrow', icon: 'arrow-down-left' },
  ],
  pro: [
    { id: 'vaults', icon: 'layers' },
    { id: 'mine', icon: 'vault' },
  ],
};

function StartPane({ close, onAsk, goTab, setTab, pro }: { close: () => void; onAsk: (a: Ask) => void; goTab: (t: Tab) => void; setTab: (t: KitTab) => void; pro: boolean }) {
  const { real: s } = useStore();
  const { start, seen } = useTour();
  const [view, setView] = useState<'simple' | 'pro'>(pro ? 'pro' : 'simple');
  const now = attention(s);
  const w = s.wallets[YOU] ?? {};
  const coins = (['USDC', 'SOL', 'BTC', 'JITOSOL'] as AssetId[]).filter((a) => (w[a] ?? 0) > 0);

  return (
    <div className="kit-pane kov">
      <section className="kov-now">
        <DateBlock onAsk={onAsk} />
        <div className="kov-wallet">
          {coins.map((a) => (
            <span key={a} className="kov-coin">
              <Coin asset={a} size={16} />
              {money(w[a] ?? 0, a, { cents: false })}
            </span>
          ))}
          <Hint tip="tm-wallet" />
          <button type="button" className="link small" onClick={() => setTab('wallet')}>
            Add funds
          </button>
        </div>
        {now && (
          <button
            type="button"
            className={`kov-alert kov-${now.tone}`}
            onClick={() => {
              close();
              goTab(now.tab);
            }}
          >
            <span className="kov-alert-dot" aria-hidden />
            <span className="kov-alert-text">{now.text}</span>
            <span className="kov-alert-go">
              {now.action} <Glyph name="arrow-right" size={13} />
            </span>
          </button>
        )}
      </section>

      <section className="kov-sec">
        <div className="kov-label-row">
          <h3 className="kov-label">Walkthroughs <Hint tip="tm-walk" /></h3>
          <div className="kov-toggle" role="radiogroup" aria-label="Interface">
            {(['simple', 'pro'] as const).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={view === v} data-tour={`kit-view-${v}`} onClick={() => setView(v)}>
                {v === 'simple' ? 'Simple' : 'Pro'}
              </button>
            ))}
          </div>
        </div>
        <div className="kov-flows">
          {FLOWS[view].map((f, i) => (
            <button
              key={f.id}
              type="button"
              className={`kov-flow${i === 0 ? ' kov-flow-first' : ''}`}
              data-tour={f.id === 'lend' ? 'kit-walk-lend' : `kit-walk-${f.id}`}
              onClick={() => {
                close();
                start(f.id);
              }}
            >
              <span className="kov-flow-icon">
                <Glyph name={f.icon} size={16} />
              </span>
              <span className="kov-flow-name">{tourById(f.id)!.name}</span>
              {seen.includes(f.id) && <Glyph name="check" size={14} className="kov-flow-seen" />}
              <Glyph name="arrow-right" size={15} className="kov-flow-go" />
            </button>
          ))}
        </div>
      </section>

      <section className="kov-sec">
        <div className="kov-label-row">
          <h3 className="kov-label">Prices <Hint tip="tm-prices" /></h3>
          <button type="button" className="link small" onClick={() => setTab('market')}>
            All markets
          </button>
        </div>
        <PriceRow onAsk={onAsk} />
      </section>
    </div>
  );
}

/** A quick SOL move from the Overview; the rest of the market is one tab over. */
function PriceRow({ onAsk }: { onAsk: (a: Ask) => void }) {
  const { real: s } = useStore();
  const m: MarketId = 'SOL';
  const move = (by: number) => {
    const to = Math.round(s.prices[m] * (1 + by) * 100) / 100;
    const a: MoveAction = {
      ask: `Move SOL to ${money(to, 'USDC')}?`,
      detail: `${by > 0 ? '+' : '−'}${Math.round(Math.abs(by) * 100)}% from ${money(s.prices[m], 'USDC')}.`,
      kind: 'price',
      market: m,
      run: (st) => setPrice(st, m, to),
    };
    onAsk({ title: a.ask, lines: [a.detail], confirm: 'Move it', run: a.run, summary: (b, af) => marketSummary(a, b, af) });
  };
  return (
    <div className="kov-price">
      <Coin asset="SOL" size={20} />
      <span className="kov-price-name">SOL</span>
      <strong>{money(s.prices[m], 'USDC')}</strong>
      <span className="kov-price-btns">
        <button type="button" className="chip-btn" onClick={() => move(-0.25)}>
          −25%
        </button>
        <button type="button" className="chip-btn" onClick={() => move(-0.1)}>
          −10%
        </button>
        <button type="button" className="chip-btn" onClick={() => move(0.1)}>
          +10%
        </button>
      </span>
    </div>
  );
}

/** The test date and time, with steps forward, and back as far as real time. */
function DateBlock({ onAsk }: { onAsk: (a: Ask) => void }) {
  const { real: s, ahead } = useStore();
  const now = s.now;
  const real = now - ahead;
  const next = marksOf(s)[0];
  const n = (d: number) => (d === 1 ? '1 day' : `${d} days`);

  const goAhead = (t: number) =>
    onAsk({
      title: `Go to ${weekday(t)}?`,
      lines: [`${n(Math.round((t - now) / DAY))} ahead of ${ahead ? 'the test clock' : 'today'}.`, 'You can go back to real time later.'],
      confirm: `Go to ${day(t)}`,
      run: (st) => advanceTo(st, t),
      summary: timeSummary,
    });
  const back = (by: number) => {
    const t = Math.max(real, now - by);
    const toReal = t - real < HOUR;
    onAsk({
      title: toReal ? 'Back to real time?' : `Go back to ${weekday(t)}?`,
      lines: toReal
        ? [`The clock goes back to today, ${clock(Date.now())}. Anything you did after you moved it on is undone.`]
        : [`${n(Math.max(1, Math.round((now - t) / DAY)))} back. Anything you did after is undone.`],
      confirm: toReal ? 'Back to real time' : 'Go back',
      rewind: t,
      summary: rewindSummary,
    });
  };

  return (
    <div className="kov-date" data-tour="kit-clock">
      <div className="kov-date-main">
        <span className="kov-label">
          {ahead ? 'Test time' : 'Today'} <Hint tip="tm-date" />
        </span>
        <p className="kov-date-big">
          {weekday(now)} <span>{clock(now)}</span>
        </p>
        <p className="kov-date-meta">
          {ahead ? (
            <>
              {aheadText(ahead)}
              {' · '}
              <button type="button" className="link small" onClick={() => back(Infinity)}>
                Back to real time
              </button>
            </>
          ) : (
            'Real time'
          )}
          {next && (
            <>
              {' · '}
              <button type="button" className="link small" onClick={() => goAhead(next.t)}>
                Next: {next.label.split(' · ')[0]}, {day(next.t)}
              </button>
            </>
          )}
        </p>
      </div>
      <div className="kov-steps" role="group" aria-label="Move the test clock">
        <button type="button" className="chip-btn" disabled={!ahead} onClick={() => back(7 * DAY)}>
          −1w
        </button>
        <button type="button" className="chip-btn" disabled={!ahead} data-tour="kit-back-day" onClick={() => back(DAY)}>
          −1d
        </button>
        <button type="button" className="chip-btn" onClick={() => goAhead(now + DAY)}>
          +1d
        </button>
        <button type="button" className="chip-btn" onClick={() => goAhead(now + 7 * DAY)}>
          +1w
        </button>
      </div>
    </div>
  );
}

function rewindSummary(before: State, after: State): Outcome {
  const p = picture(after);
  const parts = [`${usd(walletDollars(after))} in wallet`];
  if (p.lent > 0.01) parts.push(`${usd(p.lent)} lent`);
  if (p.owed > 0.01) parts.push(`${usd(p.owed)} owed`);
  return { title: after.ahead ? `Back to ${weekday(after.now)}` : 'Back to real time', lines: [parts.join(' · ')] };
}

function WalletPane({ onAsk, close }: { onAsk: (a: Ask) => void; close: () => void }) {
  const { real: s, reset } = useStore();
  const [sure, setSure] = useState(false);
  const add = (asset: AssetId, n: number) => {
    const had = s.wallets[YOU]?.[asset] ?? 0;
    onAsk({
      title: `Add ${money(n, asset)} to your test wallet?`,
      lines: [`You have ${money(had, asset)} now. You'll have ${money(had + n, asset)}.`, 'It is test money: use it to lend, as collateral when you borrow, or to repay.'],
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
      <div className="kov-rows kov-rows-solo">
        <DateBlock onAsk={onAsk} />
      </div>
      <p className="muted small kit-clock-hint">Drag to preview a later day. Nothing changes until you confirm.</p>
      <TimeSlider
        onGo={(t) => {
          const days = Math.round((t - s.now) / 86_400_000);
          preview(null);
          onAsk({
            title: `Move the test clock to ${weekday(t)}?`,
            lines: [`That's ${days === 1 ? '1 day' : `${days} days`} ahead. Interest builds, rounds end and loans come due along the way.`, 'You can go back to real time later.'],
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
    lines: ['They take half of what your Vault can lend, at your rate, against the first collateral your Vault accepts.'],
    confirm: 'Bring them in',
    run: (st) => {
      const v = vaultById(st, id);
      const coin = assetOf(st, v) as AssetId;
      const m = Object.keys(v.settings.markets)[0] as AssetId;
      const amt = lendable(v) * 0.5;
      if (amt * st.prices[coin] < st.fees.minLoan) return { ok: false, error: 'There isn’t enough unused capital in this Vault for a loan yet. Put more in first.' };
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

