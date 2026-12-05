'use client';

import { useEffect, useRef, useState } from 'react';
import type { AssetId, MarketId, MarketTerms } from '@/lib/sim/types.ts';
import { claimCuratorFee, createVault, deposit, nameOf, navPerShare, updateVault, vaultById } from '@/lib/sim/engine.ts';
import { COLLATERALS, LIMITS, LOAN_ASSETS, PRICING, YOU, myVaults, vaultDetail, walletOf, type MyVault } from '@/lib/views';
import { day, inDays, money, moment, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { AmountField, Coin, Confirm, Hint, Line, trim, unit } from './ui';

type Kind = 'private' | 'pool';

/** Pro: run Credit Vaults. Private for your own money, or a Pool other people lend into, with you as its curator. */
export function MyVaults() {
  const { state: s } = useStore();
  const mine = myVaults(s);
  const [creating, setCreating] = useState(mine.length === 0);
  const [layout, setLayout] = useLayout();
  const [openId, setOpenId] = useState<string | null>(null);
  const open = mine.find((v) => v.vault.id === openId);
  return (
    <section className="pro-page" aria-labelledby="mine-title">
      <div className="money-head">
        <h2 id="mine-title" className="panel-title">
          Curate
          <span className="panel-sub">Run a Credit Vault: a Pool Vault for other lenders, or a Private Vault for your own money.</span>
        </h2>
        {!creating && (
          <div className="curate-tools">
            <div className="layout-toggle" role="radiogroup" aria-label="Show as">
              <button type="button" role="radio" aria-checked={layout === 'grid'} aria-label="Boxes" onClick={() => setLayout('grid')}>
                <GridIcon />
              </button>
              <button type="button" role="radio" aria-checked={layout === 'list'} aria-label="Rows" onClick={() => setLayout('list')}>
                <ListIcon />
              </button>
            </div>
            <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
              <Glyph name="plus" size={16} /> Create a Vault
            </button>
          </div>
        )}
      </div>
      {creating && <CreateVault onDone={() => setCreating(false)} canCancel={mine.length > 0} />}
      {!creating &&
        (layout === 'grid' ? (
          <div className="vgrid">
            {mine.map((v, i) => (
              <VaultBox key={v.vault.id} v={v} first={i === mine.length - 1} onOpen={() => setOpenId(v.vault.id)} />
            ))}
          </div>
        ) : (
          <div className="ptable ptable-curate" role="table">
            <div className="ptable-head" role="row">
              <span role="columnheader">Vault</span>
              <span role="columnheader">In it</span>
              <span role="columnheader">Lent out</span>
              <span role="columnheader">Borrowers pay</span>
              <span role="columnheader">Round ends</span>
              <span role="columnheader" />
            </div>
            {mine.map((v, i) => (
              <VaultLine key={v.vault.id} v={v} first={i === mine.length - 1} onOpen={() => setOpenId(v.vault.id)} />
            ))}
          </div>
        ))}
      {open && <VaultDrawer v={open} onClose={() => setOpenId(null)} />}
    </section>
  );
}

const LAYOUT = 'ydelta-curate-layout';

/** Boxes or rows, remembered for this browser. */
function useLayout(): ['grid' | 'list', (l: 'grid' | 'list') => void] {
  const [l, setL] = useState<'grid' | 'list'>('grid');
  useEffect(() => {
    try {
      if (window.localStorage.getItem(LAYOUT) === 'list') setL('list');
    } catch {}
  }, []);
  return [
    l,
    (x) => {
      setL(x);
      try {
        window.localStorage.setItem(LAYOUT, x);
      } catch {}
    },
  ];
}

function GridIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </svg>
  );
}

function ListIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="3.5" y="4" width="5" height="5" rx="1.5" />
      <rect x="3.5" y="15" width="5" height="5" rx="1.5" />
      <path d="M12 6.5h8.5M12 17.5h8.5" />
    </svg>
  );
}

const kindText = (v: MyVault) => (v.vault.kind === 'pool' ? `Pool · ${Math.round(v.vault.curatorFee * 100)}% fee` : 'Private');

/** One Vault as a box, after Aave's market cards. */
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
      </span>
      <span className="vbox-main">
        <span className="vbox-label">Borrowers pay</span>
        <span className="vbox-figure">{pct(v.borrowRate)}</span>
        <span className="vbox-sub">lenders earn {pct(v.lenderRate)}</span>
      </span>
      <span className="vbox-facts">
        <span>
          <span>In it</span>
          <strong>{money(v.deposits, v.asset, { cents: false })}</strong>
        </span>
        <span>
          <span>Lent out</span>
          <strong className="vbox-lent">
            <span className="bar bar-mini" aria-hidden>
              <span style={{ width: `${Math.round(v.lent * 100)}%` }} />
            </span>
            {Math.round(v.lent * 100)}%
          </strong>
        </span>
        <span>
          <span>Round ends</span>
          <strong>
            {day(v.vault.maturity)} <span className="muted">· {inDays(v.vault.maturity, s.now)}</span>
          </strong>
        </span>
        <span>
          <span>{pool ? 'Fee to collect' : 'Loans'}</span>
          <strong className={pool && v.feeToCollect > 1e-9 ? 'tone-pos' : undefined}>{pool ? money(v.feeToCollect, v.asset) : v.loans}</strong>
        </span>
      </span>
    </button>
  );
}

/** One Vault as a row. */
function VaultLine({ v, first, onOpen }: { v: MyVault; first: boolean; onOpen: () => void }) {
  const { state: s } = useStore();
  return (
    <div className="prow prow-open" role="row" tabIndex={0} onClick={onOpen} onKeyDown={(e) => e.key === 'Enter' && onOpen()}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={v.asset} size={32} />
        <span>
          <span className="pcell-top">{v.vault.name}</span>
          <span className="pcell-sub">
            {kindText(v)} · {v.vault.termDays}-day rounds
          </span>
        </span>
      </div>
      <div className="pcell" role="cell" data-label="In it">
        <span className="pcell-top">{money(v.deposits, v.asset, { cents: false })}</span>
        <span className="pcell-sub">{v.vault.kind === 'pool' ? `${v.lenders} lenders` : `${v.loans} loans`}</span>
      </div>
      <div className="pcell" role="cell" data-label="Lent out">
        <span className="pcell-top">{Math.round(v.lent * 100)}%</span>
        <span className="pcell-sub pcell-health">
          <span className="bar bar-mini" aria-hidden>
            <span style={{ width: `${Math.round(v.lent * 100)}%` }} />
          </span>
        </span>
      </div>
      <div className="pcell" role="cell" data-label="Borrowers pay">
        <span className="pcell-top">{pct(v.borrowRate)}</span>
        <span className="pcell-sub">lenders {pct(v.lenderRate)}</span>
      </div>
      <div className="pcell" role="cell" data-label="Round ends">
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

/** Everything you do to one of your Vaults, in a drawer: put money in, collect the fee, see lenders, change rules. */
function VaultDrawer({ v, onClose }: { v: MyVault; onClose: () => void }) {
  const { state: s, act } = useStore();
  const asset = v.asset;
  const vault = v.vault;
  const start = asset === 'USDC' ? 5000 : asset === 'SOL' ? 20 : 0.04;
  const [text, setText] = useState(trim(Math.min(start, walletOf(s, asset))));
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const d = vaultDetail(s, vault);
  const pool = vault.kind === 'pool';
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && !asking && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, asking]);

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
                in {vault.name} · {Math.round(v.lent * 100)}% lent
              </p>
            </div>
          </div>
          <dl className="dialog-facts drawer-facts">
            {(
              [
                ['Borrowers pay now', `${pct(v.borrowRate)} a year`],
                ['Lenders earn', `about ${pct(v.lenderRate)} a year`],
                ['Round', `${vault.termDays} days · ends ${weekday(vault.maturity)}`],
                ['Lends against', d.markets.map(unit).join(', ')],
                ['Max LTV', `${Math.round(d.maxLtv * 100)}% · sold at ${Math.round(d.liqLtv * 100)}%`],
                ['Waiting money', `${d.venue}, earns ${pct(d.venueRate)}`],
                ...(pool ? ([['Your fee', `${Math.round(vault.curatorFee * 100)}% of loan interest, fixed`]] as [string, string][]) : []),
              ] as [string, string][]
            ).map(([k, val]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{val}</dd>
              </div>
            ))}
          </dl>

          <div className="drawer-block" data-tour="vault-add">
            <AmountField id={`add-${vault.id}`} label="Put your money in" value={text} onChange={setText} asset={asset} max={walletOf(s, asset)} />
            <button type="button" className="btn btn-primary btn-block" data-tour="vault-add-btn" disabled={!(amount > 0) || amount > walletOf(s, asset) + 1e-9} onClick={() => setAsking(true)}>
              Put in {amount > 0 ? money(amount, asset) : ''}
            </button>
          </div>

          {pool && v.feeToCollect > 1e-9 && (
            <button type="button" className="btn btn-ghost btn-block" onClick={() => act((st) => claimCuratorFee(st, vault.id), { text: `Collected ${money(v.feeToCollect, asset)} in fees.` })}>
              Collect {money(v.feeToCollect, asset)} fee
            </button>
          )}
          {pool && (
            <p className="drawer-note">
              Your fee builds up as borrowers pay interest. <Hint tip="c-collect" />
            </p>
          )}

          {pool && <Lenders v={v} />}
          <Rules v={v} />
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
          done={{ title: 'Put in', amount: money(amount, asset), text: 'Lends at your rate', rows: [{ label: 'Vault', value: vault.name }] }}
        >
          <Line label={<><Glyph name="vault" size={15} /> Into</>} value={vault.name} />
          <Line label={<><Glyph name="percent" size={15} /> Waiting money earns</>} value={pct(d.venueRate)} />
        </Confirm>
      )}
    </div>
  );
}

function CreateVault({ onDone, canCancel }: { onDone: () => void; canCancel: boolean }) {
  const { state: s, act } = useStore();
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
  const curve = PRICING.find((p) => p.id === pricing)!.curve;
  const terms = LIMITS.find((l) => l.id === limit)!.terms;
  const allowed = COLLATERALS.filter((c) => c !== asset);
  const chosen = against.filter((c) => allowed.includes(c));
  const lenderFrom = bank.rate + curve[0].spread;
  const borrowFrom = lenderFrom + s.fees.protocolSpread;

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
              <span className="tile-hint">A Private Vault. Only you put money in, and you set the rules.</span>
            </button>
            <button type="button" className="tile" aria-pressed={kind === 'pool'} onClick={() => setKind('pool')}>
              <span className="tile-name">Open to other lenders</span>
              <span className="tile-hint">A Pool Vault. Anyone can lend into it. You curate it and earn a share of its interest.</span>
            </button>
          </div>
          {kind === 'pool' && (
            <>
              <div className="choices" role="radiogroup" aria-label="Your fee" data-tour="vault-fee">
                {[0.05, 0.1, 0.15, 0.2].map((f) => (
                  <button key={f} type="button" role="radio" aria-checked={fee === f} className="choice" onClick={() => setFee(f)}>
                    <span className="choice-label">{Math.round(f * 100)}% fee</span>
                    <span className="choice-hint muted-hint">of loan interest</span>
                  </button>
                ))}
              </div>
              <p className="field-note">Set once. It can&apos;t change after the Vault is made. <Hint tip="c-fee" /></p>
            </>
          )}
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">2</span>Which coin, and where does waiting money sit?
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
          <div className="choices" role="radiogroup" aria-label="Where waiting money sits">
            {banks.map((b) => (
              <button key={b.id} type="button" role="radio" aria-checked={b.id === bank.id} className="choice" onClick={() => setBankId(b.id)}>
                <span className="choice-label">{b.venue}</span>
                <span className="choice-hint">earns {pct(b.rate)}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">3</span>How long is each round?
            <Hint tip="c-term" />
          </p>
          <div className="choices" data-tour="vault-term" role="radiogroup" aria-label="Round length">
            {[7, 30, 60].map((d) => (
              <button key={d} type="button" role="radio" aria-checked={termDays === d} className="choice" onClick={() => setTermDays(d)}>
                <span className="choice-label">{d} days</span>
              </button>
            ))}
          </div>
        </div>

        <div className="step" data-tour="vault-price">
          <p className="step-label">
            <span className="step-n">4</span>Your margin
            <Hint tip="c-margin" />
          </p>
          <div className="choices" role="radiogroup" aria-label="Margin">
            {PRICING.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={pricing === p.id} className="choice" onClick={() => setPricing(p.id)}>
                <span className="choice-label">{p.label}</span>
                <span className="choice-hint">+{(p.curve[0].spread * 100).toFixed(1)} to +{(p.curve[p.curve.length - 1].spread * 100).toFixed(1)} points</span>
              </button>
            ))}
          </div>
          <p className="field-note">{PRICING.find((p) => p.id === pricing)!.hint}</p>
        </div>

        <div className="step" data-tour="vault-markets">
          <p className="step-label">
            <span className="step-n">5</span>What can borrowers put up, and how much will you lend against it? <Hint tip="c-ltv" />
          </p>
          <div className="choices" aria-label="What borrowers can put up">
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
          <div className="choices" role="radiogroup" aria-label="Lending limit">
            {LIMITS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={limit === l.id} className="choice" onClick={() => setLimit(l.id)}>
                <span className="choice-label">{l.label}</span>
                <span className="choice-hint muted-hint">sold at {Math.round(l.terms.liqLtv * 100)}%</span>
              </button>
            ))}
          </div>
          <p className="field-note">
            You lend up to {Math.round(terms.maxLtv * 100)}% of what a borrower puts up. If a loan grows to {Math.round(terms.liqLtv * 100)}% of it, some is sold to repay you.
          </p>
        </div>
      </div>

      <aside className="summary" aria-label="Your Vault">
        <p className="summary-kicker">{kind === 'private' ? 'Your Private Vault' : 'Your Pool Vault'}</p>
        <p className="summary-big" style={{ fontSize: 26 }}>
          {unit(asset)} · {termDays}-day rounds
        </p>
        <Line label="Lenders earn from" value={`${pct(lenderFrom)} a year`} tone="pos" />
        <Line label="Borrowers pay from" value={`${pct(borrowFrom)} a year`} />
        <Line label="Waiting money" value={`${bank.venue}, earns ${pct(bank.rate)}`} />
        <Line label="Lends against" value={chosen.length ? chosen.map(unit).join(', ') : 'nothing yet'} />
        {kind === 'pool' && <Line label="Your fee" value={`${Math.round(fee * 100)}% of interest`} />}
        <p className="summary-note">
          You can change the margin and LTV any time. New loans use the new rules; open loans keep theirs.{kind === 'pool' ? ' Your fee is fixed.' : ''}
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
          done={{ title: 'Vault created', amount: unit(asset), text: `${termDays}-day rounds`, rows: [{ label: 'Next', value: 'Put money in to start lending' }] }}
        >
          <Line label={<><Glyph name={kind === 'private' ? 'user' : 'users'} size={15} /> Whose money</>} value={kind === 'private' ? 'Just yours' : 'Open to others'} />
          {kind === 'pool' && <Line label={<><Glyph name="percent" size={15} /> Your fee</>} value={`${Math.round(fee * 100)}%, fixed`} />}
          <Line label={<><Glyph name="percent" size={15} /> Borrowers pay from</>} value={`${pct(borrowFrom)} a year`} tone="pos" />
          <Line label={<><Glyph name="shield-check" size={15} /> Lends against</>} value={chosen.map(unit).join(', ')} />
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

/**
 * The curator's levers, as in the live program: margin and LTV change at
 * once for new loans. Open loans keep the terms they were made on.
 */
function Rules({ v }: { v: MyVault }) {
  const { act } = useStore();
  const [open, setOpen] = useState(false);
  const vault = v.vault;
  const markets = Object.keys(vault.settings.markets) as MarketId[];
  const now = vault.settings.markets[markets[0]];
  const setLimit = (terms: MarketTerms) =>
    act(
      (st) => {
        const cur = vaultById(st, vault.id).settings;
        return updateVault(st, vault.id, YOU, { ...cur, markets: Object.fromEntries(markets.map((m) => [m, terms])) }, `max LTV ${Math.round(terms.maxLtv * 100)}%`);
      },
      { text: `Done. New loans use max LTV ${Math.round(terms.maxLtv * 100)}%. Open loans keep theirs.` },
    );
  return (
    <div className="rules">
      <button type="button" className="link" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        Change the rules {open ? '▴' : '▾'}
      </button>{' '}
      <Hint tip="c-rules" />
      {open && (
        <div className="rules-body">
          <p className="muted small">Changes apply at once to new loans. Open loans keep theirs.</p>
          <p className="field-label">Margin</p>
          <div className="choices" role="radiogroup" aria-label="Margin">
            {PRICING.map((p) => (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={JSON.stringify(vault.settings.curve) === JSON.stringify(p.curve)}
                className="choice"
                onClick={() =>
                  act((st) => updateVault(st, vault.id, YOU, { ...vaultById(st, vault.id).settings, curve: p.curve }, `margin set to ${p.label.toLowerCase()}`), {
                    text: `Done. New loans use the ${p.label.toLowerCase()}.`,
                  })
                }
              >
                <span className="choice-label">{p.label}</span>
              </button>
            ))}
          </div>
          <p className="field-label">LTV</p>
          <div className="choices" role="radiogroup" aria-label="LTV">
            {LIMITS.map((l) => (
              <button key={l.id} type="button" role="radio" aria-checked={!!now && now.maxLtv === l.terms.maxLtv} className="choice" onClick={() => setLimit(l.terms)}>
                <span className="choice-label">{l.label}</span>
                <span className="choice-hint muted-hint">sold at {Math.round(l.terms.liqLtv * 100)}%</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
