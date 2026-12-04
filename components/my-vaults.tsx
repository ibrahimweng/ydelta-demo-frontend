'use client';

import { useRef, useState } from 'react';
import type { AssetId, MarketId, MarketTerms } from '@/lib/sim/types.ts';
import { claimCuratorFee, createVault, deposit, nameOf, navPerShare, updateVault, vaultById } from '@/lib/sim/engine.ts';
import { COLLATERALS, LIMITS, LOAN_ASSETS, PRICING, YOU, myVaults, walletOf, type MyVault } from '@/lib/views';
import { day, inDays, money, moment, parseAmount, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { AmountField, Coin, Confirm, Hint, Line, trim, unit } from './ui';

type Kind = 'private' | 'pool';
const SAMPLE_BORROWER = 'gus';
const SAMPLE_LENDERS = ['lena', 'sade'];

/** Pro: make your own Vault and run it. Private for your own money, or a Pool other people lend into, with you as its curator. */
export function MyVaults() {
  const { state: s } = useStore();
  const mine = myVaults(s);
  const [creating, setCreating] = useState(mine.length === 0);
  return (
    <section className="pro-page" aria-labelledby="mine-title">
      <div className="money-head">
        <h2 id="mine-title" className="panel-title">
          Curate
          <span className="panel-sub">Run a Credit Vault: a Pool Vault for other lenders, or a Private Vault for your own money.</span>
        </h2>
        {!creating && (
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            Create a Vault
          </button>
        )}
      </div>
      {creating && <CreateVault onDone={() => setCreating(false)} canCancel={mine.length > 0} />}
      {mine.map((v) => (
        <VaultCard key={v.vault.id} v={v} />
      ))}
    </section>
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
            <span className="step-n">1</span>Whose money will it lend?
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
              <p className="field-note">Set once. It can&apos;t change after the Vault is made.</p>
            </>
          )}
        </div>

        <div className="step">
          <p className="step-label">
            <span className="step-n">2</span>Which coin, and where does waiting money sit?
            <Hint>Money not lent yet sits in a Project 0 pool and earns there.</Hint>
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
            <Hint>Every loan from your Vault is due when the round ends. Then a new round starts.</Hint>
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
            <Hint>Your rate is the Project 0 rate plus your margin. The margin rises as more of the Vault is lent, so the last money out earns the most.</Hint>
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
            <span className="step-n">5</span>What can borrowers put up, and how much will you lend against it?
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

function VaultCard({ v }: { v: MyVault }) {
  const { state: s, act } = useStore();
  const asset = v.asset;
  const start = asset === 'USDC' ? 5000 : asset === 'SOL' ? 20 : 0.04;
  const [text, setText] = useState(trim(Math.min(start, walletOf(s, asset))));
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const vault = v.vault;
  const markets = Object.keys(vault.settings.markets) as MarketId[];
  const pool = vault.kind === 'pool';

  return (
    <article className="card vault-card">
      <div className="card-top">
        <div className="card-name">
          <Coin asset={asset} size={30} />
          <div>
            <p className="card-title">
              {vault.name} <span className="pill-tag">{pool ? `Pool · you curate it · ${Math.round(vault.curatorFee * 100)}% fee` : 'Private'}</span>
            </p>
            <p className="muted small">
              {vault.termDays}-day rounds · waiting money {vault.idleVenue === 'cash' ? 'parked' : `in ${s.banks.find((b) => b.id === vault.bankId)!.venue}`} · lends against{' '}
              {markets.map(unit).join(', ')}
              {vault.lendingPaused && ' · lending paused'}
            </p>
          </div>
        </div>
        <div className="card-date">
          <span className="muted small">Round ends</span>
          <strong>{weekday(vault.maturity)}</strong>
          <span className="muted small">{inDays(vault.maturity, s.now)}</span>
        </div>
      </div>

      <div className="vault-stats">
        <div className="stat">
          <span className="stat-label">In it</span>
          <span className="stat-value">{money(v.deposits, asset)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Lent out</span>
          <span className="stat-value">{Math.round(v.lent * 100)}%</span>
        </div>
        <div className="stat">
          <span className="stat-label">Borrowers pay now</span>
          <span className="stat-value">{pct(v.borrowRate)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">{pool ? 'Lenders' : 'Loans'}</span>
          <span className="stat-value">{pool ? v.lenders : v.loans}</span>
        </div>
        {pool && (
          <div className="stat">
            <span className="stat-label">Your fee</span>
            <span className="stat-value tone-pos">{money(v.feeToCollect, asset)}</span>
          </div>
        )}
      </div>

      <div className="vault-add" data-tour="vault-add">
        <AmountField id={`add-${vault.id}`} label="Put your money in" value={text} onChange={setText} asset={asset} max={walletOf(s, asset)} />
        <button type="button" className="btn btn-primary" data-tour="vault-add-btn" disabled={!(amount > 0) || amount > walletOf(s, asset) + 1e-9} onClick={() => setAsking(true)}>
          Put in {amount > 0 ? money(amount, asset) : ''}
        </button>
      </div>

      <div className="card-actions vault-actions">
        {pool && v.feeToCollect > 1e-9 && (
          <button type="button" className="btn btn-primary" onClick={() => act((st) => claimCuratorFee(st, vault.id), { text: `Collected ${money(v.feeToCollect, asset)} in fees.` })}>
            Collect fee
          </button>
        )}
      </div>

      {pool && <Lenders v={v} />}
      <Rules v={v} />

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
          <Line label={<><Glyph name="percent" size={15} /> Waiting money earns</>} value={vault.idleVenue === 'cash' ? 'nothing (parked)' : pct(s.banks.find((b) => b.id === vault.bankId)!.rate)} />
        </Confirm>
      )}
    </article>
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
      <p className="group-title">Lenders</p>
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
      </button>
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
