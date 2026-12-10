'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId, MarketId, TakePlan } from '@/lib/sim/types.ts';
import { EARLY_REPAY_SHARE, assetOf, borrow, borrowerQuote, convert, graceEnd, lendable, lendingBlock, nowQuote, p0BankFor, type RestMode } from '@/lib/sim/engine.ts';
import { DAY } from '@/lib/sim/rates.ts';
import { ANY_RATE, COLLATERALS, LOAN_ASSETS, YOU, bestMaxLtv, borrowOptions, defaultOption, fixOptions, offerOdds, p0Loan, salePrice, walletOf } from '@/lib/views';
import { day, deadline, inDays, money, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { useTips } from './tips';
import { Deck, type DeckStep } from './deck';
import { AmountField, AmountSlider, Coin, Confirm, Fold, Hint, Line, trim, unit, type Done } from './ui';

/** What a new loan starts at: half of what you put up, well inside every Vault's limit. */
const START_LTV = 0.5;
const START_AMOUNT: Record<AssetId, number> = { USDC: 2000, SOL: 10, BTC: 0.02, JITOSOL: 10 };

/** An LTV as a whole percent: 68%. */
const ltvPct = (n: number) => `${Math.round(n * 100)}%`;
/** A fee share as a short percent: 2%, 0.5%. */
const feePct = (n: number) => `${+(n * 100).toFixed(2)}%`;
/** The early repayment fee, in words: "half" at the demo's 50%. */
const earlyShare = EARLY_REPAY_SHARE === 0.5 ? 'half' : feePct(EARLY_REPAY_SHARE);

export function Borrow({ onDone, stepped = false }: { onDone: () => void; stepped?: boolean }) {
  return (
    <>
      <FixRate onDone={onDone} />
      <NewLoan onDone={onDone} stepped={stepped} />
    </>
  );
}

function NewLoan({ onDone, stepped = false }: { onDone: () => void; stepped?: boolean }) {
  // Simple mode: which step card is open.
  const [stepAt, setStepAt] = useState(0);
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
  // What happens to the part the Vaults can't lend: as the live program, a variable P0 borrow by default.
  const [restMode, setRestMode] = useState<RestMode>('variable');
  const [capPick, setCapPick] = useState<number | null>(null);
  const [ends, setEnds] = useState<'1d' | '7d' | 'due'>('7d');

  const amount = parseAmount(amountText);
  const price = (a: MarketId) => s.prices[a];
  const collaterals = COLLATERALS.filter((c) => c !== asset);

  // Collateral follows the amount, at half its value, until you change it yourself.
  // Past what your wallet holds at half, it posts all of it, as long as that is within the most any Vault lends.
  useEffect(() => {
    if (collEdited) return;
    const value = (amount * price(asset)) / price(market);
    const half = Math.ceil((value / START_LTV) * 1000) / 1000;
    const top = bestMaxLtv(s, asset, market);
    const wallet = walletOf(s, market);
    const need = half <= wallet || top <= 0 || value / top > wallet ? half : wallet;
    setCollText(need > 0 ? trim(need) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, asset, market, collEdited, walletOf(s, market)]);

  const collateral = parseAmount(collText);
  const haveColl = walletOf(s, market);
  const options = useMemo(() => borrowOptions(s, asset, market, amount, collateral), [s, asset, market, amount, collateral]);
  const option = options.find((o) => o.due === due) ?? defaultOption(options, s.now);
  const full = options.filter((o) => !o.unfilled);
  const lowest = full.length ? Math.min(...full.map((o) => o.rate)) : -1;
  const collValue = collateral * price(market);
  const ltv = collValue > 0 ? (amount * price(asset)) / collValue : 0;
  // The selected quote's Maximum borrowing LTV: the summary, the slider's Max and the check below all use it.
  const maxLtv = option ? option.maxLtv : bestMaxLtv(s, asset, market);
  const minLoan = s.fees.minLoan / price(asset);
  // The slider's end: the most this quote lends against your collateral (or could, from your wallet).
  const backing = collEdited ? collateral : haveColl;
  const maxBorrow = maxLtv > 0 ? Math.floor(((backing * price(market) * maxLtv) / price(asset)) * 100) / 100 : 0;

  const unfilled = option?.unfilled ?? 0;
  const filled = option?.filled ?? 0;
  const p0 = p0BankFor(s, YOU, asset);
  const quoteNow = option ? nowQuote(s, asset, market, option.due) : null;
  const rateCap = capPick ?? (quoteNow !== null ? Math.ceil(quoteNow * 1000 - 1e-6) / 1000 : 0.06);
  const odds = option ? offerOdds(s, asset, market, option.due, rateCap) : { word: '', tone: 'neg' as const, now: null };
  const expires = ends === '1d' ? s.now + DAY : ends === '7d' ? s.now + 7 * DAY : null;
  const mode: RestMode = unfilled ? restMode : 'drop';
  const restProblem = !unfilled
    ? null
    : mode === 'variable' && p0.why
      ? p0.why
      : mode === 'offer' && unfilled < minLoan - 1e-9
        ? `An offer must be at least ${money(minLoan, asset)}.`
        : mode === 'drop' && !(filled > 0)
          ? 'No Vault has money for this date. Borrow it at a Variable APR, or post an offer.'
          : null;
  // What lands in your wallet now, and what stays locked.
  const getNow = (option?.receive ?? 0) + (mode === 'variable' ? unfilled : 0);
  const lockedNow = amount > 0 ? collateral * ((filled + (mode === 'drop' ? 0 : unfilled)) / amount) : 0;
  // The principal borrowed now. The headline and the button both name it.
  const borrowedNow = filled + (mode === 'variable' ? unfilled : 0);
  const goLabel =
    mode === 'offer' ? (filled > 0 ? `Borrow ${money(filled, asset)}, offer the rest` : `Post offer at ${pct(rateCap)}`) : mode === 'drop' && unfilled ? `Borrow ${money(filled, asset)}` : `Borrow ${money(amount, asset)}`;

  const problem =
    amount <= 0
      ? 'Enter how much to borrow.'
      : amount < minLoan - 1e-9
        ? `The smallest loan is ${money(minLoan, asset)}.`
        : collateral > haveColl + 1e-9
          ? `Your wallet has ${money(haveColl, market)}.`
          : maxLtv > 0 && ltv > maxLtv + 1e-9
            ? `Add collateral. This quote's Maximum borrowing LTV is ${ltvPct(maxLtv)}.`
            : !option
              ? 'No Vault lends against this asset right now. Try another.'
              : restProblem;

  // Short of collateral, or the date can't lend it all while another can: a tip offers the way on.
  const tips = useTips();
  const fullAlt = unfilled > 0 ? options.find((o) => !o.unfilled) : undefined;
  useEffect(() => {
    if (amount <= 0) return;
    const t = window.setTimeout(() => {
      if (collateral > haveColl + 1e-9) tips.once({ kind: 'topup', asset: market, need: collateral });
      else if (fullAlt && option)
        tips.once({
          kind: 'room',
          text: `${filled > 0 ? `Vaults maturing ${day(option.due)} can lend ${money(filled, asset)} of it.` : `Vaults maturing ${day(option.due)} have nothing to lend now.`} Vaults maturing ${day(fullAlt.due)} can lend all of it, at a ${pct(fullAlt.rate)} Fixed APR.`,
          action: `Pick ${day(fullAlt.due)}`,
          run: () => setDue(fullAlt.due),
        });
    }, 700);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amount, collateral, haveColl, market, option?.due, fullAlt?.due]);

  // The collateral behind the fixed part, and the price at which that part reaches its Liquidation LTV.
  const fixedColl = amount > 0 ? collateral * (filled / amount) : 0;
  const sell = option ? salePrice(s, asset, option.repay, fixedColl, option.liqLtv) : 0;
  const drop = sell > 0 ? 1 - sell / price(market) : 0;

  const pickAsset = (a: AssetId) => {
    setAsset(a);
    if (a === market) setMarket(a === 'SOL' ? 'USDC' : 'SOL');
    setAmountText(trim(START_AMOUNT[a]));
    setCollEdited(false);
    setDue(null);
    setCapPick(null);
  };

  const liq = option?.liqLtv ?? 0;
  const ltvTone = ltv <= 0 ? '' : maxLtv > 0 && ltv > maxLtv + 1e-9 ? 'neg' : maxLtv > 0 && ltv > maxLtv * 0.85 ? 'warn' : 'pos';
  // The meter's scale: a little past the Liquidation LTV, so all three marks fit.
  const scale = Math.max(liq || maxLtv || 0.8, ltv, 0.01) * 1.12;
  const at = (x: number) => `${Math.min(100, (x / scale) * 100)}%`;

  // The pieces of the page. Pro shows them all at once; Simple walks through them one card at a time.
  const coinTiles = (
    <div className="tiles tiles-slim" data-tour="borrow-coin">
              {LOAN_ASSETS.map((a) => (
                <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                  <Coin asset={a} size={24} />
                  <span className="tile-name">{unit(a)}</span>
                  <span className="tile-hint">Repay in {unit(a)}</span>
                </button>
              ))}
            </div>
  );
  const ltvLead = (
    <div className="ltv-lead">
              <div className="ltv-top">
                <span className="ltv-cell">
                  <span className="vdetail-k">Your LTV</span>
                  <strong className={`ltv-big${ltvTone ? ` tone-${ltvTone}` : ''}`}>{ltv > 0 ? `${Math.round(ltv * 100)}%` : '—'}</strong>
                </span>
                <span className="ltv-cell ltv-worth">
                  <span className="vdetail-k">Collateral worth</span>
                  <strong>{collateral > 0 ? money(collValue, 'USDC', { cents: false }) : '—'}</strong>
                </span>
              </div>
              <div className="ltv-meter" aria-hidden>
                <span className={`ltv-fill${ltvTone ? ` ltv-fill-${ltvTone}` : ''}`} style={{ width: at(ltv) }} />
                {maxLtv > 0 && <span className="ltv-mark" style={{ left: at(maxLtv) }} />}
                {liq > 0 && <span className="ltv-mark ltv-mark-liq" style={{ left: at(liq) }} />}
              </div>
              <div className="ltv-keys">
                {maxLtv > 0 && (
                  <span>
                    <i className="ltv-dot" /> Maximum borrowing LTV {ltvPct(maxLtv)}
                  </span>
                )}
                {liq > 0 && (
                  <span>
                    <i className="ltv-dot ltv-dot-liq" /> Liquidation LTV {ltvPct(liq)}
                  </span>
                )}
              </div>
            </div>
  );
  const collTiles = (
    <div className="tiles tiles-slim">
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
                  <span className="tile-hint">{money(walletOf(s, c), c)}</span>
                </button>
              ))}
            </div>
  );
  const collField = (
    <AmountField
              id="borrow-collateral"
              label="Collateral amount"
              value={collText}
              onChange={(v) => {
                setCollEdited(true);
                setCollText(v);
              }}
              asset={market}
              max={haveColl}
            />
  );
  const collHow = (
    <p className="coll-how">
              <Glyph name="lock" size={15} />
              <span>
                Locked while the loan is open and returned when you repay.
                {liq > 0 ? ` Part of it is sold only if your LTV reaches ${ltvPct(liq)}, or if you miss the grace deadline.` : ''}
              </span>
            </p>
  );
  const dateCards = (
    <>
            {options.length ? (
              <div className="dstrip" role="radiogroup" aria-label="Maturity" data-tour="borrow-dates">
                {options.map((o) => (
                  <button key={o.due} type="button" role="radio" aria-checked={o === option} className="dchip dcard" onClick={() => {
                      setDue(o.due);
                      setCapPick(null);
                    }}>
                    <span className="dchip-rate">{pct(o.rate)}</span>
                    <span className="dchip-date">
                      {day(o.due)} · {inDays(o.due, s.now)}
                    </span>
                    <span className="dchip-cost">
                      {o.unfilled ? (
                        <span className="badge badge-warn">{o.filled > 0 ? `${Math.round((o.filled / amount) * 100)}% from Vaults` : 'Offer or variable'}</span>
                      ) : (
                        `${money(o.interest, asset)} interest`
                      )}
                    </span>
                    {!o.unfilled && o.rate === lowest && <span className="badge">Lowest APR</span>}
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
    </>
  );
  const restBlock = (
    <>
            {option && unfilled > 0 && (
              <div className="rest reveal" key={`${option.due}-${asset}-${market}`} data-tour="borrow-rest">
                <div className="reveal-in">
                  <p className="rest-head" style={{ '--i': 0 } as React.CSSProperties}>
                    {filled > 0 ? (
                      <>
                        Vaults lend <strong>{money(filled, asset)}</strong> for this date. The other <strong>{money(unfilled, asset)}</strong>:
                      </>
                    ) : (
                      <>
                        No Vault has money for this date right now. Your <strong>{money(unfilled, asset)}</strong>:
                      </>
                    )}
                    <Hint tip="borrow-rest" />
                  </p>
                  <div className="rest-choices" role="radiogroup" aria-label="The rest">
                    <button type="button" role="radio" className="choice rest-choice" style={{ '--i': 1 } as React.CSSProperties} aria-checked={restMode === 'variable'} disabled={!!p0.why} onClick={() => setRestMode('variable')}>
                      <span className="rest-title">Borrow it now, variable</span>
                      <span className="rest-sub">{p0.why ?? `${pct(p0.bank!.borrowRate)} Variable APR today on Project 0. Fix it later.`}</span>
                    </button>
                    <button type="button" role="radio" className="choice rest-choice" style={{ '--i': 2 } as React.CSSProperties} aria-checked={restMode === 'offer'} onClick={() => setRestMode('offer')}>
                      <span className="rest-title">Post an offer</span>
                      <span className="rest-sub">Waits for Vaults to lend it, at your rate.</span>
                    </button>
                    <button type="button" role="radio" className="choice rest-choice" style={{ '--i': 3 } as React.CSSProperties} aria-checked={restMode === 'drop'} disabled={!(filled > 0)} onClick={() => setRestMode('drop')}>
                      <span className="rest-title">Only what Vaults have</span>
                      <span className="rest-sub">{filled > 0 ? `Borrow ${money(filled, asset)}.` : 'Vaults have nothing for this date.'}</span>
                    </button>
                  </div>
                  <div className={`fold${restMode === 'offer' ? ' is-open' : ''}`}>
                    <div className="fold-in">
                      <div className="offer-form">
                        <div className="offer-rate-row">
                          <span>
                            Most you&apos;ll pay <Hint tip="b-offer-rate" />
                          </span>
                          <span className="stepper">
                            <button type="button" aria-label="Lower" onClick={() => setCapPick(Math.max(0.001, Math.round((rateCap - 0.001) * 1000) / 1000))}>
                              −
                            </button>
                            <strong className={`tone-${odds.tone}`}>{pct(rateCap)}</strong>
                            <button type="button" aria-label="Higher" onClick={() => setCapPick(Math.min(0.6, Math.round((rateCap + 0.001) * 1000) / 1000))}>
                              +
                            </button>
                          </span>
                        </div>
                        <p className={`offer-odds tone-${odds.tone}`}>
                          <span className="dot" aria-hidden /> {odds.word}
                          {quoteNow !== null && <span className="muted"> · Vaults quote {pct(quoteNow)} now</span>}
                        </p>
                        <div className="offer-ends">
                          <span>
                            Ends <Hint tip="b-offer-ends" />
                          </span>
                          <span className="chips" role="radiogroup" aria-label="Offer ends">
                            {(
                              [
                                ['1d', 'In 1 day'],
                                ['7d', 'In 7 days'],
                                ['due', 'At maturity'],
                              ] as const
                            ).map(([k, label]) => (
                              <button key={k} type="button" role="radio" className="chip" aria-checked={ends === k} onClick={() => setEnds(k)}>
                                {label}
                              </button>
                            ))}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
    </>
  );
  const amountSlider = (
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
          note={maxBorrow > 0 ? `Up to ${money(maxBorrow, asset)} against ${collEdited ? 'this collateral' : `your ${unit(market)}`}, at a ${ltvPct(maxLtv)} Maximum borrowing LTV.` : `You have no ${unit(market)} to use as collateral.`}
        />
  );
  const costLead = (
    <div className="sum-lead">
          <span className="summary-kicker">You receive now</span>
          <strong className="sum-big">{option && amount > 0 ? money(getNow, asset) : '—'}</strong>
          <span className="sum-sub">
            {option && filled > 0 ? (
              <>
                Repay {money(option.repay, asset)}
                {unfilled > 0 ? ' for the fixed part' : ''} by {weekday(option.due)}
              </>
            ) : option && amount > 0 ? (
              'Nothing fixed yet for this date'
            ) : (
              'Pick an amount and a date'
            )}
          </span>
        </div>
  );
  const costLines = (
    <>
      <Line label={<>Fixed APR <Hint tip="b-rate" /></>} value={option && filled > 0 ? pct(option.rate) : '—'} />
        <Line label="Interest to maturity" value={option && filled > 0 ? money(option.interest, asset) : '—'} />
        <Line label={<>Collateral locked <Hint tip="b-locked" /></>} value={option ? money(lockedNow, market) : '—'} />
        {option && unfilled > 0 && (
          <div className="sum-split">
            {filled > 0 && <Line label="From Vaults, Fixed APR" value={money(filled, asset)} />}
            {mode === 'variable' && <Line label="On Project 0, Variable APR" value={`${money(unfilled, asset)} at ${pct(p0.bank?.borrowRate ?? 0)}`} />}
            {mode === 'offer' && <Line label="Offer, waiting" value={`${money(unfilled, asset)} at up to ${pct(rateCap)}`} />}
          </div>
        )}
        <Fold label="How it works">
          {option && filled > 0 ? (
            <>
              <Line label={<>Origination fee <Hint tip="b-fee" /></>} value={`−${money(option.plan.fee, asset)}`} />
              <Line label={<>{unfilled > 0 ? 'Fixed part due' : 'Total due'} {weekday(option.due)} <Hint tip="b-repay" /></>} value={money(option.repay, asset)} />
              <Line label={<>Liquidation LTV <Hint tip="b-sale" /></>} value={ltvPct(option.liqLtv)} />
              <p className="summary-note">
                Reached if {unit(market)} falls to {money(sell, 'USDC')} ({Math.round(drop * 100)}% lower). Repay by the grace deadline, 24 hours after
                maturity, or a keeper sells collateral to repay what is owed.
              </p>
            </>
          ) : (
            <p className="line-sub">Your collateral stays locked until you repay. Your APR is fixed until the date you pick.</p>
          )}
        </Fold>
    </>
  );
  const problemLine = <p className="summary-problem sum-problem">{problem && amount > 0 ? problem : ' '}</p>;
  const goButton = (
    <button type="button" className="btn btn-primary btn-block" data-tour="borrow-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {amount <= 0 ? 'Enter an amount' : goLabel}
        </button>
  );

  if (stepped) {
    const collOk = collateral > 0 && collateral <= haveColl + 1e-9 && !(maxLtv > 0 && ltv > maxLtv + 1e-9);
    const restLabel = mode === 'variable' ? 'Variable APR on Project 0' : mode === 'offer' ? `Offer at up to ${pct(rateCap)}` : `Only ${money(filled, asset)} from Vaults`;
    const steps: DeckStep[] = [
      {
        id: 'what',
        title: 'What do you want to borrow?',
        hint: <Hint tip="borrow-coin" />,
        answer: amount > 0 ? money(amount, asset) : unit(asset),
        ok: amount >= minLoan - 1e-9,
        why: amount <= 0 ? 'Enter how much to borrow.' : `The smallest loan is ${money(minLoan, asset)}.`,
        body: (
          <div className="deck-stack">
            {coinTiles}
            {amountSlider}
          </div>
        ),
      },
      {
        id: 'collateral',
        title: 'What will you use as collateral?',
        hint: <Hint tip="borrow-collateral" />,
        answer: collateral > 0 ? `${money(collateral, market)} · LTV ${Math.round(ltv * 100)}%` : '',
        ok: collOk,
        why: collateral > haveColl + 1e-9 ? `Your wallet has ${money(haveColl, market)}.` : collateral <= 0 ? 'Enter how much collateral to lock.' : `Add collateral. This quote's Maximum borrowing LTV is ${ltvPct(maxLtv)}.`,
        body: (
          <div className="deck-stack" data-tour="borrow-collateral">
            {ltvLead}
            {collTiles}
            {collField}
            {collHow}
          </div>
        ),
      },
      {
        id: 'date',
        title: 'When will you repay?',
        hint: <Hint tip="borrow-date" />,
        answer: option ? (filled > 0 ? `${day(option.due)} · ${pct(option.rate)} Fixed APR` : `${day(option.due)} · no Vault money yet`) : '',
        ok: !!option,
        why: problem ?? 'Pick a date.',
        body: <div className="deck-stack">{dateCards}</div>,
      },
      ...(option && unfilled > 0
        ? [
            {
              id: 'rest',
              title: 'The part Vaults can’t lend',
              hint: <Hint tip="borrow-rest" />,
              answer: restLabel,
              ok: !restProblem,
              why: restProblem,
              body: <div className="deck-stack">{restBlock}</div>,
            },
          ]
        : []),
      {
        id: 'review',
        title: 'Check and borrow',
        answer: '',
        ok: !problem,
        body: (
          <div className="deck-review" data-tour="borrow-summary">
            <div className="review-head">
              <Coin asset={asset} size={32} />
              <span>
                <strong>{money(amount, asset)}</strong>
                <span className="muted">
                  against {money(collateral, market)}
                  {option ? `, due ${weekday(option.due)}` : ''}
                </span>
              </span>
            </div>
            {costLead}
            {costLines}
            {problemLine}
            {goButton}
          </div>
        ),
      },
    ];
    const last = steps.length - 1;
    return (
      <section className="panel panel-stepped" aria-labelledby="borrow-title">
        <div className="panel-col">
          <h2 id="borrow-title" className="panel-title deck-title">
            Borrow
            <span className="panel-sub">Borrow against collateral at an APR fixed for this loan term. A renewal gets a new quote.</span>
          </h2>
          <Deck steps={steps} at={stepAt} onAt={setStepAt} tour="borrow-next" />
        </div>
        <aside className="summary summary-fill" aria-label="What it costs" data-tour="borrow-summary">
          <p className="summary-kicker">Your loan</p>
          <Line label="Borrow" value={amount > 0 ? money(amount, asset) : '—'} />
          <Line label="Collateral" value={stepAt > 0 && collateral > 0 ? money(collateral, market) : '—'} />
          <Line label="LTV" value={stepAt > 0 && ltv > 0 ? `${Math.round(ltv * 100)}%` : '—'} />
          <Line label="Maturity" value={stepAt >= 2 && option ? weekday(option.due) : '—'} />
          <Line label="Fixed APR" value={stepAt >= 2 && option && filled > 0 ? pct(option.rate) : '—'} />
          <div className="sum-lead">
            <span className="summary-kicker">You receive now</span>
            <strong className="sum-big">{stepAt >= 2 && option && amount > 0 ? money(getNow, asset) : '—'}</strong>
          </div>
        </aside>
      <div className="mobile-cta">
        <span>
          {option && !problem ? (
            filled > 0 ? (
              <>
                Repay <strong>{money(option.repay, asset)}</strong> by {day(option.due)}
              </>
            ) : (
              <>
                You get <strong>{money(getNow, asset)}</strong> now
              </>
            )
          ) : (
            problem ?? ''
          )}
        </span>
        <button type="button" className="btn btn-primary" data-tour="borrow-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {mode === 'offer' && !(filled > 0) ? 'Post offer' : 'Borrow'}
        </button>
      </div>

      {asking && option && (
        <Confirm
          art="borrow"
          title={filled > 0 ? 'Borrow' : 'Post an offer'}
          big={money(borrowedNow > 0 ? borrowedNow : unfilled, asset)}
          confirm={goLabel}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            const rows: Done['rows'] = [];
            if (filled > 0) {
              rows.push({ label: 'Fixed APR', value: pct(option.rate) });
              rows.push({ label: unfilled > 0 ? 'Fixed part due' : 'Total due', value: money(option.repay, asset) });
              rows.push({ label: 'Maturity', value: deadline(option.due) });
              rows.push({ label: 'Grace deadline', value: deadline(graceEnd(option.due)) });
            }
            if (unfilled > 0 && mode === 'variable') rows.push({ label: 'On Project 0', value: `${money(unfilled, asset)}, Variable APR` });
            if (unfilled > 0 && mode === 'offer') rows.push({ label: 'Offer waiting', value: `${money(unfilled, asset)} at up to ${pct(rateCap)}` });
            rows.push({ label: 'Collateral locked', value: money(lockedNow, market) });
            setDoneInfo({
              title: getNow > 0 ? 'Borrowed' : 'Offer posted',
              amount: money(borrowedNow > 0 ? borrowedNow : unfilled, asset),
              text:
                getNow > 0
                  ? filled > 0
                    ? `Received ${money(getNow, asset)} after a ${money(option.plan.fee, asset)} origination fee`
                    : `Received ${money(getNow, asset)}`
                  : 'It waits for Vaults to lend it',
              rows,
            });
            return act((st) => borrow(st, market, YOU, amount, collateral, { asset, due: option.due }, { mode, rateCap, expires }));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          {filled > 0 && (
            <>
              <Line label={<><Glyph name="banknote" size={15} /> {unfilled > 0 ? 'Principal from Vaults' : 'Principal'}</>} value={money(filled, asset)} />
              <Line label={<><Glyph name="percent" size={15} /> Origination fee</>} value={`−${money(option.plan.fee, asset)}`} />
              <Line label={<><Glyph name="wallet" size={15} /> You receive</>} value={money(option.receive, asset)} strong />
              <Line label={<><Glyph name="percent" size={15} /> Fixed APR</>} value={pct(option.rate)} tone="pos" />
              <Line label={<><Glyph name="trending-up" size={15} /> Interest to maturity</>} value={money(option.interest, asset)} />
              <Line label={<><Glyph name="coins" size={15} /> Total due at maturity</>} value={money(option.repay, asset)} strong />
            </>
          )}
          {unfilled > 0 && mode === 'variable' && <Line label={<><Glyph name="trending-up" size={15} /> On Project 0</>} value={`${money(unfilled, asset)} at ${pct(p0.bank?.borrowRate ?? 0)} Variable APR`} />}
          {unfilled > 0 && mode === 'offer' && <Line label={<><Glyph name="hourglass" size={15} /> Offer</>} value={`${money(unfilled, asset)} at up to ${pct(rateCap)}`} />}
          <Line label={<><Glyph name="lock" size={15} /> Collateral locked</>} value={money(lockedNow, market)} />
          {filled > 0 ? (
            <>
              <Line label={<><Glyph name="calendar-clock" size={15} /> Maturity</>} value={deadline(option.due)} />
              <Line label={<><Glyph name="clock" size={15} /> Grace deadline</>} value={deadline(graceEnd(option.due))} />
              <p className="line-sub">
                If the loan isn&apos;t repaid by then, a keeper sells only enough collateral to repay what is owed, plus a {feePct(s.fees.keeperFee)} keeper
                fee and a {feePct(s.fees.resolutionFee)} resolution fee. The rest comes back to you.
              </p>
              <Line label={<><Glyph name="gauge" size={15} /> Liquidation LTV</>} value={ltvPct(option.liqLtv)} />
              <p className="line-sub">
                If debt ÷ collateral value reaches it at any time, a keeper sells only enough collateral to bring the loan back to its Maximum borrowing LTV
                of {ltvPct(option.maxLtv)}, plus the same fees.
              </p>
              <p className="dialog-note">Repaying before maturity has an early repayment fee of {earlyShare} the interest left to maturity, paid to lenders.</p>
            </>
          ) : (
            <p className="dialog-note">Cancel the offer any time from the Dashboard. The collateral it locks comes back.</p>
          )}
        </Confirm>
      )}
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="borrow-title">
      <div className="panel-col">
        <div className="panel-main">
          <h2 id="borrow-title" className="panel-title">
            Borrow
            <span className="panel-sub">Borrow against collateral at an APR fixed for this loan term. A renewal gets a new quote.</span>
          </h2>

          <div className="step">
            <p className="step-label">
              <span className="step-n">1</span>What do you want to borrow? <Hint tip="borrow-coin" />
            </p>
            {coinTiles}
          </div>
        </div>

        {/* Collateral: how safe the loan is leads, then what backs it. */}
        <div className="panel-main" data-tour="borrow-collateral">
          <div className="step">
            <p className="step-label">
              <span className="step-n">2</span>What will you use as collateral?
              <Hint tip="borrow-collateral" />
            </p>
            {ltvLead}
            {collTiles}
            {collField}
            {collHow}
          </div>
        </div>

        {/* When you repay: its own card, sliding in under the collateral. */}
        <div className="panel-main slide-down">
          <div className="step">
            <p className="step-label">
              <span className="step-n">3</span>Pick a maturity
              <Hint tip="borrow-date" />
            </p>
            {dateCards}
            {restBlock}
          </div>
        </div>
      </div>

      <aside className="summary" aria-label="What it costs" data-tour="borrow-summary">
        {amountSlider}
        {/* The one figure that matters, then a few short lines. Always the same rows, so nothing jumps. */}
        {costLead}
        {costLines}
        {problemLine}
        {goButton}
      </aside>

      <div className="mobile-cta">
        <span>
          {option && !problem ? (
            filled > 0 ? (
              <>
                Repay <strong>{money(option.repay, asset)}</strong> by {day(option.due)}
              </>
            ) : (
              <>
                You get <strong>{money(getNow, asset)}</strong> now
              </>
            )
          ) : (
            problem ?? ''
          )}
        </span>
        <button type="button" className="btn btn-primary" data-tour="borrow-go" disabled={!!problem} onClick={() => setAsking(true)}>
          {mode === 'offer' && !(filled > 0) ? 'Post offer' : 'Borrow'}
        </button>
      </div>

      {asking && option && (
        <Confirm
          art="borrow"
          title={filled > 0 ? 'Borrow' : 'Post an offer'}
          big={money(borrowedNow > 0 ? borrowedNow : unfilled, asset)}
          confirm={goLabel}
          onClose={() => setAsking(false)}
          onConfirm={() => {
            const rows: Done['rows'] = [];
            if (filled > 0) {
              rows.push({ label: 'Fixed APR', value: pct(option.rate) });
              rows.push({ label: unfilled > 0 ? 'Fixed part due' : 'Total due', value: money(option.repay, asset) });
              rows.push({ label: 'Maturity', value: deadline(option.due) });
              rows.push({ label: 'Grace deadline', value: deadline(graceEnd(option.due)) });
            }
            if (unfilled > 0 && mode === 'variable') rows.push({ label: 'On Project 0', value: `${money(unfilled, asset)}, Variable APR` });
            if (unfilled > 0 && mode === 'offer') rows.push({ label: 'Offer waiting', value: `${money(unfilled, asset)} at up to ${pct(rateCap)}` });
            rows.push({ label: 'Collateral locked', value: money(lockedNow, market) });
            setDoneInfo({
              title: getNow > 0 ? 'Borrowed' : 'Offer posted',
              amount: money(borrowedNow > 0 ? borrowedNow : unfilled, asset),
              text:
                getNow > 0
                  ? filled > 0
                    ? `Received ${money(getNow, asset)} after a ${money(option.plan.fee, asset)} origination fee`
                    : `Received ${money(getNow, asset)}`
                  : 'It waits for Vaults to lend it',
              rows,
            });
            return act((st) => borrow(st, market, YOU, amount, collateral, { asset, due: option.due }, { mode, rateCap, expires }));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          {filled > 0 && (
            <>
              <Line label={<><Glyph name="banknote" size={15} /> {unfilled > 0 ? 'Principal from Vaults' : 'Principal'}</>} value={money(filled, asset)} />
              <Line label={<><Glyph name="percent" size={15} /> Origination fee</>} value={`−${money(option.plan.fee, asset)}`} />
              <Line label={<><Glyph name="wallet" size={15} /> You receive</>} value={money(option.receive, asset)} strong />
              <Line label={<><Glyph name="percent" size={15} /> Fixed APR</>} value={pct(option.rate)} tone="pos" />
              <Line label={<><Glyph name="trending-up" size={15} /> Interest to maturity</>} value={money(option.interest, asset)} />
              <Line label={<><Glyph name="coins" size={15} /> Total due at maturity</>} value={money(option.repay, asset)} strong />
            </>
          )}
          {unfilled > 0 && mode === 'variable' && <Line label={<><Glyph name="trending-up" size={15} /> On Project 0</>} value={`${money(unfilled, asset)} at ${pct(p0.bank?.borrowRate ?? 0)} Variable APR`} />}
          {unfilled > 0 && mode === 'offer' && <Line label={<><Glyph name="hourglass" size={15} /> Offer</>} value={`${money(unfilled, asset)} at up to ${pct(rateCap)}`} />}
          <Line label={<><Glyph name="lock" size={15} /> Collateral locked</>} value={money(lockedNow, market)} />
          {filled > 0 ? (
            <>
              <Line label={<><Glyph name="calendar-clock" size={15} /> Maturity</>} value={deadline(option.due)} />
              <Line label={<><Glyph name="clock" size={15} /> Grace deadline</>} value={deadline(graceEnd(option.due))} />
              <p className="line-sub">
                If the loan isn&apos;t repaid by then, a keeper sells only enough collateral to repay what is owed, plus a {feePct(s.fees.keeperFee)} keeper
                fee and a {feePct(s.fees.resolutionFee)} resolution fee. The rest comes back to you.
              </p>
              <Line label={<><Glyph name="gauge" size={15} /> Liquidation LTV</>} value={ltvPct(option.liqLtv)} />
              <p className="line-sub">
                If debt ÷ collateral value reaches it at any time, a keeper sells only enough collateral to bring the loan back to its Maximum borrowing LTV
                of {ltvPct(option.maxLtv)}, plus the same fees.
              </p>
              <p className="dialog-note">Repaying before maturity has an early repayment fee of {earlyShare} the interest left to maturity, paid to lenders.</p>
            </>
          ) : (
            <p className="dialog-note">Cancel the offer any time from the Dashboard. The collateral it locks comes back.</p>
          )}
        </Confirm>
      )}
    </section>
  );
}

/**
 * Shown only when you already owe Project 0 at a Variable APR: a slim prompt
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
  // Shown so that debt plus fee adds up to the new principal to the cent.
  const cents = (n: number) => Math.round(n * 100) / 100;
  const feeShown = loan.asset === 'USDC' ? cents(pick.principal) - cents(loan.debt) : pick.fee;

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
          You owe <strong>{money(loan.debt, loan.asset)}</strong> on Project 0 at a <strong>{pct(loan.rate)}</strong> Variable APR, which can change. <Hint tip="fix-rate" />
        </p>
        <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
          <Glyph name="lock" size={15} /> Fix my rate
        </button>
      </div>
      )}
      {open && (
        <Confirm
          art="fix"
          title="Fix my rate"
          big={
            <>
              {pct(loan.rate)} <span className="muted">→</span> <span className="tone-pos">{pct(pick.rate)}</span> <span className="big-unit">Fixed APR</span>
            </>
          }
          confirm={`Fix at ${pct(pick.rate)}`}
          onClose={() => setOpen(false)}
          onConfirm={() => {
            setDoneInfo({
              title: 'Rate fixed',
              amount: pct(pick.rate),
              text: `Fixed APR until ${weekday(pick.due)}`,
              rows: [
                { label: 'New principal', value: money(pick.principal, loan.asset) },
                { label: 'Expected repayment', value: money(pick.repay, loan.asset) },
                { label: 'Maturity', value: deadline(pick.due) },
                { label: 'Collateral carried over', value: money(loan.collateral, loan.market) },
                { label: 'Was', value: `${pct(loan.rate)} Variable APR` },
              ],
            });
            return act((st) => convert(st, loan.market, YOU, loan.debt, ANY_RATE, loan.collateral, pick.due));
          }}
          done={doneInfo}
          doneAction={{ label: 'See it in Dashboard', run: onDone }}
        >
          <p className="dialog-label">
            <Glyph name="calendar-clock" size={15} /> Maturity
          </p>
          <div className="choices choices-tight" role="radiogroup" aria-label="Maturity">
            {options.map((o) => (
              <button key={o.due} type="button" role="radio" aria-checked={o === pick} className="choice" onClick={() => setDue(o.due)}>
                <span className="choice-label">{day(o.due)}</span>
                <span className="choice-hint">{pct(o.rate)}</span>
              </button>
            ))}
          </div>
          <Line label="Project 0 debt" value={money(loan.debt, loan.asset)} />
          <Line label={<>Origination fee <Hint tip="fix-fee" /></>} value={`+${money(feeShown, loan.asset)}`} />
          <Line label="New principal" value={money(pick.principal, loan.asset)} strong />
          <Line label="Maturity" value={deadline(pick.due)} />
          <Line label="Expected repayment" value={money(pick.repay, loan.asset)} strong />
          <p className="line-sub">New principal plus {money(pick.interest, loan.asset)} interest to maturity.</p>
          <Line label="Collateral carried over" value={money(loan.collateral, loan.market)} />
          <div className="compare">
            <div>
              <span className="muted small">Fixed, to {day(pick.due)}</span>
              <strong>{money(pick.fixedCost, loan.asset)}</strong>
              <span className="muted small">Interest and the {money(feeShown, loan.asset)} fee</span>
            </div>
            <div>
              <span className="muted small">Variable, same period</span>
              <strong>about {money(pick.variableCost, loan.asset)}</strong>
              <span className="muted small">Interest if {pct(loan.rate)} holds</span>
            </div>
          </div>
          <p className="dialog-note">
            {saves > 0 ? <>Estimated saving: about {money(saves, loan.asset)}.</> : <>Fixing costs about {money(-saves, loan.asset)} more, for an APR that can&apos;t rise.</>}{' '}
            It assumes the Variable APR stays at {pct(loan.rate)} for the same period. No need to repay the loan first.
          </p>
        </Confirm>
      )}
    </>
  );
}

/**
 * The offer book for one maturity, after Jupiter's: each Credit Vault that
 * could lend, what it has free, its Fixed APR and limit, and how much of your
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
        <span>Fixed APR <Hint tip="vs-rate" /></span>
        <span>Max. borrowing LTV <Hint tip="vs-maxltv" /></span>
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
          <span className="vsplit-num" data-label="Fixed APR">{pct(r.rate)}</span>
          <span className="vsplit-num" data-label="Max. borrowing LTV">{ltvPct(r.maxLtv)}</span>
          <span className="vsplit-num vsplit-take" data-label="You take">
            {r.fill ? money(r.fill.amount, asset) : <span className="muted small">{r.why}</span>}
          </span>
        </div>
      ))}
      <p className="vsplit-foot">
        {used > 1
          ? `Your ${money(amount, asset)} comes from ${used} Vaults, at a ${pct(plan.avgBorrowerRate)} Fixed APR on average. All of it is due at maturity, ${weekday(due)}.`
          : `One Vault lends all of your ${money(amount, asset)}.`}
      </p>
    </div>
  );
}
