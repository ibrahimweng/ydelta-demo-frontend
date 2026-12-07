'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId, MarketId, State, Vault } from '@/lib/sim/types.ts';
import { advanceTo, assetOf, lendable, repay, setPrice, vaultById } from '@/lib/sim/engine.ts';
import type { GlyphName } from '@/lib/glyphs';
import { DAY, HOUR } from '@/lib/sim/rates.ts';
import { YOU, deposits, myLoans, myOffers, walletOf } from '@/lib/views';
import { day, deadline, money, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { Roll, unit } from './ui';
import { useTour } from './tour';

/**
 * Small prompts, bottom left, that help you test faster: speed up time, move a
 * price, top up the test wallet, jump to a due date, or pick a Vault with room.
 * One at a time: a new tip takes the place of the last. Each stays until you
 * close it, and folds to one line when you go to another tab, so it never sits
 * over the page. Each shows once on its own, and again when you open the
 * position it is about.
 */
export type Tip =
  | { kind: 'speed'; vaultId: string }
  | { kind: 'price'; loanId: string }
  | { kind: 'topup'; asset: AssetId; need?: number }
  | { kind: 'loan'; loanId: string }
  | { kind: 'room'; text: string; action: string; run: () => void }
  | { kind: 'offer'; offerId: string };

const keyOf = (t: Tip) =>
  t.kind === 'speed' ? `speed-${t.vaultId}` : t.kind === 'price' || t.kind === 'loan' ? `${t.kind}-${t.loanId}` : t.kind === 'topup' ? `topup-${t.asset}${t.need ? `-${Math.round(t.need)}` : ''}` : t.kind === 'offer' ? `offer-${t.offerId}` : `room-${t.text}`;

interface Tips {
  /** Shows a tip now, even one closed before. */
  show: (t: Tip) => void;
  /** Shows a tip only the first time this moment comes up. */
  once: (t: Tip) => void;
  hide: (key: string) => void;
}

const Ctx = createContext<Tips | null>(null);
export const useTips = () => useContext(Ctx) ?? { show: () => {}, once: () => {}, hide: () => {} };

/** One at a time: a new tip replaces the one showing. */
const MAX = 1;

export function TipsProvider({
  children,
  goTab,
  lendInto,
  tab,
}: {
  children: React.ReactNode;
  goTab: (t: 'lend' | 'borrow' | 'money') => void;
  lendInto: (v: Vault) => void;
  /** The tab on screen. Moving to another folds the tip, and drops one that only works where it was shown. */
  tab?: string;
}) {
  const [list, setList] = useState<Tip[]>([]);
  const lastTab = useRef(tab);
  const [moved, setMoved] = useState(0);
  useEffect(() => {
    if (lastTab.current === tab) return;
    lastTab.current = tab;
    setList((l) => l.filter((t) => t.kind !== 'room'));
    setMoved((n) => n + 1);
  }, [tab]);
  const fired = useRef(new Set<string>());
  // A walkthrough has the floor: tips wait, and none is used up meanwhile.
  const touring = useTour().active !== null;
  const tourRef = useRef(touring);
  tourRef.current = touring;
  const show = useCallback((t: Tip) => {
    const k = keyOf(t);
    fired.current.add(k);
    setList((l) => [t, ...l.filter((x) => keyOf(x) !== k)].slice(0, MAX));
  }, []);
  const once = useCallback(
    (t: Tip) => {
      if (tourRef.current || fired.current.has(keyOf(t))) return;
      show(t);
    },
    [show],
  );
  const hide = useCallback((k: string) => setList((l) => l.filter((x) => keyOf(x) !== k)), []);
  const value = useMemo(() => ({ show, once, hide }), [show, once, hide]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <Watch />
      {list.length > 0 && !touring && (
        <div className="tipdock" aria-label="Test tips">
          {list.map((t, i) => (
            <TipCard key={keyOf(t)} tip={t} newest={i === 0} moved={moved} close={() => hide(keyOf(t))} goTab={goTab} lendInto={lendInto} />
          ))}
        </div>
      )}
    </Ctx.Provider>
  );
}

/** Watches what you do and what happens, and offers the tip that fits, once. */
function Watch() {
  const { real: s } = useStore();
  const { once } = useTips();
  const last = useRef<State | null>(null);
  // The saved test loads just after the first paint: what it holds is not new.
  const born = useRef(Date.now());
  useEffect(() => {
    const before = last.current;
    last.current = s;
    if (!before || Date.now() - born.current < 1500) return;
    for (const e of s.events) {
      if (e.id <= before.seq) break;
      if (!e.wallets?.includes(YOU)) continue;
      const n = e.note ?? '';
      if (/^Deposited/.test(n) && e.vaultId) once({ kind: 'speed', vaultId: e.vaultId });
      else if (/^Borrowed .* fixed until/.test(n) && e.loanId) once({ kind: 'price', loanId: e.loanId });
    }
    const posted = myOffers(s).find((o) => !myOffers(before).some((x) => x.id === o.id));
    if (posted) once({ kind: 'offer', offerId: posted.id });
    // A borrow or a lend that used up nearly all of an asset: offer more of it.
    for (const a of Object.keys(before.wallets[YOU] ?? {}) as AssetId[]) {
      const had = walletOf(before, a);
      const has = walletOf(s, a);
      if (had * s.prices[a] > 50 && has < had * 0.1) once({ kind: 'topup', asset: a });
    }
    // A loan close to its date, or past it.
    for (const l of myLoans(s)) {
      if (l.overdue || l.loan.due - s.now <= 3 * DAY) once({ kind: 'loan', loanId: l.loan.id });
    }
  }, [s, once]);
  return null;
}

function TipCard({
  tip,
  newest,
  moved,
  close,
  goTab,
  lendInto,
}: {
  tip: Tip;
  newest: boolean;
  /** Counts tab changes: each one folds the tip. */
  moved: number;
  close: () => void;
  goTab: (t: 'lend' | 'borrow' | 'money') => void;
  lendInto: (v: Vault) => void;
}) {
  // Only the newest tip is open, and on a phone none is: a tip never covers much. Tap one to open it.
  const [phone, setPhone] = useState(false);
  const [chosen, setChosen] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      setPhone(window.matchMedia('(max-width: 960px)').matches);
    } catch {}
  }, []);
  // Another tab is another task: the tip folds to one line until it is opened again.
  const shownAt = useRef(moved);
  useEffect(() => {
    if (moved === shownAt.current) return;
    shownAt.current = moved;
    setChosen(true);
  }, [moved]);
  const folded = chosen ?? (phone || !newest);
  const setFolded = (f: (x: boolean) => boolean) => setChosen(f(folded));
  let body: React.ReactNode = null;
  let title = '';
  let icon: GlyphName = 'sparkles';
  if (tip.kind === 'speed') {
    title = 'Speed up time';
    icon = 'fast-forward';
    body = <SpeedTip vaultId={tip.vaultId} />;
  } else if (tip.kind === 'price') {
    title = 'Move the price';
    icon = 'trending-down';
    body = <PriceTip loanId={tip.loanId} />;
  } else if (tip.kind === 'topup') {
    title = 'Top up your test wallet';
    icon = 'wallet';
    body = <TopUpTip asset={tip.asset} need={tip.need} close={close} />;
  } else if (tip.kind === 'loan') {
    title = 'Your loan';
    icon = 'calendar-clock';
    body = <LoanTip loanId={tip.loanId} close={close} />;
  } else if (tip.kind === 'room') {
    title = 'Try another';
    icon = 'vault';
    body = (
      <>
        <p>{tip.text}</p>
        <div className="tip-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              tip.run();
              close();
            }}
          >
            {tip.action}
          </button>
        </div>
      </>
    );
  } else {
    title = 'Your offer is waiting';
    icon = 'hourglass';
    body = <OfferTip offerId={tip.offerId} goTab={goTab} lendInto={lendInto} close={close} />;
  }
  return (
    <section className={`tip${folded ? ' is-folded' : ''}`} role="status" aria-label={title}>
      <div className="tip-head">
        <button type="button" className="tip-fold" aria-expanded={!folded} onClick={() => setFolded((f) => !f)}>
          <span className="tip-icon" aria-hidden>
            <Glyph name={icon} size={14} />
          </span>
          <strong>{title}</strong>
          <span className="tip-test">Test</span>
        </button>
        <button type="button" className="tip-x" aria-label="Close tip" onClick={close}>
          <Glyph name="x" size={14} />
        </button>
      </div>
      <div className="tip-body">{body}</div>
    </section>
  );
}

const usd = (n: number) => money(n, 'USDC');

/** Drag the date: every figure on screen moves with it. Let go and the test moves there. */
function SpeedTip({ vaultId }: { vaultId: string }) {
  const { real, state: s, previewAt, preview, commit, ahead } = useStore();
  const v = real.vaults.find((x) => x.id === vaultId);
  const start = real.now;
  const end = Math.max(v ? v.maturity + DAY : 0, start + 30 * DAY);
  const at = previewAt ?? start;
  const worth = (st: State) => deposits(st).find((d) => d.vault.id === vaultId);
  const now = worth(real);
  const then = worth(s);
  const gain = now && then ? (then.value + then.ready - now.value - now.ready) * s.prices[now.asset] : 0;
  const [moved, setMoved] = useState<{ to: number; gain: number } | null>(null);
  const fill = ((at - start) / (end - start)) * 100;
  if (!now && !moved) return <p>Pick a date ahead and watch what changes.</p>;
  return (
    <>
      <p>{moved ? <>Moved to {weekday(moved.to)}. Your lending earned <span className="tone-pos">+{usd(moved.gain)}</span>. Drag again to keep going.</> : <>Drag to see your lending grow. Everything on screen moves with it.</>}</p>
      <input
        type="range"
        className="amt-range tip-range"
        min={0}
        max={end - start}
        step={6 * HOUR}
        value={at - start}
        aria-label="Move the test date"
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        onChange={(e) => preview(start + Number(e.target.value))}
        onPointerUp={() => {
          if (previewAt === null) return;
          const to = previewAt;
          const g = gain;
          if (commit()) setMoved({ to, gain: g });
        }}
        onKeyUp={() => {
          if (previewAt !== null && commit()) setMoved({ to: previewAt, gain });
        }}
        onBlur={() => {
          if (previewAt !== null && commit()) setMoved({ to: previewAt, gain });
        }}
      />
      <div className="tip-read">
        <span className="muted">{previewAt ? weekday(previewAt) : ahead ? 'Now' : 'Today'}</span>
        {previewAt ? (
          <span className="tone-pos">
            <Roll text={`+${usd(gain)}`} />
          </span>
        ) : (
          v && <span className="muted">matures {day(v.maturity)}</span>
        )}
      </div>
    </>
  );
}

/** Drag the price of what you put up and watch the loan's safety. Let go to set it. */
function PriceTip({ loanId }: { loanId: string }) {
  const { real, act } = useStore();
  const l = real.loans.find((x) => x.id === loanId);
  const p0 = l ? real.prices[l.market] : 0;
  const [p, setP] = useState(p0);
  const [last, setLast] = useState(p0);
  // A new price from elsewhere, such as Test mode, resets the slider.
  if (last !== p0) {
    setLast(p0);
    setP(p0);
  }
  if (!l || l.status === 'closed')
    return (
      <p>
        {l?.closedHow === 'liquidated'
          ? `${unit(l.market)} fell past the Liquidation LTV, so your collateral was liquidated to repay the loan. What was left is back in your wallet.`
          : 'This loan is closed.'}
      </p>
    );
  const asset = assetOf(real, vaultById(real, l.vaultId));
  const owed = l.principal + l.owedLender + l.owedProtocol + l.owedFees;
  const ltv = (owed * real.prices[asset]) / (l.collateral * p);
  const sellAt = (owed * real.prices[asset]) / (l.collateral * l.liqLtv);
  const word = ltv >= l.liqLtv ? { t: 'Liquidated in part', c: 'neg' } : ltv >= l.maxLtv ? { t: 'Near liquidation', c: 'warn' } : { t: 'Safe', c: 'pos' };
  const lo = p0 * 0.4;
  const hi = p0 * 1.4;
  return (
    <>
      <p>
        Drag {unit(l.market)}&apos;s price. Below {money(sellAt, 'USDC')}, part of your collateral is liquidated. Let go to set it.
      </p>
      <input
        type="range"
        className="amt-range tip-range"
        min={lo}
        max={hi}
        step={(hi - lo) / 200}
        value={p}
        aria-label={`${unit(l.market)} price`}
        style={{ '--fill': `${((p - lo) / (hi - lo)) * 100}%` } as React.CSSProperties}
        onChange={(e) => setP(Number(e.target.value))}
        onPointerUp={() => Math.abs(p - p0) > 1e-9 && act((st) => setPrice(st, l.market as MarketId, Math.round(p * 100) / 100))}
        onKeyUp={() => Math.abs(p - p0) > 1e-9 && act((st) => setPrice(st, l.market as MarketId, Math.round(p * 100) / 100))}
      />
      <div className="tip-read">
        <span>
          {unit(l.market)} <Roll text={money(p, 'USDC')} />
        </span>
        <span className={`tone-${word.c}`}>
          LTV <Roll text={`${Math.round(ltv * 100)}%`} /> · {word.t}
        </span>
      </div>
    </>
  );
}

const TOP: Record<AssetId, number> = { USDC: 10_000, SOL: 50, BTC: 0.5, JITOSOL: 50 };

function TopUpTip({ asset, need, close }: { asset: AssetId; need?: number; close: () => void }) {
  const { real: s, act } = useStore();
  const have = walletOf(s, asset);
  const base = TOP[asset];
  const add = need && need > have ? Math.ceil(((need - have) * 1.1) / base) * base : base;
  return (
    <>
      <p>
        Your test wallet has {money(have, asset)}. Add test {unit(asset)} to keep going.
      </p>
      <div className="tip-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (act((st) => ({ ok: true, state: { ...st, wallets: { ...st.wallets, [YOU]: { ...st.wallets[YOU], [asset]: (st.wallets[YOU]?.[asset] ?? 0) + add } } } }), { text: `Added ${money(add, asset)} of test money.` }))
              close();
          }}
        >
          <Glyph name="plus" size={14} /> Add {money(add, asset)}
        </button>
      </div>
    </>
  );
}

/** Close to maturity: jump there, repay, or pass the grace deadline to see the liquidation. */
function LoanTip({ loanId, close }: { loanId: string; close: () => void }) {
  const { real: s, act } = useStore();
  const l = myLoans(s).find((x) => x.loan.id === loanId);
  if (!l) return <p>This loan is closed.</p>;
  // What closing it now takes: before maturity this includes the early repayment fee.
  const total = l.payoff.total;
  const have = walletOf(s, l.asset);
  const canRepay = have >= total - 1e-6;
  const doRepay = () => act((st) => repay(st, YOU, loanId, total + 1e-6), { text: `Repaid ${money(total, l.asset)}. ${money(l.loan.collateral, l.loan.market)} of collateral is back in your wallet.` }) && close();
  return (
    <>
      <p>
        {l.overdue ? (
          <>
            Past maturity. Repay {money(total, l.asset)} by the grace deadline, {deadline(l.lastDay)}, or your collateral is liquidated to recover the loan.
          </>
        ) : (
          <>
            Maturity is {weekday(l.loan.due)}. Jump there to repay, or past the grace deadline to see your collateral liquidated to recover the loan.
          </>
        )}
      </p>
      <div className="tip-actions">
        {!l.overdue && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act((st) => advanceTo(st, l.loan.due))}>
            <Glyph name="fast-forward" size={14} /> Jump to {day(l.loan.due)}
          </button>
        )}
        {l.overdue && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => act((st) => advanceTo(st, l.lastDay + HOUR))}>
            See what happens
          </button>
        )}
        <button type="button" className="btn btn-primary btn-sm" disabled={!canRepay} title={canRepay ? undefined : `Your wallet has ${money(have, l.asset)}`} onClick={doRepay}>
          Repay {money(total, l.asset)}
        </button>
      </div>
    </>
  );
}

/** An offer only fills when Vaults for its date have money: lend some yourself to watch it fill. */
function OfferTip({ offerId, goTab, lendInto, close }: { offerId: string; goTab: (t: 'lend' | 'borrow' | 'money') => void; lendInto: (v: Vault) => void; close: () => void }) {
  const { real: s } = useStore();
  const o = myOffers(s).find((x) => x.id === offerId);
  if (!o) return <p>This offer is done. Find what it borrowed under Dashboard, Borrowing.</p>;
  const v = s.vaults.filter((x) => assetOf(s, x) === o.asset && x.maturity === o.due && x.settings.markets[o.market] && x.kind === 'pool').sort((a, b) => lendable(a) - lendable(b))[0];
  return (
    <>
      <p>
        It fills when Vaults due {day(o.due)} get money to lend at up to {pct(o.rateCap)}. Lend into one yourself to watch it fill.
      </p>
      <div className="tip-actions">
        {v && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              lendInto(v);
              close();
            }}
          >
            Lend into {v.name}
          </button>
        )}
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => goTab('money')}>
          See the offer
        </button>
      </div>
    </>
  );
}

