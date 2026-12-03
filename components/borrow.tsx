'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AssetId, MarketId } from '@/lib/sim/types.ts';
import { convert, take } from '@/lib/sim/engine.ts';
import { ANY_RATE, COLLATERALS, LOAN_ASSETS, YOU, bestMaxLtv, borrowOptions, defaultOption, fixOptions, p0Loan, salePrice, walletOf } from '@/lib/views';
import { day, inDays, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { AmountField, Coin, Confirm, Hint, Line, trim, unit } from './ui';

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

  const amount = parseAmount(amountText);
  const price = (a: MarketId) => s.prices[a];
  const collaterals = COLLATERALS.filter((c) => c !== asset);

  // What you put up follows the amount, at half its value, until you change it yourself.
  useEffect(() => {
    if (collEdited) return;
    const need = (amount * price(asset)) / price(market) / START_LTV;
    setCollText(need > 0 ? trim(Math.ceil(need * 1000) / 1000) : '');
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
            <span className="step-n">1</span>What do you want to borrow?
          </p>
          <div className="tiles">
            {LOAN_ASSETS.map((a) => (
              <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                <Coin asset={a} size={28} />
                <span className="tile-name">{unit(a)}</span>
              </button>
            ))}
          </div>
          <AmountField id="borrow-amount" label="Amount to borrow" value={amountText} onChange={setAmountText} asset={asset} />
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">2</span>What will you put up?
            <Hint>It&apos;s locked until you repay, and keeps earning in Project 0 while it is.</Hint>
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
            <Hint>Each date is the end of a Vault&apos;s round. A later date usually costs a little more a year.</Hint>
          </p>
          {options.length ? (
            <div className="offers" role="radiogroup" aria-label="Due date">
              {options.map((o) => (
                <button key={o.due} type="button" role="radio" aria-checked={o === option} className="offer" onClick={() => setDue(o.due)}>
                  <span className="offer-date">
                    <span className="cal">
                      <span>{new Date(o.due).toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }).toUpperCase()}</span>
                      <strong>{new Date(o.due).getUTCDate()}</strong>
                    </span>
                    <span>
                      {weekday(o.due)}
                      <span className="muted small">{inDays(o.due, s.now)}</span>
                    </span>
                  </span>
                  <span className="offer-rate">
                    {pct(o.rate)}
                    {o.rate === lowest && <span className="badge">Lowest rate</span>}
                  </span>
                  <span className="offer-cost">costs {money(o.interest + o.plan.fee, asset)}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className="empty-line">{problem ?? 'No dates available.'}</p>
          )}
        </div>
      </div>

      <aside className="summary" aria-label="What it costs">
        <p className="summary-kicker">You get</p>
        <p className="summary-big">{option ? money(option.receive, asset) : money(0, asset)}</p>
        {option && (
          <>
            <Line label="Fixed rate" value={`${pct(option.rate)} a year`} tone="pos" />
            <Line label="Opening fee" value={money(option.plan.fee, asset)} />
            <Line label={`You repay by ${weekday(option.due)}`} value={money(option.repay, asset)} strong />
            <Line label="Locked until then" value={money(collateral, market)} />
            <p className="summary-note">
              If {unit(market)} falls to {money(sell, 'USDC')} ({Math.round(drop * 100)}% lower), some of it is sold to repay the loan. Miss the due date by
              more than a day and it is sold too.
            </p>
          </>
        )}
        {problem && amount > 0 && <p className="summary-problem">{problem}</p>}
        <button type="button" className="btn btn-primary btn-block" disabled={!!problem} onClick={() => setAsking(true)}>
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
        <button type="button" className="btn btn-primary" disabled={!!problem} onClick={() => setAsking(true)}>
          Borrow
        </button>
      </div>

      {asking && option && (
        <Confirm
          title={`Borrow ${money(amount, asset)}?`}
          confirm="Confirm"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            act((st) => take(st, market, YOU, amount, ANY_RATE, collateral, { asset, due: option.due }), {
              text: `Done. ${money(option.receive, asset)} is in your wallet at ${pct(option.rate)}, fixed until ${day(option.due)}.`,
              action: { label: 'See it', run: onDone },
            });
          }}
        >
          <Line label="You get" value={money(option.receive, asset)} />
          <Line label="Fixed rate" value={`${pct(option.rate)} a year`} />
          <Line label={`You repay by ${weekday(option.due)}`} value={money(option.repay, asset)} />
          <Line label="Locked until then" value={money(collateral, market)} />
          <p className="dialog-note">
            Repay by {weekday(option.due)}. After one extra day, what you put up is sold to repay the loan.
          </p>
        </Confirm>
      )}
    </section>
  );
}

/** Shown only when you already owe Project 0 at a rate that moves. */
function FixRate({ onDone }: { onDone: () => void }) {
  const { state: s, act } = useStore();
  const loan = p0Loan(s);
  const options = useMemo(() => fixOptions(s), [s]);
  const [open, setOpen] = useState(false);
  const [due, setDue] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  if (!loan || !options.length) return null;
  const pick = options.find((o) => o.due === due) ?? options.find((o) => o.fixedCost < o.variableCost) ?? options[0];
  const saves = pick.variableCost - pick.fixedCost;

  return (
    <section className="fix" aria-labelledby="fix-title">
      <div className="fix-head">
        <div>
          <h2 id="fix-title" className="fix-title">
            You owe {money(loan.debt, loan.asset)} on Project 0 at {pct(loan.rate)}
          </h2>
          <p className="muted">That rate can change every hour. Lock it instead, without paying the loan off first.</p>
        </div>
        {!open && (
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            Fix my rate
          </button>
        )}
      </div>
      {open && (
        <div className="fix-body">
          <p className="step-label">Fixed until</p>
          <div className="choices" role="radiogroup" aria-label="Fixed until">
            {options.map((o) => (
              <button key={o.due} type="button" role="radio" aria-checked={o === pick} className="choice" onClick={() => setDue(o.due)}>
                <span className="choice-label">{day(o.due)}</span>
                <span className="choice-hint">{pct(o.rate)}</span>
              </button>
            ))}
          </div>
          <p className="fix-compare">
            Until {day(pick.due)}, the fixed loan costs <strong>{money(pick.fixedCost, loan.asset)}</strong> in interest and fees. At today&apos;s moving
            rate the same days cost about <strong>{money(pick.variableCost, loan.asset)}</strong>
            {saves > 0 ? <span className="tone-pos">, so you save about {money(saves, loan.asset)}</span> : <>, so fixing costs a little more for certainty</>}.
          </p>
          <div className="fix-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>
              Not now
            </button>
            <button type="button" className="btn btn-primary" onClick={() => setAsking(true)}>
              Fix {money(loan.debt, loan.asset)} at {pct(pick.rate)}
            </button>
          </div>
        </div>
      )}
      {asking && (
        <Confirm
          title={`Fix your rate at ${pct(pick.rate)}?`}
          confirm="Confirm"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            const ok = act((st) => convert(st, loan.market, YOU, loan.debt, ANY_RATE, loan.collateral, pick.due), {
              text: `Done. Your ${money(loan.debt, loan.asset)} loan is now fixed at ${pct(pick.rate)} until ${day(pick.due)}.`,
              action: { label: 'See it', run: onDone },
            });
            if (ok) setOpen(false);
          }}
        >
          <Line label="Loan" value={money(loan.debt, loan.asset)} />
          <Line label="New rate" value={`${pct(pick.rate)} fixed`} />
          <Line label="Repay by" value={weekday(pick.due)} />
          <Line label="Stays locked" value={money(loan.collateral, loan.market)} />
          <p className="dialog-note">Your Project 0 loan is paid off and replaced by this one in the same step.</p>
        </Confirm>
      )}
    </section>
  );
}
