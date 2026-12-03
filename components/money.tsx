'use client';

import { useState } from 'react';
import { advanceTo, repay, requestWithdraw, withdrawBalance } from '@/lib/sim/engine.ts';
import { YOU, deposits, myHistory, myLoans, nextDate, paidByIfAskedNow, walletDollars, type Deposit, type MyLoan } from '@/lib/views';
import { day, inDays, money, moment, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { AmountField, Coin, Confirm, Hint, Line, trim } from './ui';

export function Money({ go }: { go: (tab: 'lend' | 'borrow') => void }) {
  const { state: s, act } = useStore();
  const deps = deposits(s);
  const loans = myLoans(s);
  const history = myHistory(s);
  const next = nextDate(s);
  const lent = deps.reduce((a, d) => a + (d.value + d.ready) * s.prices[d.asset], 0);
  const owed = loans.reduce((a, l) => a + l.owed * s.prices[l.asset], 0);

  const skip = (to: number) =>
    act((st) => advanceTo(st, to), { text: `Skipped to ${moment(to)}. Everything due by then has happened.` });

  return (
    <section className="money" aria-labelledby="money-title">
      <div className="money-head">
        <h2 id="money-title" className="panel-title">
          Your money
          <span className="panel-sub">What you&apos;ve lent and borrowed, and what happens next.</span>
        </h2>
        <div className="stats">
          <Stat label="In your wallet" value={money(walletDollars(s), 'USDC', { cents: false })} />
          <Stat label="Lent out" value={money(lent, 'USDC', { cents: false })} />
          <Stat label="You owe" value={money(owed, 'USDC', { cents: false })} />
        </div>
      </div>

      {next && (
        <div className="next">
          <span>
            <strong>Next date: {weekday(next)}</strong> <span className="muted">({inDays(next, s.now)})</span>
            <span className="muted small"> See what happens without waiting.</span>
          </span>
          <button type="button" className="btn btn-ghost" onClick={() => skip(next)}>
            Skip to {day(next)} →
          </button>
        </div>
      )}

      {!deps.length && !loans.length && (
        <div className="empty">
          <p>Nothing yet. Lend or borrow to start.</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={() => go('lend')}>
              Lend
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => go('borrow')}>
              Borrow
            </button>
          </div>
        </div>
      )}

      {loans.length > 0 && (
        <div className="group">
          <h3 className="group-title">Loans</h3>
          {loans.map((l) => (
            <LoanCard key={l.loan.id} l={l} onSkip={skip} />
          ))}
        </div>
      )}

      {deps.length > 0 && (
        <div className="group">
          <h3 className="group-title">Lent</h3>
          {deps.map((d) => (
            <DepositCard key={d.vault.id} d={d} onSkip={skip} />
          ))}
        </div>
      )}

      {history.length > 0 && (
        <div className="group">
          <h3 className="group-title">History</h3>
          <ol className="history">
            {history.slice(0, 30).map((e) => (
              <li key={e.id}>
                <span className="muted">{day(e.t)}</span>
                <span>{plain(e.note ?? e.title)}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <p className="muted small reset-note">
        This is a test. <ResetLink />
      </p>
    </section>
  );
}

function ResetLink() {
  const { reset } = useStore();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="link" onClick={() => setAsking(true)}>
        Start over
      </button>
      {asking && (
        <Confirm
          title="Start over?"
          confirm="Start over"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            reset();
          }}
        >
          <p>Your test wallet goes back to its starting balance, and everything you lent and borrowed is cleared.</p>
        </Confirm>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

function LoanCard({ l, onSkip }: { l: MyLoan; onSkip: (t: number) => void }) {
  const { state: s, act } = useStore();
  const [asking, setAsking] = useState(false);
  const { loan, asset } = l;
  const have = s.wallets[YOU]?.[asset] ?? 0;
  const short = have < l.owed - 1e-6;
  const room = Math.min(1, l.ltv / loan.liqLtv);
  return (
    <article className={`card${l.overdue ? ' card-due' : ''}`}>
      <div className="card-top">
        <div className="card-name">
          <Coin asset={asset} size={28} />
          <div>
            <p className="card-title">{money(l.owed, asset)} owed</p>
            <p className="muted small">
              {pct(loan.borrowerRate)} fixed · from {l.vault.name}
            </p>
          </div>
        </div>
        <div className="card-date">
          <span className="muted small">{l.overdue ? 'Was due' : 'Due'}</span>
          <strong>{weekday(loan.due)}</strong>
          <span className="muted small">{inDays(loan.due, s.now)}</span>
        </div>
      </div>
      {l.overdue && (
        <p className="card-alert">
          Due now. Repay by {moment(l.lastDay)}, or what you put up is sold to repay it.
        </p>
      )}
      <div className="card-ltv">
        <div className="bar" aria-hidden>
          <span style={{ width: `${room * 100}%` }} className={room > 0.85 ? 'bar-hot' : undefined} />
        </div>
        <p className="muted small">
          {money(loan.collateral, loan.market)} locked · borrowing {Math.round(l.ltv * 100)}% of its value · sold at {Math.round(loan.liqLtv * 100)}%{' '}
          <Hint>If what you put up falls in value until the loan is this share of it, some of it is sold to repay the loan.</Hint>
        </p>
      </div>
      <div className="card-actions">
        {!l.overdue && (
          <button type="button" className="btn btn-ghost" onClick={() => onSkip(loan.due)}>
            Skip to due date
          </button>
        )}
        <button type="button" className="btn btn-primary" disabled={short} onClick={() => setAsking(true)} title={short ? `Your wallet has ${money(have, asset)}` : undefined}>
          Repay {money(l.owed, asset)}
        </button>
      </div>
      {short && <p className="muted small">Your wallet has {money(have, asset)}. Skip ahead on a deposit, or start over, to top it up.</p>}
      {asking && (
        <Confirm
          title={`Repay ${money(l.owed, asset)}?`}
          confirm="Repay"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            act((st) => repay(st, YOU, loan.id, l.owed + 1e-6), {
              text: `Repaid. ${money(loan.collateral, loan.market)} is back in your wallet.`,
            });
          }}
        >
          <Line label="You pay" value={money(l.owed, asset)} />
          <Line label="You get back" value={money(loan.collateral, loan.market)} />
          <p className="dialog-note">The loan closes. There is no charge for repaying early.</p>
        </Confirm>
      )}
    </article>
  );
}

function DepositCard({ d, onSkip }: { d: Deposit; onSkip: (t: number) => void }) {
  const { state: s, act } = useStore();
  const [taking, setTaking] = useState(false);
  const [text, setText] = useState('');
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const free = Math.max(0, d.value - d.leaving);
  const payBy = paidByIfAskedNow(s, d.vault);
  return (
    <article className="card">
      <div className="card-top">
        <div className="card-name">
          <Coin asset={d.asset} size={28} />
          <div>
            <p className="card-title">{money(d.value, d.asset)}</p>
            <p className="muted small">
              in {d.vault.name} · about {pct(d.apr)} a year
            </p>
          </div>
        </div>
        <div className="card-date">
          <span className="muted small">Round ends</span>
          <strong>{weekday(d.vault.maturity)}</strong>
          <span className="muted small">{inDays(d.vault.maturity, s.now)}</span>
        </div>
      </div>

      {d.leaving > 1e-6 && (
        <p className="card-info">
          Taking out {money(d.leaving, d.asset)}. Paid by {d.leavingBy ? moment(d.leavingBy) : 'the end of the round'}, as loans are repaid.
        </p>
      )}
      {d.ready > 1e-6 && (
        <div className="card-ready">
          <span>
            <strong>{money(d.ready, d.asset)}</strong> is ready to move to your wallet.
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => act((st) => withdrawBalance(st, d.vault.id, YOU), { text: `Done. ${money(d.ready, d.asset)} is in your wallet.` })}
          >
            Move to wallet
          </button>
        </div>
      )}

      {taking ? (
        <div className="take">
          <AmountField id={`take-${d.vault.id}`} label="Amount to take out" value={text} onChange={setText} asset={d.asset} max={free} />
          <div className="card-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setTaking(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={!(amount > 0) || amount > free + 1e-6} onClick={() => setAsking(true)}>
              Ask to take out {amount > 0 ? money(amount, d.asset) : ''}
            </button>
          </div>
        </div>
      ) : (
        <div className="card-actions">
          {d.leavingBy ? (
            <button type="button" className="btn btn-ghost" onClick={() => onSkip(d.leavingBy!)}>
              Skip to payout
            </button>
          ) : (
            <button type="button" className="btn btn-ghost" onClick={() => onSkip(d.vault.maturity)}>
              Skip to round end
            </button>
          )}
          {free > 1e-6 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setText(trim(free));
                setTaking(true);
              }}
            >
              Take out
            </button>
          )}
        </div>
      )}
      {asking && (
        <Confirm
          title={`Take out ${money(amount, d.asset)}?`}
          confirm="Confirm"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            const ok = act((st) => requestWithdraw(st, d.vault.id, YOU, Math.min(amount, free)), {
              text: `Asked. ${money(amount, d.asset)} will be paid as the Vault's loans are repaid.`,
            });
            if (ok) setTaking(false);
          }}
        >
          <Line label="Amount" value={money(amount, d.asset)} />
          <Line label="From" value={d.vault.name} />
          <Line label="Paid by" value={moment(payBy)} />
          <p className="dialog-note">
            Most of the Vault&apos;s money is out on loans, so you&apos;re paid as those are repaid, at the latest by {moment(payBy)}. Once asked, it
            can&apos;t be undone.
          </p>
        </Confirm>
      )}
    </article>
  );
}

/** The engine's own words, with its shorthand spelled out. */
function plain(text: string): string {
  return text.replace(/ of P0 debt to a fixed rate/, ' Project 0 loan to a fixed rate').replace(/\bP0\b/g, 'Project 0');
}
