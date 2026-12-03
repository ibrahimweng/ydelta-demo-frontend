'use client';

import { useMemo, useState } from 'react';
import { initialState } from '@/lib/sim/seed.ts';
import { borrowOptions, earnedBy, lendChoices } from '@/lib/views';
import { day, money, parseAmount, pct } from '@/lib/format';
import { Coin } from './ui';

/** A worked example on the landing page, priced by the same engine as the app. */
export function Example() {
  const s = useMemo(() => initialState(), []);
  const [mode, setMode] = useState<'lend' | 'borrow'>('lend');
  const [text, setText] = useState('1,000');
  const amount = parseAmount(text);

  const lend = useMemo(() => {
    const term = lendChoices(s, 'USDC').find((t) => t.termDays === 30);
    const o = term?.options.find((x) => x.open);
    return o ? { apr: o.apr, ends: o.ends, earned: earnedBy(s, o.vault, amount) } : null;
  }, [s, amount]);

  const borrow = useMemo(() => {
    const sol = (amount * 2) / s.prices.SOL;
    const o = borrowOptions(s, 'USDC', 'SOL', Math.max(amount, s.fees.minLoan), sol)[0];
    return o ? { ...o, sol } : null;
  }, [s, amount]);

  return (
    <div className="example">
      <div className="example-tabs" role="tablist" aria-label="Example">
        <button type="button" role="tab" aria-selected={mode === 'lend'} onClick={() => setMode('lend')}>
          Lend
        </button>
        <button type="button" role="tab" aria-selected={mode === 'borrow'} onClick={() => setMode('borrow')}>
          Borrow
        </button>
      </div>
      <label className="example-label" htmlFor="example-amount">
        {mode === 'lend' ? 'If you lend' : 'If you borrow'}
      </label>
      <div className="example-amount">
        <Coin asset="USDC" size={26} />
        <input id="example-amount" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value.replace(/[^0-9.,]/g, ''))} />
        <span className="muted">USDC</span>
      </div>
      {mode === 'lend' && lend && (
        <div className="example-out">
          <p>
            for 30 days at <strong className="tone-pos">{pct(lend.apr)}</strong> a year
          </p>
          <p className="example-big">
            +{money(lend.earned, 'USDC')} <span className="muted">by {day(lend.ends)}</span>
          </p>
          <p className="muted small">Ask for it back any time. You see the latest date you&apos;re paid before you ask.</p>
        </div>
      )}
      {mode === 'borrow' &&
        (amount < s.fees.minLoan ? (
          <div className="example-out">
            <p className="muted">The smallest loan is $1,000.</p>
          </div>
        ) : (
          borrow && (
            <div className="example-out">
              <p>
                against {money(borrow.sol, 'SOL')} at <strong className="tone-pos">{pct(borrow.rate)}</strong> fixed
              </p>
              <p className="example-big">
                {money(borrow.repay, 'USDC')} <span className="muted">to repay by {day(borrow.due)}</span>
              </p>
              <p className="muted small">The rate can&apos;t change before then. Repaying early costs nothing.</p>
            </div>
          )
        ))}
      <div className="example-line" aria-hidden>
        <span className="example-dot" />
        <span className="example-track" />
        <span className="example-dot example-dot-end" />
      </div>
      <div className="example-ends muted small" aria-hidden>
        <span>Today</span>
        <span>{mode === 'lend' ? (lend ? day(lend.ends) : '') : borrow ? day(borrow.due) : ''}</span>
      </div>
    </div>
  );
}
