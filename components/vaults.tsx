'use client';

import type { Vault } from '@/lib/sim/types.ts';
import { allVaults } from '@/lib/views';
import { day, dollarsShort, pct } from '@/lib/format';
import { useStore } from './store';
import { Coin, Hint, unit } from './ui';

/** Pro: every Vault on one table, the way a trader compares them. */
export function AllVaults({ onLend }: { onLend: (v: Vault) => void }) {
  const { state: s } = useStore();
  const rows = allVaults(s);
  return (
    <section className="pro-page" aria-labelledby="vaults-title">
      <h2 id="vaults-title" className="panel-title">
        All Vaults
        <span className="panel-sub">Every Vault, what lenders earn in it, what borrowers pay, and how much of it is lent out.</span>
      </h2>
      <div className="table-wrap" data-tour="vaults-table">
        <table className="table">
          <thead>
            <tr>
              <th>Vault</th>
              <th data-tour="vaults-rates">
                Lenders earn <Hint>An estimate: the fixed rates of its loans mixed with what its waiting money earns.</Hint>
              </th>
              <th>
                Borrowers pay <Hint>The rate the next loan from this Vault gets, fixed until the round ends.</Hint>
              </th>
              <th>Lent out</th>
              <th>In it</th>
              <th>Round ends</th>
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
      <p className="muted small">
        {rows.length} Vaults across {unit('USDC')}, {unit('SOL')} and {unit('BTC')}. Private Vaults lend one owner&apos;s money only.
      </p>
    </section>
  );
}
