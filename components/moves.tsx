'use client';

import { useEffect, useRef, useState } from 'react';
import type { MarketId } from '@/lib/sim/types.ts';
import { advanceTo, setPrice, shiftBankRates } from '@/lib/sim/engine.ts';
import { DAY } from '@/lib/sim/rates.ts';
import { money, moment } from '@/lib/format';
import { useStore } from './store';
import { unit } from './ui';

const PRICED: MarketId[] = ['SOL', 'BTC', 'JITOSOL'];

/** The buttons that move the market: prices, Project 0 rates and time. Used in the top bar and on Keeper. */
export function MoveButtons({ compact }: { compact?: boolean }) {
  const { state: s, act } = useStore();
  const move = (m: MarketId, by: number) => {
    const to = Math.round(s.prices[m] * (1 + by) * 100) / 100;
    act((st) => setPrice(st, m, to), { text: `${unit(m)} is now ${money(to, 'USDC')}. Every loan against it was checked again.` });
  };
  return (
    <div className={`moves${compact ? ' moves-compact' : ''}`}>
      {PRICED.map((m) => (
        <div key={m} className="move-row">
          <span>
            {unit(m)} <span className="muted">{money(s.prices[m], 'USDC', { cents: false })}</span>
          </span>
          <span className="move-btns">
            <button type="button" className="chip-btn" data-tour={m === 'SOL' ? 'keeper-drop' : undefined} onClick={() => move(m, -0.25)}>
              −25%
            </button>
            <button type="button" className="chip-btn" onClick={() => move(m, -0.1)}>
              −10%
            </button>
            <button type="button" className="chip-btn" onClick={() => move(m, 0.1)}>
              +10%
            </button>
          </span>
        </div>
      ))}
      <div className="move-row">
        <span>Project 0 rates</span>
        <span className="move-btns">
          <button type="button" className="chip-btn" onClick={() => act((st) => shiftBankRates(st, -0.005), { text: 'Project 0 rates fell by 0.50%. New quotes moved with them. Open loans kept their rate.' })}>
            −0.5%
          </button>
          <button type="button" className="chip-btn" onClick={() => act((st) => shiftBankRates(st, 0.005), { text: 'Project 0 rates rose by 0.50%. New quotes moved with them. Open loans kept their rate.' })}>
            +0.5%
          </button>
        </span>
      </div>
      <div className="move-row">
        <span>Time</span>
        <span className="move-btns">
          <button type="button" className="chip-btn" data-tour="keeper-hour" onClick={() => act((st) => advanceTo(st, st.now + 3_600_000), { text: `Skipped to ${moment(s.now + 3_600_000)}.` })}>
            +1 hour
          </button>
          <button type="button" className="chip-btn" onClick={() => act((st) => advanceTo(st, st.now + DAY), { text: `Skipped to ${moment(s.now + DAY)}.` })}>
            +1 day
          </button>
        </span>
      </div>
    </div>
  );
}

/** Pro: a menu in the top bar to move prices, rates and time, and watch every screen react. */
export function Moves() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="wallet" ref={box}>
      <button type="button" className="wallet-btn" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        <span className="moves-long">Market moves</span>
        <span className="moves-short">Moves</span>
      </button>
      {open && (
        <div className="wallet-menu moves-menu">
          <p className="muted small">Move prices, rates and time, and watch every screen react.</p>
          <MoveButtons />
        </div>
      )}
    </div>
  );
}
