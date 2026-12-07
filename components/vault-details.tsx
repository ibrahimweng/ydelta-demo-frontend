'use client';

import type { Vault } from '@/lib/sim/types.ts';
import { daysLeft, vaultDetail } from '@/lib/views';
import { dollarsShort, money, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Coin, Hint, unit } from './ui';

/** The short muted line that sits beside every Estimated lending APR. */
export const APR_VARIES = 'Varies with utilization, loan income, idle yield and fees.';

const ltvPct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * One Credit Vault's risk profile: its term and maturity, what it earns and
 * charges, how full it is, what it lends against and at what LTV, where its
 * unused capital sits, who runs it, and how withdrawals are paid.
 */
export function VaultDetails({ vault }: { vault: Vault }) {
  const { state: s } = useStore();
  const d = vaultDetail(s, vault);
  const usd = (n: number) => dollarsShort(n * s.prices[d.asset]);
  return (
    <div className="vdetail" data-tour="lend-vault-detail">
      <div className="vdetail-head">
        <span className="vdetail-name">
          <Coin asset={d.asset} size={24} />
          <span>
            <strong>{d.vault.name}</strong>
            <span className="muted">
              {d.kind} · curator {d.curator}
            </span>
          </span>
        </span>
        <span className="vdetail-total">
          <span className="muted">Total in it <Hint tip="vd-total" /></span>
          <strong>{usd(d.total)}</strong>
        </span>
      </div>

      <dl className="vdetail-grid">
        <div>
          <dt>Term <Hint tip="vd-round" /></dt>
          <dd>{d.termDays} days</dd>
          <dd className="muted">
            {daysLeft(d.ends, s.now)} · matures {weekday(d.ends)}
          </dd>
        </div>
        <div>
          <dt>
            Estimated lending APR <Hint tip="vd-lenders" />
          </dt>
          <dd className="tone-pos">{pct(d.lenderApr)}</dd>
          <dd className="muted">{APR_VARIES}</dd>
        </div>
        <div>
          <dt>
            Borrowers pay <Hint tip="vd-borrowers" />
          </dt>
          <dd>from {pct(d.borrowerApr)}</dd>
          <dd className="muted">Fixed APR</dd>
        </div>
        <div>
          <dt>Utilization <Hint tip="vd-lent" /></dt>
          <dd>{Math.round(d.lent * 100)}%</dd>
          <dd className="muted">{usd(d.lendable)} free</dd>
        </div>
        <div>
          <dt>Lends against <Hint tip="vd-against" /></dt>
          <dd className="vdetail-coins">
            {d.markets.map((m) => (
              <span key={m}>
                <Coin asset={m} size={16} /> {unit(m)}
              </span>
            ))}
          </dd>
          <dd className="muted">{d.loans} open loans</dd>
        </div>
        <div>
          <dt>
            Maximum borrowing LTV <Hint tip="vd-ltv" />
          </dt>
          <dd>{ltvPct(d.maxLtv)}</dd>
          <dd className="muted">the most a new loan takes</dd>
        </div>
        <div>
          <dt>
            Liquidation LTV <Hint tip="vd-liq" />
          </dt>
          <dd>{ltvPct(d.liqLtv)}</dd>
          <dd className="muted">debt ÷ collateral value</dd>
        </div>
        <div>
          <dt>Idle venue <Hint tip="vd-waiting" /></dt>
          <dd>{d.venue}</dd>
          <dd className="muted">{d.venueRate > 0 ? `unused capital earns ${pct(d.venueRate)}` : 'unused capital earns nothing'}</dd>
        </div>
        <div>
          <dt>Curator fee <Hint tip="vd-fee" /></dt>
          <dd>{d.curatorFee > 0 ? `${Math.round(d.curatorFee * 100)}%` : 'None'}</dd>
          <dd className="muted">of loan interest</dd>
        </div>
        <div className="vdetail-wide">
          <dt>
            Withdrawals <Hint tip="vd-takeout" />
          </dt>
          <dd>Request a withdrawal at any time.</dd>
          <dd className="muted">
            Estimated ready to withdraw by {weekday(d.paidBy)}, as loans are repaid or recovered and as liquidity frees up. You then Withdraw to wallet.
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** The amount in a Vault, short, for tiles. */
export const vaultTotal = (s: ReturnType<typeof useStore>['state'], v: Vault) => {
  const d = vaultDetail(s, v);
  return { usd: dollarsShort(d.total * s.prices[d.asset]), coin: money(d.total, d.asset) };
};
