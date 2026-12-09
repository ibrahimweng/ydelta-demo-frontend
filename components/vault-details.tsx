'use client';

import { useState } from 'react';
import type { Vault } from '@/lib/sim/types.ts';
import { daysLeft, vaultDetail } from '@/lib/views';
import { dollarsShort, money, pct, weekday } from '@/lib/format';
import { useStore } from './store';
import { Coin, Hint, unit } from './ui';
import { Glyph } from './glyph';

/** The short muted line that sits beside every Estimated lending APR. */
export const APR_VARIES = 'Varies with utilization, loan income, idle yield and fees.';

const ltvPct = (n: number) => `${Math.round(n * 100)}%`;

/**
 * One Credit Vault's risk profile: its term and maturity, what it earns and
 * charges, how full it is, what it lends against and at what LTV, where its
 * unused capital sits, who runs it, and how withdrawals are paid.
 */
export function VaultDetails({ vault, head = true }: { vault: Vault; head?: boolean }) {
  const { state: s } = useStore();
  const d = vaultDetail(s, vault);
  const usd = (n: number) => dollarsShort(n * s.prices[d.asset]);
  const [more, setMore] = useState(false);
  return (
    <div className="vdetail" data-tour="lend-vault-detail">
      {head && (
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
        </div>
      )}

      {/* First: what you earn, and until when. */}
      <div className="vdetail-lead">
        <div>
          <span className="vdetail-k">
            Estimated lending APR <Hint tip="vd-lenders" />
          </span>
          <strong className="vdetail-apr tone-pos">{pct(d.lenderApr)}</strong>
          <span className="vdetail-note">{APR_VARIES}</span>
        </div>
        <div className="vdetail-when">
          <span className="vdetail-k">
            Matures <Hint tip="vd-round" />
          </span>
          <strong>{weekday(d.ends)}</strong>
          <span className="vdetail-note">
            {daysLeft(d.ends, s.now)} · {d.termDays}-day term
          </span>
        </div>
      </div>

      {/* Then: how safe it is. */}
      <dl className="vdetail-keys">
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
            Max LTV <Hint tip="vd-ltv" />
          </dt>
          <dd>{ltvPct(d.maxLtv)}</dd>
          <dd className="muted">liquidation at {ltvPct(d.liqLtv)}</dd>
        </div>
      </dl>

      {/* The rest, as a plain list, folded away. */}
      <button type="button" className="vdetail-more" aria-expanded={more} onClick={() => setMore((x) => !x)}>
        {more ? 'Fewer details' : 'More details'}
        <Glyph name="chevron-down" size={16} />
      </button>
      <div className={`fold${more ? ' is-open' : ''}`}>
        <div className="fold-in">
          <dl className="vdetail-list">
            <div>
              <dt>Total in it <Hint tip="vd-total" /></dt>
              <dd>{usd(d.total)}</dd>
            </div>
            <div>
              <dt>Borrowers pay <Hint tip="vd-borrowers" /></dt>
              <dd>from {pct(d.borrowerApr)} Fixed APR</dd>
            </div>
            <div>
              <dt>Liquidation LTV <Hint tip="vd-liq" /></dt>
              <dd>{ltvPct(d.liqLtv)}</dd>
            </div>
            <div>
              <dt>Idle venue <Hint tip="vd-waiting" /></dt>
              <dd>
                {d.venue}
                <span className="muted"> · {d.venueRate > 0 ? `earns ${pct(d.venueRate)}` : 'earns nothing'}</span>
              </dd>
            </div>
            <div>
              <dt>Curator fee <Hint tip="vd-fee" /></dt>
              <dd>{d.curatorFee > 0 ? `${Math.round(d.curatorFee * 100)}% of loan interest` : 'None'}</dd>
            </div>
            <div>
              <dt>Withdrawals <Hint tip="vd-takeout" /></dt>
              <dd>
                Any time
                <span className="muted"> · ready by about {weekday(d.paidBy)}</span>
              </dd>
            </div>
            <div>
              <dt>Curator</dt>
              <dd>{d.curator}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}

/** The amount in a Vault, short, for tiles. */
export const vaultTotal = (s: ReturnType<typeof useStore>['state'], v: Vault) => {
  const d = vaultDetail(s, v);
  return { usd: dollarsShort(d.total * s.prices[d.asset]), coin: money(d.total, d.asset) };
};
