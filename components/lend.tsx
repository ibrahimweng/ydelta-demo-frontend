'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { LendChoice } from '@/lib/views';
import type { AssetId } from '@/lib/sim/types.ts';
import { deposit } from '@/lib/sim/engine.ts';
import { LOAN_ASSETS, YOU, daysLeft, earnedBy, lendChoices, paidByIfAskedNow, walletOf } from '@/lib/views';
import { day, dollarsShort, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { APR_VARIES, VaultDetails } from './vault-details';
import { useTips } from './tips';
import { Deck, type DeckStep } from './deck';
import { AmountSlider, Coin, Confirm, Fold, Hint, Line, trim, unit, type Done } from './ui';

const START_AMOUNT: Record<AssetId, number> = { USDC: 1000, SOL: 10, BTC: 0.01, JITOSOL: 5 };

/** Where Lend opens: a coin, a length and a Vault, from All Vaults. */
export interface LendIntent {
  asset: AssetId;
  termDays: number;
  vaultId: string;
}

export function Lend({ onDone, intent, stepped = false }: { onDone: () => void; intent?: LendIntent; stepped?: boolean }) {
  const { state: s, act } = useStore();
  const [asset, setAsset] = useState<AssetId>(intent?.asset ?? 'USDC');
  const [termDays, setTermDays] = useState(intent?.termDays ?? 30);
  const [vaultId, setVaultId] = useState<string | null>(intent?.vaultId ?? null);
  const [amountText, setAmountText] = useState(trim(Math.min(START_AMOUNT[intent?.asset ?? 'USDC'], walletOf(s, intent?.asset ?? 'USDC'))));
  const [asking, setAsking] = useState(false);
  // Simple mode: which step card is open.
  const [at, setAt] = useState(0);
  const [doneInfo, setDoneInfo] = useState<Done>({ title: 'Lent' });
  // A new length swaps the Vault card's contents in place: the card stays, nothing jumps.
  const pickTerm = (days: number) => {
    if (days === termDays) return;
    setTermDays(days);
    setVaultId(null);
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

  // The pieces of the page. Pro shows them all at once; Simple walks through them one card at a time.
  const coinTiles = (
    <div className="tiles tiles-slim" data-tour="lend-coin">
              {LOAN_ASSETS.map((a) => (
                <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                  <Coin asset={a} size={24} />
                  <span className="tile-name">{unit(a)}</span>
                  <span className="tile-hint">{money(walletOf(s, a), a)}</span>
                </button>
              ))}
            </div>
  );
  const termCards = (
    <div className="terms" data-tour="lend-term">
              {terms.map((t) => {
                // The Vault this tile stands for: the one picked, or the best open one.
                const best = (t.termDays === term?.termDays ? choice : undefined) ?? t.options.find((o) => o.open) ?? t.options[0];
                return (
                  <button
                    key={t.termDays}
                    type="button"
                    className="term"
                    aria-pressed={t.termDays === term?.termDays}
                    disabled={!best.open}
                    onClick={() => pickTerm(t.termDays)}
                  >
                    <span className="term-days">{t.termDays}-day term</span>
                    <span className="term-rate">{pct(best.apr)}</span>
                    <span className="term-when">
                      <span>Matures {day(best.ends)}</span>
                      <span className="term-left">{daysLeft(best.ends, s.now)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
  );
  const vaultPick =
    term && choice ? (
      <>
        <VaultPill
              options={term.options}
              picked={choice.vault.id}
              asset={asset}
              termDays={term.termDays}
              onPick={setVaultId}
            />
            <div className="swap" key={`${asset}-${choice.vault.id}`}>
              <VaultDetails vault={choice.vault} head={false} />
            </div>
      </>
    ) : null;
  const amountSlider = (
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
  );
  const earnLead = (
    <div className="sum-lead">
          <span className="summary-kicker">
            {choice ? <>By maturity, {weekday(choice.ends)}</> : 'By maturity'} <Hint tip="lend-earned" />
          </span>
          <strong className="sum-big tone-pos">{choice && amount > 0 ? `+${money(earned, asset)}` : '—'}</strong>
          <span className="sum-sub">{amount > 0 ? 'about, at today\'s Estimated lending APR' : 'Slide or type an amount to see what it earns.'}</span>
        </div>
  );
  const summaryLines = (
    <>
      <Line
          label={
            <>
              Estimated lending APR <Hint tip="lend-rate" />
            </>
          }
          value={choice ? pct(choice.apr) : '—'}
          tone="pos"
        />
        <Line
          label={
            <>
              Request withdrawal <Hint tip="lend-takeout" />
            </>
          }
          value="Any time"
        />
        <Fold label="How it works">
          <p className="line-sub">{APR_VARIES}</p>
          <p className="line-sub">
            {choice ? <>Estimated ready to withdraw by {weekday(payBy)}, </> : 'Withdrawals are paid '}as loans are repaid or recovered and as liquidity frees up.
          </p>
          <p className="summary-note">
            Borrowers post more collateral than they borrow. If a loan reaches its Liquidation LTV or misses its grace deadline, a keeper sells part of its
            collateral to repay the Vault.
          </p>
        </Fold>
    </>
  );
  const problemLine = <p className="summary-problem sum-problem">{problem && amount > 0 ? problem : '\u00a0'}</p>;
  const goButton = (
    <button type="button" className="btn btn-primary btn-block" data-tour="lend-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {problem && amount <= 0 ? 'Enter an amount' : `Lend ${money(amount, asset)}`}
        </button>
  );

  if (stepped) {
    const steps: DeckStep[] = [
      {
        id: 'asset',
        title: 'What do you want to lend?',
        hint: <Hint tip="lend-coin" />,
        answer: `${unit(asset)} · you have ${money(have, asset)}`,
        ok: true,
        body: coinTiles,
      },
      {
        id: 'vault',
        title: 'Pick a term and a Vault',
        hint: <Hint tip="lend-vault" />,
        answer: choice ? `${term?.termDays}-day · ${choice.vault.name} · ${pct(choice.apr)}` : '',
        ok: !!choice?.open,
        why: 'This Vault is full. Pick another.',
        body: (
          <div className="deck-stack">
            {termCards}
            {vaultPick && (
              <div className="vault-pick deck-vault" data-tour="lend-vault">
                {vaultPick}
              </div>
            )}
          </div>
        ),
      },
      {
        id: 'amount',
        title: 'How much?',
        answer: amount > 0 ? money(amount, asset) : '',
        ok: !problem,
        why: problem && amount > 0 ? problem : 'Enter how much to lend.',
        body: (
          <div className="deck-stack">
            {amountSlider}
            {earnLead}
          </div>
        ),
      },
      {
        id: 'review',
        title: 'Check and lend',
        answer: '',
        ok: !problem,
        body: (
          <div className="deck-review" data-tour="lend-summary">
            <div className="review-head">
              <Coin asset={asset} size={32} />
              <span>
                <strong>{money(amount, asset)}</strong>
                <span className="muted">into {choice?.vault.name ?? '—'}</span>
              </span>
            </div>
            {earnLead}
            {summaryLines}
            {problemLine}
            {goButton}
          </div>
        ),
      },
    ];
    return (
      <section className="panel panel-stepped" aria-labelledby="lend-title">
        <div className="panel-col">
          <h2 id="lend-title" className="panel-title deck-title">
            Lend
            <span className="panel-sub">Lend an asset you don&apos;t need right now, at an Estimated lending APR.</span>
          </h2>
          <Deck steps={steps} at={at} onAt={setAt} tour="lend-next" />
        </div>
        <aside className="summary summary-fill" aria-label="What you get" data-tour="lend-summary">
          <p className="summary-kicker">Your lend</p>
          <Line label="Asset" value={unit(asset)} />
          <Line label="Term" value={at >= 1 && term ? `${term.termDays} days` : '—'} />
          <Line label="Vault" value={at >= 1 && choice ? choice.vault.name : '—'} />
          <Line label="Estimated lending APR" value={at >= 1 && choice ? pct(choice.apr) : '—'} tone="pos" />
          <Line label="Amount" value={at >= 2 && amount > 0 ? money(amount, asset) : '—'} />
          <div className="sum-lead">
            <span className="summary-kicker">{choice ? <>By maturity, {weekday(choice.ends)}</> : 'By maturity'}</span>
            <strong className="sum-big tone-pos">{at >= 2 && choice && amount > 0 ? `+${money(earned, asset)}` : '—'}</strong>
          </div>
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

  return (
    <section className="panel" aria-labelledby="lend-title">
      <div className="panel-col">
        <div className="panel-main">
          <h2 id="lend-title" className="panel-title">
            Lend
            <span className="panel-sub">Lend an asset you don&apos;t need right now, at an Estimated lending APR.</span>
          </h2>

          <div className="step">
            <p className="step-label">
              <span className="step-n">1</span>What do you want to lend? <Hint tip="lend-coin" />
            </p>
            {coinTiles}
          </div>

          <div className="step">
            <p className="step-label">
              <span className="step-n">2</span>Select credit vault
              <Hint tip="lend-vault" />
            </p>
            {termCards}
          </div>
        </div>

        {/* The picked term's Vaults: their own card, sliding down under the choices. */}
        {vaultPick && (
          <div className="panel-main vault-pick slide-down" data-tour="lend-vault">
            {vaultPick}
          </div>
        )}
      </div>

      <aside className="summary" aria-label="What you get" data-tour="lend-summary">
        {amountSlider}
        {/* The one figure that matters, then a few short lines. Always the same rows, so nothing jumps. */}
        {earnLead}
        {summaryLines}
        {problemLine}
        {goButton}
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

/**
 * The picked Vault, as a pill. Tap it and every Vault with this term drops
 * down over the page (it does not push anything), each with its APR.
 */
function VaultPill({
  options,
  picked,
  asset,
  termDays,
  onPick,
}: {
  options: LendChoice[];
  picked: string;
  asset: AssetId;
  termDays: number;
  onPick: (id: string) => void;
}) {
  const { state: s } = useStore();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  const cur = options.find((o) => o.vault.id === picked) ?? options[0];
  const many = options.length > 1;
  return (
    <div className="vpill-row">
      <div className="vpill-wrap" ref={box}>
        <button
          type="button"
          className="vpill"
          aria-haspopup="listbox"
          aria-expanded={open}
          disabled={!many}
          onClick={() => setOpen((x) => !x)}
        >
          <Coin asset={asset} size={22} />
          <span className="vpill-name">
            <strong>{cur.vault.name}</strong>
            <span className="muted">Curator {cur.curator}</span>
          </span>
          {many && <Glyph name="chevron-down" size={16} />}
        </button>
        <div className={`vmenu${open ? ' is-open' : ''}`} role="listbox" aria-label={`Vaults with a ${termDays}-day term`}>
          {options.map((o) => (
            <button
              key={o.vault.id}
              type="button"
              role="option"
              aria-selected={o.vault.id === picked}
              className="vmenu-row"
              disabled={!o.open}
              tabIndex={open ? 0 : -1}
              onClick={() => {
                onPick(o.vault.id);
                setOpen(false);
              }}
            >
              <span className="vmenu-id">
                <strong>{o.vault.name}</strong>
                <span className="muted">
                  {o.open
                    ? `${o.venue} · ${o.deposited * s.prices[asset] < 0.005 ? 'no capital yet' : `${dollarsShort(o.deposited * s.prices[asset])} in it`} · matures ${day(o.ends)}`
                    : 'Full'}
                </span>
              </span>
              <span className="tone-pos vmenu-apr">{pct(o.apr)}</span>
            </button>
          ))}
        </div>
      </div>
      <span className="vpill-count muted">
        {many ? `${options.length} Vaults with a ${termDays}-day term` : `The only ${termDays}-day Vault`}
      </span>
    </div>
  );
}
