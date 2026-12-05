'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId, MarketId, TakePlan } from '@/lib/sim/types.ts';
import { assetOf, borrowerQuote, convert, lendable, lendingBlock, take } from '@/lib/sim/engine.ts';
import { ANY_RATE, COLLATERALS, LOAN_ASSETS, YOU, bestMaxLtv, borrowOptions, defaultOption, fixOptions, p0Loan, salePrice, walletOf } from '@/lib/views';
import { day, inDays, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { AmountField, AmountSlider, Coin, Confirm, Hint, Line, trim, unit, type Done } from './ui';

/** What a new loan starts at: half of what you put up, well inside every Vault's limit. */
const START_LTV = 0.5;
const START_AMOUNT: Record<AssetId, number> = { USDC: 2000, SOL: 10, BTC: 0.02, JITOSOL: 10 };

export function Borrow({ onDone }: { onDone: () => void }) {
  return (
    <>
      <FixRate onDone={onDone} />
      <NewLoan onDone={onDone} />
    </>
  );
}

function NewLoan({ onDone }: { onDone: () => void }) {
  const { state: s, act } = useStore();
  const [asset, setAsset] = useState<AssetId>('USDC');
  const [market, setMarket] = useState<MarketId>('SOL');
  const [amountText, setAmountText] = useState(trim(START_AMOUNT.USDC));
  const [collText, setCollText] = useState('');
  const [collEdited, setCollEdited] = useState(false);
  const [due, setDue] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [doneInfo, setDoneInfo] = useState<Done>({ title: 'Borrowed' });
  const [showVaults, setShowVaults] = useState(false);

  const amount = parseAmount(amountText);
  const price = (a: MarketId) => s.prices[a];
  const collaterals = COLLATERALS.filter((c) => c !== asset);

  // What you put up follows the amount, at half its value, until you change it yourself.
  // Past what your wallet holds at half, it puts up all of it, as long as that is within the most a Vault lends.
  useEffect(() => {
    if (collEdited) return;
    const value = (amount * price(asset)) / price(market);
    const half = Math.ceil((value / START_LTV) * 1000) / 1000;
    const top = bestMaxLtv(s, asset, market);
    const wallet = walletOf(s, market);
    const need = half <= wallet || top <= 0 || value / top > wallet ? half : wallet;
    setCollText(need > 0 ? trim(need) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, asset, market, collEdited]);

  const collateral = parseAmount(collText);
  const haveColl = walletOf(s, market);
  const options = useMemo(() => borrowOptions(s, asset, market, amount, collateral), [s, asset, market, amount, collateral]);
  const option = options.find((o) => o.due === due) ?? defaultOption(options, s.now);
  const lowest = options.length ? Math.min(...options.map((o) => o.rate)) : 0;
  const collValue = collateral * price(market);
  const ltv = collValue > 0 ? (amount * price(asset)) / collValue : 0;
  const maxLtv = bestMaxLtv(s, asset, market);
  const minLoan = s.fees.minLoan / price(asset);
  // The slider's end: the most a Vault lends against what you put up (or could, from your wallet).
  const backing = collEdited ? collateral : haveColl;
  const maxBorrow = maxLtv > 0 ? Math.floor(((backing * price(market) * maxLtv) / price(asset)) * 100) / 100 : 0;

  const problem =
    amount <= 0
      ? 'Enter how much to borrow.'
      : amount < minLoan - 1e-9
        ? `The smallest loan is ${money(minLoan, asset)}.`
        : collateral > haveColl + 1e-9
          ? `Your wallet has ${money(haveColl, market)}.`
          : maxLtv > 0 && ltv > maxLtv + 1e-9
            ? `Put up more. Vaults lend up to ${Math.round(maxLtv * 100)}% of what you put up.`
            : !option
              ? 'No Vault can lend this right now. Try a smaller amount or another coin.'
              : null;

  const sell = option ? salePrice(s, asset, option.repay, collateral, option.liqLtv) : 0;
  const drop = sell > 0 ? 1 - sell / price(market) : 0;

  const pickAsset = (a: AssetId) => {
    setAsset(a);
    if (a === market) setMarket(a === 'SOL' ? 'USDC' : 'SOL');
    setAmountText(trim(START_AMOUNT[a]));
    setCollEdited(false);
    setDue(null);
  };

  return (
    <section className="panel" aria-labelledby="borrow-title">
      <div className="panel-main">
        <h2 id="borrow-title" className="panel-title">
          Borrow
          <span className="panel-sub">Put something up, borrow against it, at a rate that won&apos;t change.</span>
        </h2>

        <div className="step">
          <p className="step-label">
            <span className="step-n">1</span>What do you want to borrow? <Hint tip="borrow-coin" />
          </p>
          <div className="tiles" data-tour="borrow-coin">
            {LOAN_ASSETS.map((a) => (
              <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                <Coin asset={a} size={28} />
                <span className="tile-name">{unit(a)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="step" data-tour="borrow-collateral">
          <p className="step-label">
            <span className="step-n">2</span>What will you put up?
            <Hint tip="borrow-collateral" />
          </p>
          <div className="tiles tiles-4">
            {collaterals.map((c) => (
              <button
                key={c}
                type="button"
                className="tile"
                aria-pressed={c === market}
                onClick={() => {
                  setMarket(c);
                  setCollEdited(false);
                  setDue(null);
                }}
              >
                <Coin asset={c} size={24} />
                <span className="tile-name">{unit(c)}</span>
                <span className="tile-hint">You have {money(walletOf(s, c), c)}</span>
              </button>
            ))}
          </div>
          <AmountField
            id="borrow-collateral"
            label="Amount to put up"
            value={collText}
            onChange={(v) => {
              setCollEdited(true);
              setCollText(v);
            }}
            asset={market}
            max={haveColl}
            note={
              collateral > 0 ? (
                <>
                  Worth {money(collValue, 'USDC', { cents: false })}. You&apos;re borrowing <strong>{Math.round(ltv * 100)}%</strong> of it
                  {maxLtv > 0 && <> (the most is {Math.round(maxLtv * 100)}%)</>}.
                </>
              ) : undefined
            }
          />
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">3</span>Pay back by
            <Hint tip="borrow-date" />
          </p>
          {options.length ? (
            <div className="dstrip" role="radiogroup" aria-label="Due date" data-tour="borrow-dates">
              {options.map((o) => (
                <button key={o.due} type="button" role="radio" aria-checked={o === option} className="dchip" onClick={() => setDue(o.due)}>
                  <span className="cal">
                    <span>{new Date(o.due).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()}</span>
                    <strong>{new Date(o.due).getUTCDate()}</strong>
                  </span>
                  <span className="dchip-rate">{pct(o.rate)}</span>
                  <span className="dchip-in">{o.rate === lowest ? <span className="badge">Lowest</span> : inDays(o.due, s.now)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="empty-line">{problem ?? 'No dates available.'}</p>
          )}
          {option && (
            <div className="vfold">
              <button type="button" className="vfold-head" aria-expanded={showVaults} onClick={() => setShowVaults((x) => !x)}>
                <span>
                  Credit vaults <Hint tip="borrow-vaults" />
                </span>
                <span className="muted">
                  {option.plan.fills.length > 1 ? `${option.plan.fills.length} Vaults lend it` : 'One Vault lends all of it'}
                  <Glyph name="chevron-down" size={16} />
                </span>
              </button>
              <div className={`fold${showVaults ? ' is-open' : ''}`}>
                <div className="fold-in">
                  <VaultSplit asset={asset} market={market} due={option.due} plan={option.plan} amount={amount} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <aside className="summary" aria-label="What it costs" data-tour="borrow-summary">
        <AmountSlider
          id="borrow-amount"
          tour="borrow-amount"
          label={
            <>
              You borrow <Hint tip="borrow-amount" />
            </>
          }
          value={amountText}
          onChange={setAmountText}
          asset={asset}
          max={maxBorrow}
          note={maxBorrow > 0 ? `Up to ${money(maxBorrow, asset)} against ${collEdited ? 'what you put up' : `your ${unit(market)}`}.` : `You have no ${unit(market)} to put up.`}
        />
        {option && (
          <>
            <Line label="You get" value={money(option.receive, asset)} strong />
            <Line label={<>Fixed rate <Hint tip="b-rate" /></>} value={`${pct(option.rate)} a year`} tone="pos" />
            <Line label="Interest" value={money(option.interest, asset)} />
            <Line label={<>Opening fee <Hint tip="b-fee" /></>} value={money(option.plan.fee, asset)} />
            <Line label={<>You repay by {weekday(option.due)} <Hint tip="b-repay" /></>} value={money(option.repay, asset)} strong />
            <Line label={<>Locked until then <Hint tip="b-locked" /></>} value={money(collateral, market)} />
            <p className="summary-note">
              If {unit(market)} falls to {money(sell, 'USDC')} ({Math.round(drop * 100)}% lower), some of it is sold to repay the loan. Miss the due date by
              more than a day and it is sold too. <Hint tip="b-sale" />
            </p>
          </>
        )}
        {problem && amount > 0 && <p className="summary-problem">{problem}</p>}
        <button type="button" className="btn btn-primary btn-block" data-tour="borrow-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {amount <= 0 ? 'Enter an amount' : `Borrow ${money(amount, asset)}`}
        </button>
      </aside>

      <div className="mobile-cta">
        <span>
          {option && !problem ? (
            <>
              Repay <strong>{money(option.repay, asset)}</strong> by {day(option.due)}
            </>
          ) : (
            problem ?? ''
          )}
        </span>
        <button type="button" className="btn btn-primary" data-tour="borrow-go" disabled={!!problem} onClick={() => setAsking(true)}>
          Borrow
        </button>
      </div>

      {asking && option && (
        <Confirm
          art="borrow"
          title="Borrow"
          big={money(option.receive, asset)}
          confirm={`Borrow ${money(amount, asset)}`}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setDoneInfo({
              title: 'Borrowed',
              amount: money(option.receive, asset),
              text: 'In your wallet now',
              rows: [
                { label: 'Fixed rate', value: `${pct(option.rate)} a year` },
                { label: 'Repay', value: `${money(option.repay, asset)} by ${weekday(option.due)}` },
                { label: 'Locked', value: money(collateral, market) },
              ],
            });
            return act((st) => take(st, market, YOU, amount, ANY_RATE, collateral, { asset, due: option.due }));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          <Line label={<><Glyph name="percent" size={15} /> Fixed rate</>} value={`${pct(option.rate)} a year`} tone="pos" />
          <Line label={<><Glyph name="calendar-clock" size={15} /> Repay by {weekday(option.due)}</>} value={money(option.repay, asset)} strong />
          <Line label={<><Glyph name="lock" size={15} /> Locked until then</>} value={money(collateral, market)} />
          <p className="dialog-note">One day late, and what you put up is sold to repay it.</p>
        </Confirm>
      )}
    </section>
  );
}

/**
 * Shown only when you already owe Project 0 at a rate that moves: a slim prompt
 * at the top of Borrow. Fixing happens in the popup, so nothing on the page
 * moves while you choose.
 */
/** `button`: just the Fix my rate button and its popup, for the loan's breakdown on the Dashboard. */
export function FixRate({ onDone, button }: { onDone: () => void; button?: boolean }) {
  const { state: s, act } = useStore();
  const live = p0Loan(s);
  const liveOptions = useMemo(() => fixOptions(s), [s]);
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState<number | null>(null);
  const [doneInfo, setDoneInfo] = useState<Done>({ title: 'Rate fixed' });
  // Once fixed, the Project 0 loan is gone: the popup keeps what it showed until it closes.
  const kept = useRef<{ loan: NonNullable<typeof live>; options: typeof liveOptions } | null>(null);
  if (live && liveOptions.length) kept.current = { loan: live, options: liveOptions };
  if (!kept.current || (!open && (!live || !liveOptions.length))) return null;
  const { loan, options } = open && kept.current ? kept.current : { loan: live!, options: liveOptions };
  const pick = options.find((o) => o.due === due) ?? options.find((o) => o.fixedCost < o.variableCost) ?? options[0];
  const saves = pick.variableCost - pick.fixedCost;

  return (
    <>
 {button && live && liveOptions.length > 0 && (
        <button type="button" className="btn btn-primary btn-block" data-tour="fix-open" onClick={() => setOpen(true)}>
          <Glyph name="lock" size={15} /> Fix my rate
        </button>
      )}
      {!button && live && liveOptions.length > 0 && (
      <div className="fix" role="region" aria-label="Your Project 0 loan" data-tour="fix-prompt">
        <span className="fix-icon" aria-hidden>
          <Glyph name="trending-up" size={18} />
        </span>
        <p className="fix-text">
          You owe <strong>{money(loan.debt, loan.asset)}</strong> on Project 0 at <strong>{pct(loan.rate)}</strong>, a rate that changes every hour. <Hint tip="fix-rate" />
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
          <Glyph name="lock" size={15} /> Fix my rate
        </button>
      </div>
      )}
      {open && (
        <Confirm
          art="fix"
          title="Fix your rate"
          big={
            <>
              {pct(loan.rate)} <span className="muted">→</span> <span className="tone-pos">{pct(pick.rate)} fixed</span>
            </>
          }
          confirm={`Fix ${money(loan.debt, loan.asset)} at ${pct(pick.rate)}`}
          onClose={() => setOpen(false)}
          onConfirm={() => {
            setDoneInfo({
              title: 'Rate fixed',
              amount: pct(pick.rate),
              text: `Until ${weekday(pick.due)}`,
              rows: [
                { label: 'Loan', value: money(loan.debt, loan.asset) },
                { label: 'Was', value: `${pct(loan.rate)}, moving` },
              ],
            });
            return act((st) => convert(st, loan.market, YOU, loan.debt, ANY_RATE, loan.collateral, pick.due));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          <p className="dialog-label">
            <Glyph name="calendar-clock" size={15} /> Fixed until
          </p>
          <div className="choices choices-tight" role="radiogroup" aria-label="Fixed until">
            {options.map((o) => (
              <button key={o.due} type="button" role="radio" aria-checked={o === pick} className="choice" onClick={() => setDue(o.due)}>
                <span className="choice-label">{day(o.due)}</span>
                <span className="choice-hint">{pct(o.rate)}</span>
              </button>
            ))}
          </div>
          <div className="compare">
            <div>
              <span className="muted small">Fixed, until {day(pick.due)}</span>
              <strong>{money(pick.fixedCost, loan.asset)}</strong>
            </div>
            <div>
              <span className="muted small">Moving rate, same days</span>
              <strong>about {money(pick.variableCost, loan.asset)}</strong>
            </div>
          </div>
          <p className="dialog-note">
            {saves > 0 ? <>You save about {money(saves, loan.asset)}, and the rate can&apos;t rise.</> : <>A little more, for a rate that can&apos;t rise.</>} No need to pay the loan off first.
          </p>
        </Confirm>
      )}
    </>
  );
}

/**
 * The offer book for one repay date, after Jupiter's: each Credit Vault that
 * could lend, what it has free, its rate and limit, and how much of your
 * amount it lends. Cheapest first, the way the loan fills.
 */
function VaultSplit({ asset, market, due, plan, amount }: { asset: AssetId; market: MarketId; due: number; plan: TakePlan; amount: number }) {
  const { state: s } = useStore();
  const rows = s.vaults
    .filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && v.maturity === due)
    .map((v) => {
      const fill = plan.fills.find((f) => f.vaultId === v.id);
      const skip = plan.skips.find((k) => k.vaultId === v.id);
      return {
        v,
        fill,
        why: fill ? null : (skip?.reason ?? lendingBlock(s, v, market) ?? 'Not needed: the cheaper Vaults cover it'),
        rate: fill ? fill.borrowerRate : borrowerQuote(s, v),
        free: lendable(v),
        maxLtv: v.settings.markets[market]!.maxLtv,
      };
    })
    .sort((a, b) => Number(!!b.fill) - Number(!!a.fill) || a.rate - b.rate);
  const used = rows.filter((r) => r.fill).length;
  return (
    <div className="vsplit" data-tour="borrow-vaults">
      <div className="vsplit-head" role="row">
        <span>Credit vault</span>
        <span>Free to lend <Hint tip="vs-free" /></span>
        <span>Rate <Hint tip="vs-rate" /></span>
        <span>Max LTV <Hint tip="vs-maxltv" /></span>
        <span>You take <Hint tip="vs-take" /></span>
      </div>
      {rows.map((r) => (
        <div key={r.v.id} className={`vsplit-row${r.fill ? ' is-used' : ''}`} role="row">
          <span className="vsplit-vault">
            <span className={`vsplit-dot${r.fill ? ' on' : ''}`} aria-hidden />
            <span>
              <span className="pcell-top">{r.v.name}</span>
              <span className="pcell-sub">{r.v.kind === 'pool' ? 'Pool Vault' : 'Private Vault'}</span>
            </span>
          </span>
          <span className="vsplit-num" data-label="Free">{money(r.free, asset, { cents: false })}</span>
          <span className="vsplit-num" data-label="Rate">{pct(r.rate)}</span>
          <span className="vsplit-num" data-label="Max LTV">{Math.round(r.maxLtv * 100)}%</span>
          <span className="vsplit-num vsplit-take" data-label="You take">
            {r.fill ? money(r.fill.amount, asset) : <span className="muted small">{r.why}</span>}
          </span>
        </div>
      ))}
      <p className="vsplit-foot">
        {used > 1
          ? `Your ${money(amount, asset)} comes from ${used} Vaults, at ${pct(plan.avgBorrowerRate)} on average. All of it is due on ${weekday(due)}.`
          : `One Vault lends all of your ${money(amount, asset)}.`}
      </p>
    </div>
  );
}
