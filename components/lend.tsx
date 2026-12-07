'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId } from '@/lib/sim/types.ts';
import { deposit } from '@/lib/sim/engine.ts';
import { LOAN_ASSETS, YOU, daysLeft, earnedBy, lendChoices, paidByIfAskedNow, walletOf } from '@/lib/views';
import { day, dollarsShort, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { APR_VARIES, VaultDetails } from './vault-details';
import { useTips } from './tips';
import { AmountSlider, Coin, Confirm, Hint, Line, trim, unit, type Done } from './ui';

const START_AMOUNT: Record<AssetId, number> = { USDC: 1000, SOL: 10, BTC: 0.01, JITOSOL: 5 };

/** Where Lend opens: a coin, a length and a Vault, from All Vaults. */
export interface LendIntent {
  asset: AssetId;
  termDays: number;
  vaultId: string;
}

export function Lend({ onDone, intent }: { onDone: () => void; intent?: LendIntent }) {
  const { state: s, act } = useStore();
  const [asset, setAsset] = useState<AssetId>(intent?.asset ?? 'USDC');
  const [termDays, setTermDays] = useState(intent?.termDays ?? 30);
  const [vaultId, setVaultId] = useState<string | null>(intent?.vaultId ?? null);
  const [amountText, setAmountText] = useState(trim(Math.min(START_AMOUNT[intent?.asset ?? 'USDC'], walletOf(s, intent?.asset ?? 'USDC'))));
  const [asking, setAsking] = useState(false);
  const [doneInfo, setDoneInfo] = useState<Done>({ title: 'Lent' });
  // A new length folds the Vaults shut, then opens them again with the new ones.
  const [pending, setPending] = useState<number | null>(null);
  const fold = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(fold.current), []);
  const pickTerm = (days: number) => {
    if (days === termDays && pending === null) return;
    setPending(days);
    clearTimeout(fold.current);
    fold.current = setTimeout(() => {
      setTermDays(days);
      setVaultId(null);
      setPending(null);
    }, 200);
  };

  const terms = useMemo(() => lendChoices(s, asset), [s, asset]);
  const term = terms.find((t) => t.termDays === termDays) ?? terms[0];
  const choice = term?.options.find((o) => o.vault.id === vaultId) ?? term?.options.find((o) => o.open) ?? term?.options[0];
  const amount = parseAmount(amountText);
  const have = walletOf(s, asset);

  const problem = !choice
    ? 'Nothing to lend into for this asset right now.'
    : !choice.open
      ? 'This Vault is full. Pick another.'
      : amount <= 0
        ? 'Enter how much to lend.'
        : amount > have + 1e-9
          ? `Your wallet has ${money(have, asset)}.`
          : amount > choice.room + 1e-9
            ? `This Vault takes ${money(choice.room, asset)} more.`
            : null;

  const pickAsset = (a: AssetId) => {
    setAsset(a);
    setVaultId(null);
    setAmountText(trim(Math.min(START_AMOUNT[a], walletOf(s, a))));
  };

  // Short of money, or the Vault is short of room: a tip offers the way on.
  const tips = useTips();
  useEffect(() => {
    if (!choice || amount <= 0) return;
    const t = window.setTimeout(() => {
      if (amount > have + 1e-9) tips.once({ kind: 'topup', asset, need: amount });
      else if (!choice.open || amount > choice.room + 1e-9) {
        const alt = terms.flatMap((x) => x.options.map((o) => ({ ...o, termDays: x.termDays }))).filter((o) => o.open && o.room >= amount && o.vault.id !== choice.vault.id).sort((a, b) => b.apr - a.apr)[0];
        if (alt)
          tips.once({
            kind: 'room',
            text: `${choice.vault.name} can't take ${money(amount, asset)}. ${alt.vault.name} can, at an Estimated lending APR of ${pct(alt.apr)}.`,
            action: `Use ${alt.vault.name}`,
            run: () => {
              setTermDays(alt.termDays);
              setVaultId(alt.vault.id);
            },
          });
      }
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, have, choice?.vault.id, choice?.room]);

  const earned = choice ? earnedBy(s, choice.vault, amount) : 0;
  const payBy = choice ? paidByIfAskedNow(s, choice.vault) : 0;

  return (
    <section className="panel" aria-labelledby="lend-title">
      <div className="panel-main">
        <h2 id="lend-title" className="panel-title">
          Lend
          <span className="panel-sub">Lend an asset you don&apos;t need right now, at an Estimated lending APR.</span>
        </h2>

        <div className="step">
          <p className="step-label">
            <span className="step-n">1</span>What do you want to lend? <Hint tip="lend-coin" />
          </p>
          <div className="tiles" data-tour="lend-coin">
            {LOAN_ASSETS.map((a) => (
              <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                <Coin asset={a} size={28} />
                <span className="tile-name">{unit(a)}</span>
                <span className="tile-hint">You have {money(walletOf(s, a), a)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">2</span>Select credit vault
            <Hint tip="lend-vault" />
          </p>
          <div className="terms" data-tour="lend-term">
            {terms.map((t) => {
              // The Vault this tile stands for: the one picked, or the best open one.
              const best = (t.termDays === term?.termDays ? choice : undefined) ?? t.options.find((o) => o.open) ?? t.options[0];
              return (
                <button
                  key={t.termDays}
                  type="button"
                  className="term"
                  aria-pressed={t.termDays === (pending ?? term?.termDays)}
                  disabled={!best.open}
                  onClick={() => pickTerm(t.termDays)}
                >
                  <span className="term-days">{t.termDays}-day term</span>
                  <span className="term-rate">{pct(best.apr)}</span>
                  <span className="term-meta">Estimated lending APR</span>
                  <span className="term-total">{daysLeft(best.ends, s.now)}</span>
                  <span className="term-sub">Matures {weekday(best.ends)}</span>
                  <span className="term-sub">{best.deposited * s.prices[asset] < 0.005 ? 'No capital yet' : `${dollarsShort(best.deposited * s.prices[asset])} in this Vault`}</span>
                </button>
              );
            })}
          </div>
          {term && choice && (
            <div className={`reveal${pending !== null ? ' is-shut' : ''}`} key={`${asset}-${term.termDays}`}>
              <div className="reveal-in">
                {term.options.length > 1 && (
                  <div className="where">
                    <p className="where-head" style={{ '--i': 0 } as React.CSSProperties}>
                      {term.options.length} Vaults with a {term.termDays}-day term
                    </p>
                    <div className="where-list">
                      {term.options.map((o, i) => (
                        <button
                          key={o.vault.id}
                          type="button"
                          className="where-row"
                          style={{ '--i': i + 1 } as React.CSSProperties}
                          aria-pressed={o.vault.id === choice.vault.id}
                          disabled={!o.open}
                          onClick={() => setVaultId(o.vault.id)}
                        >
                          <span className="where-id">
                            <span>{o.vault.name}</span>
                            <span className="muted">Curator {o.curator}</span>
                          </span>
                          <span className="muted where-meta">
                            {o.open ? `Idle venue: ${o.venue} · ${o.deposited * s.prices[asset] < 0.005 ? 'No capital yet' : `${dollarsShort(o.deposited * s.prices[asset])} in it`} · matures ${day(o.ends)}` : 'Full'}
                          </span>
                          <span className="tone-pos">{pct(o.apr)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ '--i': term.options.length + 1 } as React.CSSProperties}>
                  <VaultDetails vault={choice.vault} />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <aside className="summary" aria-label="What you get" data-tour="lend-summary">
        <AmountSlider
          id="lend-amount"
          tour="lend-amount"
          label={
            <>
              You lend <Hint tip="lend-amount" />
            </>
          }
          value={amountText}
          onChange={setAmountText}
          asset={asset}
          max={Math.min(have, choice?.open ? choice.room : have)}
          note={`Your wallet has ${money(have, asset)}.`}
        />
        {choice && amount <= 0 && <p className="muted small">Slide or type an amount to see what it earns.</p>}
        {choice && amount > 0 && (
          <>
            <Line
              label={
                <>
                  Estimated lending APR <Hint tip="lend-rate" />
                </>
              }
              value={pct(choice.apr)}
              tone="pos"
            />
            <p className="line-sub">{APR_VARIES}</p>
            <Line label={<>By maturity, {weekday(choice.ends)} <Hint tip="lend-earned" /></>} value={`about +${money(earned, asset)}`} />
            <Line
              label={
                <>
                  Request withdrawal <Hint tip="lend-takeout" />
                </>
              }
              value="Any time"
            />
            <p className="line-sub">
              Estimated ready to withdraw by {weekday(payBy)}, as loans are repaid or recovered and as liquidity frees up.
            </p>
            <p className="summary-note">
              Borrowers post more collateral than they borrow. If a loan reaches its Liquidation LTV or misses its grace deadline, a keeper sells part of
              its collateral to repay the Vault.
            </p>
          </>
        )}
        {problem && amount > 0 && <p className="summary-problem">{problem}</p>}
        <button type="button" className="btn btn-primary btn-block" data-tour="lend-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {problem && amount <= 0 ? 'Enter an amount' : `Lend ${money(amount, asset)}`}
        </button>
      </aside>

      {/* On a phone the summary is a long scroll down: the button and the one figure that matters stay in reach. */}
      <div className="mobile-cta">
        <span>
          {choice && amount > 0 ? (
            <>
              <strong>about +{money(earned, asset)}</strong> by {day(choice.ends)}
            </>
          ) : (
            'Enter an amount'
          )}
        </span>
        <button type="button" className="btn btn-primary" data-tour="lend-go" disabled={!!problem} onClick={() => setAsking(true)}>
          Lend
        </button>
      </div>

      {asking && choice && (
        <Confirm
          art="lend"
          title="Lend"
          big={money(amount, asset)}
          confirm={`Lend ${money(amount, asset)}`}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            // What the done view says, as it was when you confirmed.
            setDoneInfo({
              title: 'Lent',
              amount: money(amount, asset),
              text: `At an Estimated lending APR of ${pct(choice.apr)}`,
              rows: [
                { label: 'Vault', value: choice.vault.name },
                { label: `By maturity, ${weekday(choice.ends)}`, value: `about +${money(earned, asset)}` },
                { label: 'Request withdrawal', value: 'Any time' },
                { label: 'Ready to withdraw', value: `est. by ${weekday(payBy)}` },
                { label: 'Withdraw to wallet', value: 'Once ready' },
              ],
            });
            return act((st) => deposit(st, choice.vault.id, YOU, amount));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          <Line label={<><Glyph name="vault" size={15} /> Into</>} value={choice.vault.name} />
          <Line label={<><Glyph name="percent" size={15} /> Estimated lending APR</>} value={pct(choice.apr)} tone="pos" />
          <p className="line-sub">{APR_VARIES}</p>
          <Line label={<><Glyph name="calendar-clock" size={15} /> Maturity</>} value={`${weekday(choice.ends)} · ${daysLeft(choice.ends, s.now)}`} />
          <Line label={<><Glyph name="trending-up" size={15} /> Estimated by maturity</>} value={`about +${money(earned, asset)}`} />
          <Line label={<><Glyph name="lock-open" size={15} /> Request withdrawal</>} value="Any time" />
          <Line label={<><Glyph name="wallet" size={15} /> Ready to withdraw</>} value={`est. by ${weekday(payBy)}`} />
          <p className="line-sub">Paid as loans are repaid or recovered and as liquidity frees up. You then Withdraw to wallet.</p>
          <p className="dialog-note">
            Your deposit stays invested across terms until you request a withdrawal. Its exit value can be a little below the displayed value (NAV),
            because loan interest borrowers have not paid yet stays with the remaining lenders.
          </p>
        </Confirm>
      )}
    </section>
  );
}
