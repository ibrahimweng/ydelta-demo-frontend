'use client';

import { useEffect, useState } from 'react';
import type { AssetId, Vault } from '@/lib/sim/types.ts';
import type { Tab } from '@/lib/tabs';
import { nameOf, paidBy } from '@/lib/sim/engine.ts';
import { LOAN_ASSETS, YOU, allVaults, changeRows, spreadRange, vaultDetail, type VaultRow } from '@/lib/views';
import { day, dollarsShort, inDays, moment, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { Box, Coin, Hint, LayoutToggle, unit, useLayout } from './ui';

type Kind = 'all' | 'pool' | 'private';
const TERMS = [7, 30, 60];

/** Pro: every Vault on one list, the way a trader compares them, with what each one is before lending into it. */
export function AllVaults({ onLend, go }: { onLend: (v: Vault) => void; go: (t: Tab) => void }) {
  const { state: s } = useStore();
  const all = allVaults(s);
  const [only, setOnly] = useState<'all' | 'mine'>('all');
  const [asset, setAsset] = useState<AssetId | 'all'>('all');
  const [term, setTerm] = useState<number | 'all'>('all');
  const [kind, setKind] = useState<Kind>('all');
  const [layout, setLayout] = useLayout('ydelta-vaults-layout');
  const [openId, setOpenId] = useState<string | null>(null);
  const mineCount = all.filter((r) => r.mine).length;
  const rows = all.filter(
    (r) => (only === 'all' || r.mine) && (asset === 'all' || r.asset === asset) && (term === 'all' || r.vault.termDays === term) && (kind === 'all' || r.vault.kind === kind),
  );
  const filtered = asset !== 'all' || term !== 'all' || kind !== 'all';
  const clear = () => {
    setAsset('all');
    setTerm('all');
    setKind('all');
  };
  // The walkthrough points at the first Lend button there is.
  const firstOpen = rows.find((r) => r.open)?.vault.id;
  const opened = all.find((r) => r.vault.id === openId);
  const usd = (r: VaultRow, n: number) => dollarsShort(n * s.prices[r.asset]);

  const actions = (r: VaultRow, small: boolean) => (
    <>
      <button type="button" className={`btn btn-ghost ${small ? 'btn-sm' : 'btn-row'}`} onClick={() => setOpenId(r.vault.id)}>
        View details
      </button>
      {r.open ? (
        <button type="button" className={`btn btn-ghost ${small ? 'btn-sm' : 'btn-row'}`} data-tour={r.vault.id === firstOpen ? 'vaults-lend' : undefined} onClick={() => onLend(r.vault)}>
          Lend
        </button>
      ) : (
        <span className="muted small">{r.mine ? 'Managed by you' : 'Private'}</span>
      )}
    </>
  );

  return (
    <section className="pro-page" aria-labelledby="vaults-title">
      <h2 id="vaults-title" className="panel-title">
        All Vaults
        <span className="panel-sub">Every Credit Vault, with its Estimated lending APR, New-loan APR and utilization.</span>
      </h2>
      <div className="vaults-bar">
        <div className="list-bar">
          <div className="seg" role="tablist" aria-label="Show">
            <button type="button" role="tab" aria-selected={only === 'all'} onClick={() => setOnly('all')}>
              All <span className="seg-n">{all.length}</span>
            </button>
            <button type="button" role="tab" aria-selected={only === 'mine'} onClick={() => setOnly('mine')}>
              Managed by you {mineCount > 0 && <span className="seg-n">{mineCount}</span>}
            </button>
          </div>
          <LayoutToggle value={layout} onChange={setLayout} />
        </div>
        <div className="vaults-filters">
          <Filter
            label="Asset"
            value={asset}
            onChange={setAsset}
            options={[
              { value: 'all', label: 'All assets' },
              ...LOAN_ASSETS.map((a) => ({ value: a, label: <><Coin asset={a} size={16} /> {unit(a)}</> })),
            ]}
          />
          <Filter
            label="Term"
            value={term}
            onChange={setTerm}
            options={[{ value: 'all', label: 'All terms' }, ...TERMS.map((d) => ({ value: d, label: `${d} days` }))]}
          />
          <Filter
            label="Pool or Private"
            value={kind}
            onChange={setKind}
            options={[
              { value: 'all', label: 'Pool and Private' },
              { value: 'pool', label: 'Pool' },
              { value: 'private', label: 'Private' },
            ]}
          />
        </div>
      </div>

      {!rows.length ? (
        only === 'mine' && !mineCount ? (
          <p className="empty-line">
            You don&apos;t manage a Vault yet.{' '}
            <a
              className="btn-link"
              href="/app?tab=mine"
              onClick={(e) => {
                e.preventDefault();
                go('mine');
              }}
            >
              Create a Vault in Curate <Glyph name="arrow-right" size={14} />
            </a>
          </p>
        ) : (
          <p className="empty-line">
            No Vaults match these filters.{' '}
            <button type="button" className="btn-link" onClick={clear}>
              Show all
            </button>
          </p>
        )
      ) : layout === 'grid' ? (
        <div className="vgrid" data-tour="vaults-table">
          {rows.map((r, i) => (
            <Box
              key={r.vault.id}
              asset={r.asset}
              title={r.vault.name}
              sub={`${r.vault.kind === 'pool' ? 'Pool' : 'Private'} · ${r.vault.termDays}-day rounds · Idle venue: ${r.venue}`}
              label={
                <span data-tour={i === 0 ? 'vaults-rates' : undefined}>
                  Estimated lending APR <Hint tip="av-lenders" />
                </span>
              }
              figure={r.y.netApr === null ? 'No capital yet' : pct(r.y.netApr)}
              tone={r.y.netApr === null ? undefined : 'pos'}
              flag={r.mine ? { text: 'Managed by you', tone: 'pos' } : undefined}
              onOpen={() => setOpenId(r.vault.id)}
              facts={[
                [
                  <>New-loan APR <Hint tip="av-borrowers" /></>,
                  <>
                    {pct(r.y.newLoanApr)}
                    {r.y.noLiquidity && <span className="fact-sub">No borrowing liquidity</span>}
                  </>,
                ],
                [<>Utilization <Hint tip="av-lent" /></>, `${Math.round(r.y.utilization * 100)}%`],
                [<>Total supplied <Hint tip="av-in" /></>, usd(r, r.deposits)],
                [<>Maturity <Hint tip="av-round" /></>, day(r.vault.maturity)],
              ]}
            >
              {actions(r, false)}
            </Box>
          ))}
        </div>
      ) : (
        <div className="table-wrap" data-tour="vaults-table">
          <table className="table vaults-table">
            <thead>
              <tr>
                <th>Vault</th>
                <th data-tour="vaults-rates" className="th-wrap">
                  Estimated lending{' '}
                  <span className="nowrap">
                    APR <Hint tip="av-lenders" />
                  </span>
                </th>
                <th>
                  New-loan APR <Hint tip="av-borrowers" />
                </th>
                <th>
                  Utilization <Hint tip="av-lent" />
                </th>
                <th className="th-wrap">
                  Total{' '}
                  <span className="nowrap">
                    supplied <Hint tip="av-in" />
                  </span>
                </th>
                <th>
                  Maturity <Hint tip="av-round" />
                </th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.vault.id}>
                  <td>
                    <span className="vault-cell">
                      <Coin asset={r.asset} size={24} />
                      <span>
                        <button type="button" className="vault-name" onClick={() => setOpenId(r.vault.id)}>
                          {r.vault.name}
                        </button>
                        <span className="muted small">
                          {r.vault.kind === 'pool' ? 'Pool' : 'Private'} · {r.vault.termDays}-day rounds
                          {r.mine && ' · Managed by you'}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td className="num">
                    <span className="cell-stack">
                      {r.y.netApr === null ? <span className="muted">No capital yet</span> : <span className="tone-pos">{pct(r.y.netApr)}</span>}
                      <span className="muted small">{r.y.idleApr > 0 ? `${r.venue} · ${pct(r.y.idleApr)} idle` : `${r.venue} · no idle yield`}</span>
                    </span>
                  </td>
                  <td className="num">
                    <span className="cell-stack">
                      <span>{pct(r.y.newLoanApr)}</span>
                      {r.y.noLiquidity && <span className="muted small">No borrowing liquidity</span>}
                    </span>
                  </td>
                  <td className="num">
                    <span className="cell-stack">
                      <span>
                        <span className="mini-bar" aria-hidden>
                          <span style={{ width: `${Math.round(r.y.utilization * 100)}%` }} />
                        </span>
                        {Math.round(r.y.utilization * 100)}%
                      </span>
                      <span className="muted small">{usd(r, r.y.available)} available</span>
                    </span>
                  </td>
                  <td className="num">{usd(r, r.deposits)}</td>
                  <td className="num">
                    <span className="cell-stack">
                      <span>{day(r.vault.maturity)}</span>
                      <span className="muted small">{inDays(r.vault.maturity, s.now)}</span>
                    </span>
                  </td>
                  <td className="num">
                    <span className="row-actions">{actions(r, true)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">
        {filtered || only === 'mine' ? `${rows.length} of ${all.length} Vaults. ` : `${all.length} Vaults across ${unit('USDC')}, ${unit('SOL')} and ${unit('BTC')}. `}
        Private Vaults lend one owner&apos;s capital only.
      </p>
      {opened && <VaultInfo r={opened} onLend={() => onLend(opened.vault)} onClose={() => setOpenId(null)} />}
    </section>
  );
}

/** One filter: a compact segmented control. */
function Filter<T extends string | number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
}) {
  return (
    <div className="seg seg-filter" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * One Vault's details, in a drawer from the right: its rates, who runs it and
 * for what fee, the collateral it accepts at which LTVs, when its round ends,
 * and what it can lend now. Then the way in.
 */
function VaultInfo({ r, onLend, onClose }: { r: VaultRow; onLend: () => void; onClose: () => void }) {
  const { state: s } = useStore();
  const v = r.vault;
  const d = vaultDetail(s, v);
  const y = d.y;
  const usd = (n: number) => dollarsShort(n * s.prices[r.asset]);
  const pending = v.pending;
  const change = pending ? changeRows(v.settings, pending.settings) : [];
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);

  const facts: [React.ReactNode, React.ReactNode, string?][] = [
    ['Curator', v.curator === YOU ? 'You' : nameOf(v.curator)],
    ['Curator fee', d.curatorFee > 0 ? `${Math.round(d.curatorFee * 100)}% of loan interest` : 'None', 'av-fee'],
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
        {spreadRange(v.settings.curve)}
        <span className="fact-sub">From 0% to 100% utilization</span>
      </>,
      'c-margin',
    ],
    ['Utilization', `${Math.round(y.utilization * 100)}%`, 'av-lent'],
    ['Total supplied', usd(d.total), 'av-in'],
    ['Available liquidity', usd(y.available), 'av-liquidity'],
    [
      'Maturity',
      <>
        {moment(v.maturity)}
        <span className="fact-sub">
          {v.termDays}-day rounds · {inDays(v.maturity, s.now)}
        </span>
      </>,
      'av-round',
    ],
    ['Withdrawal paid by', weekday(paidBy(v, s.now)), 'vd-takeout'],
  ];

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={v.name}>
        <div className="drawer-top">
          <p className="drawer-title">{v.kind === 'pool' ? 'Pool Vault' : 'Private Vault'}</p>
          <button type="button" className="kit-x" aria-label="Close" onClick={onClose}>
            <Glyph name="x" size={18} />
          </button>
        </div>
        <div className="drawer-body">
          <div className="drawer-head">
            <Coin asset={r.asset} size={36} />
            <div>
              <p className={`drawer-figure${y.netApr === null ? '' : ' tone-pos'}`}>{y.netApr === null ? 'No capital yet' : pct(y.netApr)}</p>
              <p className="muted">
                Estimated lending APR · {v.name}
              </p>
            </div>
          </div>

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

          <div>
            <p className="group-title drawer-sub">
              Accepted collateral <Hint tip="av-ltv" />
            </p>
            <dl className="dialog-facts drawer-facts collateral-facts">
              <div className="collateral-head">
                <dt>Collateral</dt>
                <dd>Maximum borrowing LTV · Liquidation LTV</dd>
              </div>
              {d.rules.map((x) => (
                <div key={x.market}>
                  <dt className="collateral-name">
                    <Coin asset={x.market} size={16} /> {unit(x.market)}
                  </dt>
                  <dd>
                    {Math.round(x.maxLtv * 100)}% · {Math.round(x.liqLtv * 100)}%
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {pending && change.length > 0 && (
            <div>
              <p className="group-title drawer-sub">
                Proposed, from {weekday(pending.appliesAt)} <Hint tip="c-pending" />
              </p>
              <dl className="dialog-facts drawer-facts">
                {change.map((c) => (
                  <div key={c.label}>
                    <dt>{c.label}</dt>
                    <dd>
                      {c.now} → {c.next}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          )}

          {r.open ? (
            <div className="drawer-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  onClose();
                  onLend();
                }}
              >
                Lend into this Vault
              </button>
            </div>
          ) : (
            <p className="drawer-note">{r.mine ? 'You manage this Private Vault. Supply to it from Curate.' : 'A Private Vault lends its owner’s capital only.'}</p>
          )}
        </div>
      </aside>
    </div>
  );
}
