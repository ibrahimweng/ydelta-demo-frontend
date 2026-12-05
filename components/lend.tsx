'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId } from '@/lib/sim/types.ts';
import { deposit } from '@/lib/sim/engine.ts';
import { LOAN_ASSETS, YOU, earnedBy, lendChoices, paidByIfAskedNow, walletOf } from '@/lib/views';
import { day, dollarsShort, inDays, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { VaultDetails } from './vault-details';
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
    ? 'Nothing to lend into for this coin right now.'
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
            text: `${choice.vault.name} can't take ${money(amount, asset)}. ${alt.vault.name} can, at ${pct(alt.apr)}.`,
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
          <span className="panel-sub">Earn a rate on money you don&apos;t need right now.</span>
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
                  <span className="term-days">{t.termDays} days</span>
                  <span className="term-rate">{pct(best.apr)}</span>
                  <span className="term-meta">a year · ends {day(best.ends)}</span>
                  <span className="term-total">{dollarsShort(best.deposited * s.prices[asset])} in this Vault</span>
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
                      {term.options.length} Vaults for {term.termDays} days
                      <span className="muted"> · each is its own Credit Vault, named for where its waiting money earns</span>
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
                          <span>{o.venue}</span>
                          <span className="muted">{o.open ? `${dollarsShort(o.deposited * s.prices[asset])} in it · ends ${day(o.ends)}` : 'Full'}</span>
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
                  Rate <Hint tip="lend-rate" />
                </>
              }
              value={`about ${pct(choice.apr)} a year`}
              tone="pos"
            />
            <Line label={<>By {weekday(choice.ends)} <Hint tip="lend-earned" /></>} value={`about +${money(earned, asset)}`} />
            <Line
              label={
                <>
                  Taking it out <Hint tip="lend-takeout" />
                </>
              }
              value={`paid by ${day(payBy)}`}
            />
            <p className="summary-note">
              Borrowers put up more than they borrow. If what they put up loses too much value, it is sold to repay the Vault.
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
              text: `Earning about ${pct(choice.apr)} a year`,
              rows: [
                { label: 'Vault', value: choice.vault.name },
                { label: `By ${day(choice.ends)}`, value: `about +${money(earned, asset)}` },
                { label: 'Take it out', value: `any time, paid by ${day(payBy)}` },
              ],
            });
            return act((st) => deposit(st, choice.vault.id, YOU, amount));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          <Line label={<><Glyph name="vault" size={15} /> Into</>} value={choice.vault.name} />
          <Line label={<><Glyph name="percent" size={15} /> Rate</>} value={`about ${pct(choice.apr)} a year`} tone="pos" />
          <Line label={<><Glyph name="trending-up" size={15} /> By {day(choice.ends)}</>} value={`about +${money(earned, asset)}`} />
          <Line label={<><Glyph name="lock-open" size={15} /> Take it out</>} value={`any time, paid by ${day(payBy)}`} />
        </Confirm>
      )}
    </section>
  );
}

