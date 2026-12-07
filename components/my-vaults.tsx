'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { AssetId, CurvePoint, MarketId, MarketTerms, VaultSettings } from '@/lib/sim/types.ts';
import { cancelChange, changeAppliesAt, claimCuratorFee, createVault, deposit, nameOf, navPerShare, proposeChange } from '@/lib/sim/engine.ts';
import { DAY } from '@/lib/sim/rates.ts';
import {
  COLLATERALS,
  LIMITS,
  LOAN_ASSETS,
  PRICING,
  YOU,
  changeRows,
  limitOf,
  myVaults,
  pricingOf,
  spreadRange,
  spreadText,
  vaultDetail,
  venueOfBank,
  walletOf,
  type MyVault,
} from '@/lib/views';
import { day, inDays, money, moment, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { useTour } from './tour';
import { Glyph } from './glyph';
import { AmountField, Coin, Confirm, Hint, LayoutToggle, Line, trim, unit, useLayout } from './ui';

type Kind = 'private' | 'pool';

/** Pro: run Credit Vaults. Private for your own money, or a Pool other people lend into, with you as its curator. */
export function MyVaults() {
  const { state: s } = useStore();
  const mine = myVaults(s);
  const [creating, setCreating] = useState(mine.length === 0);
  const [layout, setLayout] = useLayout(LAYOUT, 'grid');
  const [openId, setOpenId] = useState<string | null>(null);
  // Opened from "Fund this Vault": the drawer starts on the amount to put in.
  const [funding, setFunding] = useState(false);
  const open = mine.find((v) => v.vault.id === openId);
  const openVault = (id: string, fund = false) => {
    setOpenId(id);
    setFunding(fund);
  };
  return (
    <section className="pro-page" aria-labelledby="mine-title">
      <div className="money-head">
        <h2 id="mine-title" className="panel-title">
          Curate
          <span className="panel-sub">Run a Credit Vault: a Pool Vault for other lenders, or a Private Vault for your own capital.</span>
        </h2>
        {!creating && (
          <div className="curate-tools">
            <LayoutToggle value={layout} onChange={setLayout} />
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Glyph name="plus" size={16} /> Create a Vault
            </button>
          </div>
        )}
      </div>
      {creating && (
        <CreateVault
          onDone={() => setCreating(false)}
          onFund={() => {
            // The Vault just made is the newest one you run.
            const newest = s.vaults.filter((v) => v.curator === YOU).pop();
            setCreating(false);
            if (newest) openVault(newest.id, true);
          }}
          canCancel={mine.length > 0}
        />
      )}
      {!creating &&
        (layout === 'grid' ? (
          <div className="vgrid">
            {mine.map((v, i) => (
              <VaultBox key={v.vault.id} v={v} first={i === mine.length - 1} onOpen={() => openVault(v.vault.id)} />
            ))}
          </div>
        ) : (
          <div className="ptable ptable-curate" role="table">
            <div className="ptable-head" role="row">
              <span role="columnheader">Vault</span>
              <span role="columnheader">Total supplied</span>
              <span role="columnheader">Utilization</span>
              <span role="columnheader">Estimated lending APR</span>
              <span role="columnheader">New-loan APR</span>
              <span role="columnheader">Maturity</span>
              <span role="columnheader" />
            </div>
            {mine.map((v, i) => (
              <VaultLine key={v.vault.id} v={v} first={i === mine.length - 1} onOpen={() => openVault(v.vault.id)} />
            ))}
          </div>
        ))}
      {open && <VaultDrawer key={open.vault.id} v={open} fund={funding} onClose={() => setOpenId(null)} />}
    </section>
  );
}

const LAYOUT = 'ydelta-curate-layout';

const kindText = (v: MyVault) => (v.vault.kind === 'pool' ? `Pool · ${Math.round(v.vault.curatorFee * 100)}% curator fee` : 'Private');
const ltv = (x: number) => `${Math.round(x * 100)}%`;
/** The first maturity of a Vault made now: noon UTC on the day its term runs out, as the engine sets it. */
const firstMaturity = (now: number, days: number) => {
  const end = new Date(now + days * DAY);
  return Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate(), 12);
};

/** Estimated lending APR, or that there is nothing to estimate yet. */
const netText = (v: MyVault) => (v.y.netApr === null ? 'No capital yet' : pct(v.y.netApr));

/** One Vault as a card, after Aave's market cards. */
function VaultBox({ v, first, onOpen }: { v: MyVault; first: boolean; onOpen: () => void }) {
  const { state: s } = useStore();
  const pool = v.vault.kind === 'pool';
  return (
    <button type="button" className="vbox" data-tour={first ? 'vault-open' : undefined} onClick={onOpen}>
      <span className="vbox-top">
        <Coin asset={v.asset} size={24} />
        <span className="vbox-name">
          <strong>{v.vault.name}</strong>
          <span>
            {kindText(v)} · {v.vault.termDays}-day rounds
          </span>
        </span>
        {v.vault.pending && <span className="box-flag tone-warn">Change proposed</span>}
      </span>
      <span className="vbox-main">
        <span className="vbox-label">Estimated lending APR</span>
        <span className={`vbox-figure${v.y.netApr === null ? '' : ' tone-pos'}`}>{netText(v)}</span>
        <span className="vbox-sub">
          New-loan APR {pct(v.y.newLoanApr)}
          {v.y.noLiquidity && ' · No borrowing liquidity'}
        </span>
      </span>
      <span className="vbox-facts">
        <span>
          <span>Total supplied</span>
          <strong>{money(v.deposits, v.asset, { cents: false })}</strong>
        </span>
        <span>
          <span>Utilization</span>
          <strong className="vbox-lent">
            <span className="bar bar-mini" aria-hidden>
              <span style={{ width: `${Math.round(v.y.utilization * 100)}%` }} />
            </span>
            {Math.round(v.y.utilization * 100)}%
          </strong>
        </span>
        <span>
          <span>Maturity</span>
          <strong>
            {day(v.vault.maturity)} <span className="muted">· {inDays(v.vault.maturity, s.now)}</span>
          </strong>
        </span>
        <span>
          <span>{pool ? 'Fee to collect' : 'Open loans'}</span>
          <strong className={pool && v.feeToCollect > 1e-9 ? 'tone-pos' : undefined}>{pool ? money(v.feeToCollect, v.asset) : v.loans}</strong>
        </span>
      </span>
    </button>
  );
}

/** One Vault as a table row. */
function VaultLine({ v, first, onOpen }: { v: MyVault; first: boolean; onOpen: () => void }) {
  const { state: s } = useStore();
  return (
    <div className="prow prow-open" role="row" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={v.asset} size={32} />
        <span>
          <span className="pcell-top">{v.vault.name}</span>
          <span className="pcell-sub">
            {v.vault.pending ? `Change proposed, from ${day(v.vault.pending.appliesAt)}` : `${kindText(v)} · ${v.vault.termDays}-day rounds`}
          </span>
        </span>
      </div>
      <div className="pcell" role="cell" data-label="Total supplied">
        <span className="pcell-top">{money(v.deposits, v.asset, { cents: false })}</span>
        <span className="pcell-sub">{v.vault.kind === 'pool' ? `${v.lenders} ${v.lenders === 1 ? 'lender' : 'lenders'}` : `${v.loans} open ${v.loans === 1 ? 'loan' : 'loans'}`}</span>
      </div>
      <div className="pcell" role="cell" data-label="Utilization">
        <span className="pcell-top">{Math.round(v.y.utilization * 100)}%</span>
        <span className="pcell-sub pcell-health">
          <span className="bar bar-mini" aria-hidden>
            <span style={{ width: `${Math.round(v.y.utilization * 100)}%` }} />
          </span>
        </span>
      </div>
      <div className="pcell" role="cell" data-label="Est. lending APR">
        <span className={`pcell-top${v.y.netApr === null ? '' : ' pos'}`}>{netText(v)}</span>
        <span className="pcell-sub">Idle {pct(v.y.idleApr)}</span>
      </div>
      <div className="pcell" role="cell" data-label="New-loan APR">
        <span className="pcell-top">{pct(v.y.newLoanApr)}</span>
        <span className="pcell-sub">{v.y.noLiquidity ? 'No borrowing liquidity' : `${money(v.y.available, v.asset, { cents: false })} available`}</span>
      </div>
      <div className="pcell" role="cell" data-label="Maturity">
        <span className="pcell-top">{weekday(v.vault.maturity)}</span>
        <span className="pcell-sub">{inDays(v.vault.maturity, s.now)}</span>
      </div>
      <div className="pcell pcell-act" role="cell">
        <button type="button" className="btn btn-ghost btn-row" data-tour={first ? 'vault-open' : undefined} onClick={onOpen}>
          <Glyph name="sliders-horizontal" size={16} /> Manage
        </button>
      </div>
    </div>
  );
}

/** Everything you do to one of your Vaults, in a drawer: put money in, collect the fee, see lenders, propose rule changes. */
function VaultDrawer({ v, fund, onClose }: { v: MyVault; fund: boolean; onClose: () => void }) {
  const { state: s, act } = useStore();
  const asset = v.asset;
  const vault = v.vault;
  const start = asset === 'USDC' ? 5000 : asset === 'SOL' ? 20 : 0.04;
  const [text, setText] = useState(trim(Math.min(start, walletOf(s, asset))));
  const [asking, setAsking] = useState(false);
  // A popup opened from inside the drawer (a rule change) holds Esc for itself.
  const [busy, setBusy] = useState(false);
  const amount = parseAmount(text);
  const d = vaultDetail(s, vault);
  const y = v.y;
  const pool = vault.kind === 'pool';
  const preset = pricingOf(vault.settings.curve);
  const ltvs = (k: 'maxLtv' | 'liqLtv') => [...new Set(d.rules.map((r) => ltv(r[k])))].join(', ') || '–';
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !asking && !busy && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, asking, busy]);
  // From "Fund this Vault": start on the amount.
  const field = `add-${vault.id}`;
  useEffect(() => {
    if (!fund) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(field) as HTMLInputElement | null;
      el?.scrollIntoView({ block: 'center' });
      el?.focus();
      el?.select();
    }, 280);
    return () => window.clearTimeout(t);
  }, [fund, field]);

  const facts: [React.ReactNode, React.ReactNode, string?][] = [
    ['Estimated lending APR', <span className={y.netApr === null ? 'muted' : 'tone-pos'}>{netText(v)}</span>, 'av-lenders'],
    [
      'New-loan APR',
      <>
        {pct(y.newLoanApr)}
        {y.noLiquidity && <span className="fact-sub">No borrowing liquidity</span>}
      </>,
      'av-borrowers',
    ],
    ['Gross loan APR', pct(y.loanApr), 'av-gross'],
    ['Idle APR', pct(y.idleApr), 'av-idle'],
    [
      'Idle venue',
      <>
        {d.place.name} {d.place.live && <span className="live-tag">Live</span>}
        <span className="fact-sub">{d.place.about}</span>
      </>,
    ],
    [
      'Pricing spread',
      <>
        {preset ? `${preset.label}, ` : ''}
        {spreadRange(vault.settings.curve)}
        <span className="fact-sub">From 0% to 100% utilization</span>
      </>,
      'c-margin',
    ],
    ['Accepted collateral', d.markets.map(unit).join(', ')],
    ['Maximum borrowing LTV', ltvs('maxLtv')],
    ['Liquidation LTV', ltvs('liqLtv'), 'av-ltv'],
    [
      'Maturity',
      <>
        {moment(vault.maturity)}
        <span className="fact-sub">{vault.termDays}-day rounds</span>
      </>,
      'av-round',
    ],
    ...(pool ? ([['Curator fee', `${Math.round(vault.curatorFee * 100)}% of loan interest, fixed`, 'c-fee']] as [string, string, string][]) : []),
  ];

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={vault.name}>
        <div className="drawer-top">
          <p className="drawer-title">{pool ? 'Pool Vault you curate' : 'Your Private Vault'}</p>
          <button type="button" className="kit-x" aria-label="Close" data-tour="vault-drawer-close" onClick={onClose}>
            <Glyph name="x" size={18} />
          </button>
        </div>
        <div className="drawer-body">
          <div className="drawer-head">
            <Coin asset={asset} size={36} />
            <div>
              <p className="drawer-figure">{money(v.deposits, asset)}</p>
              <p className="muted">
                Total supplied · {vault.name} · {Math.round(y.utilization * 100)}% utilization
              </p>
            </div>
          </div>

          {vault.pending && <Pending v={v} />}

          <dl className="dialog-facts drawer-facts">
            {facts.map(([k, val, tip], i) => (
              <div key={i}>
                <dt>
                  {k} {tip && <Hint tip={tip} />}
                </dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>

          <div className="drawer-block" data-tour="vault-add">
            <AmountField id={field} label="Put your money in" value={text} onChange={setText} asset={asset} max={walletOf(s, asset)} />
            <button type="button" className="btn btn-primary btn-block" data-tour="vault-add-btn" disabled={!(amount > 0) || amount > walletOf(s, asset) + 1e-9} onClick={() => setAsking(true)}>
              Put in {amount > 0 ? money(amount, asset) : ''}
            </button>
          </div>

          {pool && v.feeToCollect > 1e-9 && (
            <button type="button" className="btn btn-ghost btn-block" onClick={() => act((st) => claimCuratorFee(st, vault.id), { text: `Collected ${money(v.feeToCollect, asset)} in curator fees.` })}>
              Collect {money(v.feeToCollect, asset)} fee
            </button>
          )}
          {pool && (
            <p className="drawer-note">
              Your curator fee builds up as borrowers pay interest. <Hint tip="c-collect" />
            </p>
          )}

          {pool && <Lenders v={v} />}
          <Rules v={v} setBusy={setBusy} />
        </div>
      </aside>

      {asking && (
        <Confirm
          art="lend"
          title="Put money in"
          big={money(amount, asset)}
          confirm={`Put in ${money(amount, asset)}`}
          onClose={() => setAsking(false)}
          onConfirm={() => act((st) => deposit(st, vault.id, YOU, amount))}
          done={{ title: 'Put in', amount: money(amount, asset), text: 'It earns the idle APR until borrowers take it.', rows: [{ label: 'Vault', value: vault.name }] }}
        >
          <Line label={<><Glyph name="vault" size={15} /> Into</>} value={vault.name} />
          <Line label={<><Glyph name="percent" size={15} /> Idle APR</>} value={pct(d.y.idleApr)} />
        </Confirm>
      )}
    </div>
  );
}

function CreateVault({ onDone, onFund, canCancel }: { onDone: () => void; onFund: () => void; canCancel: boolean }) {
  const { state: s, act } = useStore();
  const touring = useTour().active !== null;
  const [kind, setKind] = useState<Kind>('private');
  const [asset, setAsset] = useState<AssetId>('USDC');
  const banks = s.banks.filter((b) => b.asset === asset);
  const [bankId, setBankId] = useState(banks[0].id);
  const [fee, setFee] = useState(0.1);
  const [termDays, setTermDays] = useState(30);
  const [pricing, setPricing] = useState<(typeof PRICING)[number]['id']>('mid');
  const [limit, setLimit] = useState<(typeof LIMITS)[number]['id']>('standard');
  const [against, setAgainst] = useState<MarketId[]>(['SOL', 'BTC']);
  const [asking, setAsking] = useState(false);
  const created = useRef(false);

  const bank = s.banks.find((b) => b.id === bankId) ?? banks[0];
  const place = venueOfBank(bank);
  const preset = PRICING.find((p) => p.id === pricing)!;
  const curve = preset.curve;
  const lim = LIMITS.find((l) => l.id === limit)!;
  const terms = lim.terms;
  const allowed = COLLATERALS.filter((c) => c !== asset);
  const chosen = against.filter((c) => allowed.includes(c));
  // A loan quote, not what lenders earn: what a new loan pays lenders before the fee, at 0% and at 100% utilization.
  const loanFrom = bank.rate + curve[0].spread;
  const loanTo = bank.rate + curve[curve.length - 1].spread;
  const borrowFrom = loanFrom + s.fees.protocolSpread;
  const first = firstMaturity(s.now, termDays);
  const fixed = kind === 'pool' ? 'Asset, term, idle venue and curator fee' : 'Asset, term and idle venue';

  const pickAsset = (a: AssetId) => {
    setAsset(a);
    setBankId(s.banks.find((b) => b.asset === a)!.id);
    setAgainst(COLLATERALS.filter((c) => c !== a).slice(0, 2));
  };

  return (
    <div className="panel">
      <div className="panel-main">
        <p className="panel-title" style={{ fontSize: 22 }}>
          Create a Vault
        </p>

        <div className="step">
          <p className="step-label">
            <span className="step-n">1</span>Whose money will it lend? <Hint tip="c-kind" />
          </p>
          <div className="tiles tiles-2" data-tour="vault-kind">
            <button type="button" className="tile" aria-pressed={kind === 'private'} onClick={() => setKind('private')}>
              <span className="tile-name">Just mine</span>
              <span className="tile-hint">A Private Vault. Only you supply capital, and you set the rules.</span>
            </button>
            <button type="button" className="tile" aria-pressed={kind === 'pool'} onClick={() => setKind('pool')}>
              <span className="tile-name">Open to other lenders</span>
              <span className="tile-hint">A Pool Vault. Anyone can lend into it. You curate it and earn a fee on its loan interest.</span>
            </button>
          </div>
          {kind === 'pool' && (
            <>
              <div className="choices" role="radiogroup" aria-label="Curator fee" data-tour="vault-fee">
                {[0.05, 0.1, 0.15, 0.2].map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={fee === f} className="choice" onClick={() => setFee(f)}>
                    <span className="choice-label">{Math.round(f * 100)}% fee</span>
                    <span className="choice-hint muted-hint">of loan interest</span>
                  </button>
                ))}
              </div>
              <p className="field-note">
                Your curator fee is set once. It can never change. <Hint tip="c-fee" />
              </p>
            </>
          )}
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">2</span>Which asset, and where does unused capital earn?
            <Hint tip="c-waiting" />
          </p>
          <div className="tiles" data-tour="vault-coin">
            {LOAN_ASSETS.map((a) => (
              <button key={a} type="button" className="tile" aria-pressed={a === asset} onClick={() => pickAsset(a)}>
                <Coin asset={a} size={24} />
                <span className="tile-name">{unit(a)}</span>
              </button>
            ))}
          </div>
          <div className="choices" role="radiogroup" aria-label="Idle venue">
            {banks.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={b.id === bank.id} className="choice" onClick={() => setBankId(b.id)}>
                <span className="choice-label">
                  {b.venue} <span className="live-tag">Live</span>
                </span>
                <span className="choice-hint">{pct(b.rate)} idle APR</span>
              </button>
            ))}
          </div>
          <p className="field-note">
            {place.name === 'Native' ? 'Native is Project 0’s own pool.' : `${place.name} is reached through Project 0.`} Unused capital earns its lending rate, now {pct(bank.rate)}.
          </p>
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">3</span>How long is each round?
            <Hint tip="c-term" />
          </p>
          <div className="choices" data-tour="vault-term" role="radiogroup" aria-label="Term">
            {[7, 30, 60].map((d) => (
              <button key={d} type="button" role="radio" aria-checked={termDays === d} className="choice" onClick={() => setTermDays(d)}>
                <span className="choice-label">{d} days</span>
              </button>
            ))}
          </div>
          <p className="field-note">First maturity {moment(first)}. Every loan in a round is due then.</p>
        </div>

        <div className="step" data-tour="vault-price">
          <p className="step-label">
            <span className="step-n">4</span>Pricing spread
            <Hint tip="c-margin" />
          </p>
          <div className="choices" role="radiogroup" aria-label="Pricing spread">
            {PRICING.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pricing === p.id} className="choice" onClick={() => setPricing(p.id)}>
                <span className="choice-label">{p.label}</span>
                <span className="choice-hint muted-hint">{spreadRange(p.curve)}</span>
              </button>
            ))}
          </div>
          <p className="field-note">
            {spreadText(curve)}, over the reference rate ({pct(bank.rate)} now). {preset.hint}
          </p>
        </div>

        <div className="step" data-tour="vault-markets">
          <p className="step-label">
            <span className="step-n">5</span>Accepted collateral and LTVs <Hint tip="c-ltv" />
          </p>
          <div className="choices" role="group" aria-label="Accepted collateral">
            {allowed.map((c) => (
              <button
                key={c}
                type="button"
                role="checkbox"
                aria-checked={chosen.includes(c)}
                className="choice"
                onClick={() => setAgainst((xs) => (xs.includes(c) ? xs.filter((x) => x !== c) : [...xs, c]))}
              >
                <span className="choice-label">
                  <Coin asset={c} size={16} /> {unit(c)}
                </span>
              </button>
            ))}
          </div>
          <p className="field-label">Maximum borrowing LTV · Liquidation LTV</p>
          <div className="choices" role="radiogroup" aria-label="Maximum borrowing LTV and Liquidation LTV">
            {LIMITS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={limit === l.id} className="choice" onClick={() => setLimit(l.id)}>
                <span className="choice-label">
                  {ltv(l.terms.maxLtv)} · {ltv(l.terms.liqLtv)}
                </span>
                <span className="choice-hint muted-hint">{l.label}</span>
              </button>
            ))}
          </div>
          <p className="field-note">
            Borrowers get up to {ltv(terms.maxLtv)} of their collateral&apos;s value. If a loan reaches {ltv(terms.liqLtv)}, part of its collateral is liquidated to repay the Vault.
          </p>
        </div>
      </div>

      <aside className="summary" aria-label="Your Vault">
        <p className="summary-kicker">{kind === 'private' ? 'Your Private Vault' : 'Your Pool Vault'}</p>
        <p className="summary-big" style={{ fontSize: 26 }}>
          {unit(asset)} · {termDays}-day rounds
        </p>
        <Line label={<>Estimated lending APR <Hint tip="av-lenders" /></>} value="No capital yet" />
        <Line label={<>Idle APR <Hint tip="av-idle" /></>} value={pct(bank.rate)} tone="pos" />
        <Line label={<>Gross loan APR <Hint tip="av-gross" /></>} value={`${pct(loanFrom)} to ${pct(loanTo)}`} />
        <Line label={<>New-loan APR <Hint tip="av-borrowers" /></>} value={`from ${pct(borrowFrom)}`} />
        <Line label="Accepted collateral" value={chosen.length ? chosen.map(unit).join(', ') : 'None yet'} />
        {kind === 'pool' && <Line label="Curator fee" value={`${Math.round(fee * 100)}% of loan interest`} />}
        <p className="summary-note">
          {fixed} can never change. The pricing spread and LTVs can change with 72 hours&apos; notice, from the next round.
        </p>
        <button type="button" className="btn btn-primary btn-block" data-tour="vault-create" disabled={!chosen.length} onClick={() => setAsking(true)}>
          Create Vault
        </button>
        {canCancel && (
          <button type="button" className="link" onClick={onDone}>
            Cancel
          </button>
        )}
      </aside>

      {asking && (
        <Confirm
          art="vault"
          title="Create Vault"
          big={`${unit(asset)} · ${termDays}-day rounds`}
          confirm="Create"
          onClose={() => {
            setAsking(false);
            if (created.current) onDone();
          }}
          onConfirm={() => {
            const markets: Partial<Record<MarketId, MarketTerms>> = Object.fromEntries(chosen.map((c) => [c, terms]));
            const ok = act((st) => createVault(st, YOU, { kind, bankId: bank.id, termDays, idleVenue: 'p0', curve, markets, curatorFee: fee }));
            created.current = ok;
            return ok;
          }}
          done={{
            title: 'Vault created',
            amount: unit(asset),
            text: `${termDays}-day rounds. First maturity ${weekday(first)}.`,
            rows: [{ label: 'Next', value: 'Fund it to start lending' }],
          }}
          // During a walkthrough the next step is Done, then opening the Vault.
          doneAction={touring ? undefined : { label: 'Fund this Vault', run: onFund }}
        >
          <Line label={<><Glyph name={kind === 'private' ? 'user' : 'users'} size={15} /> Whose money</>} value={kind === 'private' ? 'Just yours' : 'Open to other lenders'} />
          <Line label={<><Glyph name="landmark" size={15} /> Idle venue</>} value={`${place.name}, ${pct(bank.rate)} idle APR`} />
          <Line label={<><Glyph name="trending-up" size={15} /> Pricing spread</>} value={`${preset.label}, ${spreadRange(curve)}`} />
          <Line label={<><Glyph name="shield-check" size={15} /> Accepted collateral</>} value={chosen.map(unit).join(', ')} />
          <Line label={<><Glyph name="gauge" size={15} /> Maximum borrowing LTV</>} value={ltv(terms.maxLtv)} />
          <Line label={<><Glyph name="gauge" size={15} /> Liquidation LTV</>} value={ltv(terms.liqLtv)} />
          <Line label={<><Glyph name="calendar-clock" size={15} /> First maturity</>} value={moment(first)} />
          <Line label={<><Glyph name="percent" size={15} /> Curator fee</>} value={kind === 'pool' ? `${Math.round(fee * 100)}% of loan interest` : 'None'} />
          <p className="dialog-rules">
            <span>
              <strong>Never change:</strong> {fixed.toLowerCase()}.
            </span>
            <span>
              <strong>Change with 72 hours&apos; notice:</strong> pricing spread and LTVs.
            </span>
          </p>
        </Confirm>
      )}
    </div>
  );
}

/** Who lends in a Pool Vault you curate, and how much each has in it. */
function Lenders({ v }: { v: MyVault }) {
  const { state: s } = useStore();
  const vault = v.vault;
  const nav = navPerShare(s, vault);
  const rows = Object.entries(vault.seats)
    .map(([who, seat]) => ({ who, value: seat.shares * nav }))
    .filter((r) => r.value > 1e-9)
    .sort((a, b) => b.value - a.value);
  if (!rows.length) return null;
  return (
    <div className="lenders">
      <p className="group-title">Lenders <Hint tip="c-lenders" /></p>
      {rows.map((r) => (
        <div key={r.who} className="lender-row">
          <span>{r.who === YOU ? 'You' : nameOf(r.who)}</span>
          <span className="num">{money(r.value, v.asset)}</span>
        </div>
      ))}
    </div>
  );
}

/** A proposed rule change waiting for its round: what moves, from when, and a way to withdraw it. */
function Pending({ v }: { v: MyVault }) {
  const { act } = useStore();
  const p = v.vault.pending!;
  const rows = changeRows(v.vault.settings, p.settings);
  return (
    <div className="pending">
      <p className="group-title drawer-sub">
        Proposed, from {weekday(p.appliesAt)} <Hint tip="c-pending" />
      </p>
      <dl className="dialog-facts drawer-facts">
        {rows.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd>
              {r.now} → {r.next}
            </dd>
          </div>
        ))}
        <div>
          <dt>Takes effect</dt>
          <dd>{moment(p.appliesAt)}</dd>
        </div>
      </dl>
      <div className="pending-foot">
        <p className="drawer-note">Published {weekday(p.publishedAt)}. Until then the current rules apply.</p>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => act((st) => cancelChange(st, v.vault.id, YOU), { text: 'Proposal withdrawn. The current rules stay.' })}
        >
          Withdraw proposal
        </button>
      </div>
    </div>
  );
}

/**
 * The curator's levers, as in the live program: a new pricing spread or new
 * LTVs are proposed, then take effect from the next round that starts at least
 * 72 hours later. Open loans keep the terms they were made on.
 */
function Rules({ v, setBusy }: { v: MyVault; setBusy: (b: boolean) => void }) {
  const { state: s, act } = useStore();
  const vault = v.vault;
  const cur = vault.settings;
  const markets = Object.keys(cur.markets) as MarketId[];
  const [open, setOpen] = useState(false);
  const [curve, setCurve] = useState<CurvePoint[]>(cur.curve);
  const [lim, setLim] = useState(limitOf(cur.markets[markets[0]]));
  const [asking, setAsking] = useState(false);
  const [doneRows, setDoneRows] = useState<{ label: string; value: string }[]>([]);
  // Closing the popup after proposing folds the staged change away; closing it before keeps it.
  const proposed = useRef(false);
  useEffect(() => setBusy(asking), [asking, setBusy]);

  const draft: VaultSettings = {
    ...cur,
    curve,
    markets: lim ? Object.fromEntries(markets.map((m) => [m, { ...cur.markets[m]!, maxLtv: lim.terms.maxLtv, liqLtv: lim.terms.liqLtv }])) : cur.markets,
  };
  const rows = changeRows(cur, draft);
  const appliesAt = changeAppliesAt(vault, s.now);
  const reset = () => {
    setCurve(cur.curve);
    setLim(limitOf(cur.markets[markets[0]]));
  };
  const name = (c: CurvePoint[]) => pricingOf(c)?.label.toLowerCase() ?? 'custom';
  const note = [
    ...(rows.some((r) => r.label === 'Pricing spread') ? [`pricing spread ${name(cur.curve)} to ${name(curve)}`] : []),
    ...rows.filter((r) => r.label !== 'Pricing spread').map((r) => `${r.label} ${r.now} to ${r.next}`),
  ].join(', ');

  return (
    <div className="rules">
      <div className="rules-head">
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
          Change rules {open ? '▴' : '▾'}
        </button>
        <Hint tip="c-rules" />
      </div>
      {open && (
        <div className="rules-body">
          <p className="muted small">
            A change takes effect from the round that starts {moment(appliesAt)}, at least 72 hours from now. Open loans keep their terms.
            {vault.pending ? ' A new proposal replaces the one waiting.' : ''}
          </p>
          <p className="field-label">Pricing spread</p>
          <div className="choices" role="radiogroup" aria-label="Pricing spread">
            {PRICING.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pricingOf(curve)?.id === p.id} className="choice" onClick={() => setCurve(p.curve)}>
                <span className="choice-label">{p.label}</span>
                <span className="choice-hint muted-hint">{spreadRange(p.curve)}</span>
              </button>
            ))}
          </div>
          <p className="field-label">Maximum borrowing LTV · Liquidation LTV</p>
          <div className="choices" role="radiogroup" aria-label="Maximum borrowing LTV and Liquidation LTV">
            {LIMITS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={lim?.id === l.id} className="choice" onClick={() => setLim(l)}>
                <span className="choice-label">
                  {ltv(l.terms.maxLtv)} · {ltv(l.terms.liqLtv)}
                </span>
                <span className="choice-hint muted-hint">{l.label}</span>
              </button>
            ))}
          </div>
          {rows.length > 0 && (
            <div className="rules-stage">
              <p className="group-title">Proposed, from {weekday(appliesAt)}</p>
              <dl className="dialog-facts rules-compare">
                <div className="rules-compare-head">
                  <dt />
                  <dd>Now</dd>
                  <dd>Proposed</dd>
                </div>
                {rows.map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>{r.now}</dd>
                    <dd>{r.next}</dd>
                  </div>
                ))}
              </dl>
              <div className="rules-actions">
                <button type="button" className="btn btn-ghost btn-sm" onClick={reset}>
                  Discard
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(true)}>
                  Review and propose
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {asking &&
        createPortal(
          <Confirm
            art="vault"
            title="Propose a rule change"
            big={`From ${weekday(appliesAt)}`}
            confirm="Propose change"
            onClose={() => {
              setAsking(false);
              if (proposed.current) {
                proposed.current = false;
                reset();
                setOpen(false);
              }
            }}
            onConfirm={() => {
              setDoneRows([...rows.map((r) => ({ label: r.label, value: `${r.now} → ${r.next}` })), { label: 'Takes effect', value: moment(appliesAt) }]);
              proposed.current = act((st) => proposeChange(st, vault.id, YOU, draft, note));
              return proposed.current;
            }}
            done={{ title: 'Change proposed', text: `Lenders see it now. It takes effect from ${weekday(appliesAt)}.`, rows: doneRows }}
          >
            {rows.map((r) => (
              <Line key={r.label} label={r.label} value={`${r.now} → ${r.next}`} />
            ))}
            <Line label="Takes effect" value={moment(appliesAt)} />
            <p className="muted small">
              Lenders see it now and can request a withdrawal first. Open loans keep their terms.{vault.pending ? ' It replaces the change already proposed.' : ''}
            </p>
          </Confirm>,
          document.body,
        )}
    </div>
  );
}
