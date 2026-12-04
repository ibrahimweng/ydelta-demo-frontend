'use client';

import type { Vault } from '@/lib/sim/types.ts';
import { vaultDetail } from '@/lib/views';
import { day, dollarsShort, money, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Coin, Hint, unit } from './ui';

/**
 * One Credit Vault's risk profile: how long it lends, what it earns and
 * charges, how full it is, what it lends against and at what LTV, where its
 * waiting money sits, and who runs it.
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
              {d.kind} · run by {d.curator}
            </span>
          </span>
        </span>
        <span className="vdetail-total">
          <span className="muted">Total in it</span>
          <strong>{usd(d.total)}</strong>
        </span>
      </div>

      <dl className="vdetail-grid">
        <div>
          <dt>Round</dt>
          <dd>{d.termDays} days</dd>
          <dd className="muted">ends {weekday(d.ends)}</dd>
        </div>
        <div>
          <dt>
            Lenders earn <Hint>An estimate: the fixed rates of its loans mixed with what its waiting money earns.</Hint>
          </dt>
          <dd className="tone-pos">{pct(d.lenderApr)}</dd>
          <dd className="muted">a year</dd>
        </div>
        <div>
          <dt>
            Borrowers pay <Hint>The rate the next loan from this Vault gets, fixed until the round ends.</Hint>
          </dt>
          <dd>{pct(d.borrowerApr)}</dd>
          <dd className="muted">from, a year</dd>
        </div>
        <div>
          <dt>Lent out</dt>
          <dd>{Math.round(d.lent * 100)}%</dd>
          <dd className="muted">{usd(d.lendable)} free</dd>
        </div>
        <div>
          <dt>Lends against</dt>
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
            Max LTV <Hint>Borrowers can take up to this share of what they put up. If a loan grows to the sale LTV, some of what was put up is sold to repay the Vault.</Hint>
          </dt>
          <dd>{Math.round(d.maxLtv * 100)}%</dd>
          <dd className="muted">sold at {Math.round(d.liqLtv * 100)}%</dd>
        </div>
        <div>
          <dt>Waiting money</dt>
          <dd>{d.venue}</dd>
          <dd className="muted">{d.venueRate > 0 ? `earns ${pct(d.venueRate)}` : 'earns nothing'}</dd>
        </div>
        <div>
          <dt>Curator fee</dt>
          <dd>{d.curatorFee > 0 ? `${Math.round(d.curatorFee * 100)}%` : 'None'}</dd>
          <dd className="muted">of loan interest</dd>
        </div>
        <div>
          <dt>
            Taking it out <Hint>Ask any time. You are paid as the Vault&apos;s loans are repaid, at the latest by this date.</Hint>
          </dt>
          <dd>any time</dd>
          <dd className="muted">paid by {day(d.paidBy)}</dd>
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
