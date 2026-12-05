'use client';

import type { Vault } from '@/lib/sim/types.ts';
import { allVaults } from '@/lib/views';
import { day, dollarsShort, pct } from '@/lib/format';
import { useStore } from './store';
import { useState } from 'react';
import { Box, Coin, Hint, LayoutToggle, unit, useLayout } from './ui';

/** Pro: every Vault on one table, the way a trader compares them. */
export function AllVaults({ onLend }: { onLend: (v: Vault) => void }) {
  const { state: s } = useStore();
  const all = allVaults(s);
  const [only, setOnly] = useState<'all' | 'mine'>('all');
  const [layout, setLayout] = useLayout('ydelta-vaults-layout');
  const mineCount = all.filter((r) => r.mine).length;
  const rows = only === 'mine' ? all.filter((r) => r.mine) : all;
  return (
    <section className="pro-page" aria-labelledby="vaults-title">
      <h2 id="vaults-title" className="panel-title">
        All Vaults
        <span className="panel-sub">Every Vault, what lenders earn in it, what borrowers pay, and how much of it is lent out.</span>
      </h2>
      <div className="list-bar">
        <div className="seg" role="tablist" aria-label="Show">
          <button type="button" role="tab" aria-selected={only === 'all'} onClick={() => setOnly('all')}>
            All <span className="seg-n">{all.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={only === 'mine'} onClick={() => setOnly('mine')}>
            Mine {mineCount > 0 && <span className="seg-n">{mineCount}</span>}
          </button>
        </div>
        <LayoutToggle value={layout} onChange={setLayout} />
      </div>
      {!rows.length ? (
        <p className="empty-line">You don&apos;t run a Vault yet. Create one in Curate.</p>
      ) : layout === 'grid' ? (
        <div className="vgrid" data-tour="vaults-table">
          {rows.map((r, i) => (
            <Box
              key={r.vault.id}
              asset={r.asset}
              title={r.vault.name}
              sub={`${r.vault.kind === 'pool' ? 'Pool' : 'Private'} · ${r.vault.termDays}-day rounds · ${r.venue}`}
              label={<span data-tour={i === 0 ? 'vaults-rates' : undefined}>Lenders earn <Hint tip="av-lenders" /></span>}
              figure={pct(r.apr)}
              tone="pos"
              flag={r.mine ? { text: 'Yours', tone: 'pos' } : undefined}
              facts={[
                [<>Borrowers pay <Hint tip="av-borrowers" /></>, pct(r.borrowRate)],
                [<>Lent out <Hint tip="av-lent" /></>, `${Math.round(r.lent * 100)}%`],
                [<>In it <Hint tip="av-in" /></>, dollarsShort(r.deposits * s.prices[r.asset])],
                [<>Round ends <Hint tip="av-round" /></>, day(r.vault.maturity)],
              ]}
            >
              {r.open ? (
                <button type="button" className="btn btn-ghost btn-row" data-tour={i === 0 ? 'vaults-lend' : undefined} onClick={() => onLend(r.vault)}>
                  Lend
                </button>
              ) : (
                <span className="muted small">{r.mine ? 'Yours' : 'Private'}</span>
              )}
            </Box>
          ))}
        </div>
      ) : (
      <div className="table-wrap" data-tour="vaults-table">
        <table className="table">
          <thead>
            <tr>
              <th>Vault</th>
              <th data-tour="vaults-rates">
                Lenders earn <Hint tip="av-lenders" />
              </th>
              <th>
                Borrowers pay <Hint tip="av-borrowers" />
              </th>
              <th>Lent out <Hint tip="av-lent" /></th>
              <th>In it <Hint tip="av-in" /></th>
              <th>Round ends <Hint tip="av-round" /></th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.vault.id}>
                <td>
                  <span className="vault-cell">
                    <Coin asset={r.asset} size={24} />
                    <span>
                      <strong>{r.vault.name}</strong>
                      <span className="muted small">
                        {r.vault.kind === 'pool' ? 'Pool' : 'Private'} · {r.vault.termDays}-day rounds · waiting money: {r.venue}
                        {r.mine && ' · yours'}
                      </span>
                    </span>
                  </span>
                </td>
                <td className="tone-pos num">{pct(r.apr)}</td>
                <td className="num">{pct(r.borrowRate)}</td>
                <td className="num">
                  <span className="mini-bar" aria-hidden>
                    <span style={{ width: `${Math.round(r.lent * 100)}%` }} />
                  </span>
                  {Math.round(r.lent * 100)}%
                </td>
                <td className="num">{dollarsShort(r.deposits * s.prices[r.asset])}</td>
                <td className="num">{day(r.vault.maturity)}</td>
                <td className="num">
                  {r.open ? (
                    <button type="button" className="btn btn-ghost btn-sm" data-tour={i === 0 ? 'vaults-lend' : undefined} onClick={() => onLend(r.vault)}>
                      Lend
                    </button>
                  ) : (
                    <span className="muted small">{r.mine ? 'Yours' : 'Private'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      <p className="muted small">
        {all.length} Vaults across {unit('USDC')}, {unit('SOL')} and {unit('BTC')}. Private Vaults lend one owner&apos;s money only.
      </p>
    </section>
  );
}
