import type { AssetId } from './sim/types.ts';
import { UNIT } from './sim/engine.ts';
import { DAY, HOUR } from './sim/rates.ts';

/** An amount of an asset as people read it: dollars for USDC, the coin's own unit otherwise. */
export function money(n: number, asset: AssetId, opts: { cents?: boolean } = {}): string {
  if (asset === 'USDC') {
    const cents = opts.cents ?? true;
    return `$${n.toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })}`;
  }
  const digits = Math.abs(n) >= 100 ? 2 : Math.abs(n) >= 1 ? 3 : 5;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: digits })} ${UNIT[asset]}`;
}

/** Dollars, short: $12.3M, $800K, $1,250. */
export function dollarsShort(n: number): string {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)}M`;
  if (n >= 1e4) return `$${Math.round(n / 1e3)}K`;
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Dates and times are shown in the visitor's own time zone.

/** "12 Dec" */
export function day(t: number): string {
  const d = new Date(t);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** "Sat 12 Dec" */
export function weekday(t: number): string {
  return `${DAYS[new Date(t).getDay()]} ${day(t)}`;
}

/** "13:05" */
export function clock(t: number): string {
  const d = new Date(t);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** "12 Dec, 13:05" */
export function dayTime(t: number): string {
  return `${day(t)}, ${clock(t)}`;
}

/** "Sat 12 Dec, 13:05" */
export function moment(t: number): string {
  return `${weekday(t)}, ${clock(t)}`;
}

/** "12:00 UTC" */
export function utcClock(t: number): string {
  const d = new Date(t);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}

/** A repayment deadline, in local time and UTC: "Thu 10 Dec, 13:00 (12:00 UTC)". */
export function deadline(t: number): string {
  return `${moment(t)} (${utcClock(t)})`;
}

/** How far the test clock is ahead of real time: "5 days ahead of today", "3 hours ahead of real time". */
export function aheadText(ms: number): string {
  if (ms >= DAY - HOUR / 2) {
    const days = Math.round(ms / DAY);
    return `${days} ${days === 1 ? 'day' : 'days'} ahead of today`;
  }
  const hours = Math.max(1, Math.round(ms / HOUR));
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} ahead of real time`;
}

/** "in 18 days", "tomorrow", "today", "2 days ago" */
export function inDays(t: number, now: number): string {
  const d = Math.round((t - now) / DAY);
  if (d === 0) return 'today';
  if (d === 1) return 'tomorrow';
  if (d === -1) return 'yesterday';
  return d > 0 ? `in ${d} days` : `${-d} days ago`;
}

/** A number typed into a box, or 0. */
export function parseAmount(text: string): number {
  const n = Number(text.replace(/[,\s$]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}
