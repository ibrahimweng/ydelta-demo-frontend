/**
 * What each screen shows, worked out from the protocol's own state. Every
 * figure here comes from the engine in lib/sim, which follows yDelta's rules:
 * a Vault quotes the Project 0 rate plus a margin that rises as more of it is
 * lent, every loan of a term is due on the Vault's one maturity date, and the
 * rate is fixed from the moment a loan opens.
 */
import type { AssetId, Loan, MarketId, State, TakePlan, Vault } from './sim/types.ts';
import {
  assetOf,
  bankById,
  bankOf,
  blendedApr,
  cutoffAt,
  graceEnd,
  lendingBlock,
  loanLtv,
  owedTotal,
  paidBy,
  planTake,
  positionValue,
  principalOf,
  queuedShares,
  realizedPerShare,
  vaultById,
} from './sim/engine.ts';
import { DAY, YEAR } from './sim/rates.ts';

export const YOU = 'you';

/** What can be lent and borrowed. */
export const LOAN_ASSETS: AssetId[] = ['USDC', 'SOL', 'BTC'];
/** What can be put up against a loan. */
export const COLLATERALS: MarketId[] = ['USDC', 'SOL', 'BTC', 'JITOSOL'];
/** The highest rate the app ever accepts on your behalf: it is only a ceiling, the quote decides the rate. */
export const ANY_RATE = 0.6;

export const walletOf = (s: State, asset: AssetId) => s.wallets[YOU]?.[asset] ?? 0;

/** A wallet in dollars. */
export function walletDollars(s: State): number {
  const w = s.wallets[YOU] ?? {};
  return Object.entries(w).reduce((a, [k, n]) => a + (n ?? 0) * s.prices[k as AssetId], 0);
}

// ─── Lend ───────────────────────────────────────────────────────────────

export interface LendChoice {
  vault: Vault;
  apr: number;
  /** When the current term ends. */
  ends: number;
  /** Room left before the Vault's deposit cap, in the asset. */
  room: number;
  deposited: number;
  venue: string;
  /** Can take money now. */
  open: boolean;
}

/** The Vaults anyone can lend into, for one asset, grouped by term length, best rate first in each. */
export function lendChoices(s: State, asset: AssetId): { termDays: number; options: LendChoice[] }[] {
  const vaults = s.vaults.filter((v) => assetOf(s, v) === asset && v.kind === 'pool' && v.access === 'open');
  const byTerm = new Map<number, LendChoice[]>();
  for (const v of vaults) {
    const room = Math.max(0, v.settings.depositCap - principalOf(v));
    const choice: LendChoice = {
      vault: v,
      apr: blendedApr(s, v),
      ends: v.maturity,
      room,
      deposited: principalOf(v),
      venue: bankOf(s, v).venue,
      open: room > 0,
    };
    byTerm.set(v.termDays, [...(byTerm.get(v.termDays) ?? []), choice]);
  }
  return [...byTerm.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([termDays, options]) => ({ termDays, options: options.sort((a, b) => Number(b.open) - Number(a.open) || b.apr - a.apr) }));
}

/** Roughly what a deposit earns by the end of the Vault's current term, at today's rate. */
export function earnedBy(s: State, v: Vault, amount: number): number {
  return amount * blendedApr(s, v) * Math.max(0, v.maturity - s.now) / YEAR;
}

/** The latest a withdrawal asked for now is paid. */
export const paidByIfAskedNow = (s: State, v: Vault) => paidBy(v, s.now);

// ─── Borrow ─────────────────────────────────────────────────────────────

export interface BorrowOption {
  due: number;
  plan: TakePlan;
  rate: number;
  /** Interest to the due date, in the borrowed asset. */
  interest: number;
  /** What lands in your wallet: the amount less the opening fee. */
  receive: number;
  /** What you pay back by the due date. */
  repay: number;
  /** The tightest sale limit among the Vaults lending, as a share of collateral value. */
  liqLtv: number;
  maxLtv: number;
  /** Every Vault lending this loan. */
  vaults: Vault[];
}

/** Every due date a loan of `amount` can be had for, cheapest first. */
export function borrowOptions(s: State, asset: AssetId, market: MarketId, amount: number, collateral: number): BorrowOption[] {
  if (asset === market || !(amount > 0)) return [];
  const dues = [
    ...new Set(
      s.vaults
        .filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && !lendingBlock(s, v, market))
        .map((v) => v.maturity),
    ),
  ];
  const out: BorrowOption[] = [];
  for (const due of dues) {
    const plan = planTake(s, market, YOU, amount, ANY_RATE, collateral, { asset, due });
    if (plan.filled <= 0 || plan.unfilled > amount * 1e-6) continue;
    const vaults = plan.fills.map((f) => vaultById(s, f.vaultId));
    const interest = plan.fills.reduce((a, f) => a + (f.amount * f.borrowerRate * (due - s.now)) / YEAR, 0);
    out.push({
      due,
      plan,
      rate: plan.avgBorrowerRate,
      interest,
      receive: plan.filled - plan.fee,
      repay: plan.filled + interest,
      liqLtv: Math.min(...vaults.map((v) => v.settings.markets[market]!.liqLtv)),
      maxLtv: Math.min(...vaults.map((v) => v.settings.markets[market]!.maxLtv)),
      vaults,
    });
  }
  return out.sort((a, b) => a.due - b.due);
}

/** The date to start on: the cheapest at least a week away, or the cheapest of all. */
export function defaultOption(options: BorrowOption[], now: number): BorrowOption | undefined {
  const week = options.filter((o) => o.due - now >= 7 * DAY);
  const pool = week.length ? week : options;
  return [...pool].sort((a, b) => a.rate - b.rate)[0];
}

/** The most any Vault lends against this collateral, as a share of its value. */
export function bestMaxLtv(s: State, asset: AssetId, market: MarketId): number {
  const ltvs = s.vaults
    .filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && !lendingBlock(s, v, market))
    .map((v) => v.settings.markets[market]!.maxLtv);
  return ltvs.length ? Math.max(...ltvs) : 0;
}

/** The collateral price, in dollars, at which a loan starts to be sold. */
export function salePrice(s: State, asset: AssetId, owed: number, collateral: number, liqLtv: number): number {
  if (!(collateral > 0)) return 0;
  return (owed * s.prices[asset]) / (collateral * liqLtv);
}

// ─── Switch a Project 0 loan to fixed ───────────────────────────────────

export interface FixOption {
  due: number;
  rate: number;
  fixedCost: number;
  variableCost: number;
}

export function p0Loan(s: State) {
  const a = s.p0Accounts[YOU];
  if (!a || a.debt < 1) return null;
  const bank = bankById(s, a.bankId);
  const [market, collateral] = (Object.entries(a.collateral) as [MarketId, number][]).sort((x, y) => y[1] - x[1])[0] ?? [];
  if (!market) return null;
  return { asset: bank.asset, debt: a.debt, rate: bank.borrowRate, market, collateral };
}

export function fixOptions(s: State): FixOption[] {
  const loan = p0Loan(s);
  if (!loan) return [];
  const principal = loan.debt / (1 - s.fees.origination);
  const out: FixOption[] = [];
  for (const due of new Set(s.vaults.filter((v) => assetOf(s, v) === loan.asset && v.settings.markets[loan.market] && !lendingBlock(s, v, loan.market)).map((v) => v.maturity))) {
    const plan = planTake(s, loan.market, YOU, principal, ANY_RATE, loan.collateral, { asset: loan.asset, due });
    if (plan.unfilled > principal * 1e-9) continue;
    const t = (due - s.now) / YEAR;
    out.push({
      due,
      rate: plan.avgBorrowerRate,
      fixedCost: principal * plan.avgBorrowerRate * t + (principal - loan.debt),
      variableCost: loan.debt * loan.rate * t,
    });
  }
  return out.sort((a, b) => a.due - b.due);
}

// ─── Your money ─────────────────────────────────────────────────────────

export interface Deposit {
  vault: Vault;
  asset: AssetId;
  value: number;
  apr: number;
  /** Already asked to take out, and when it is paid at the latest. */
  leaving: number;
  leavingBy: number | null;
  /** Paid out and ready to move to the wallet. */
  ready: number;
}

export function deposits(s: State): Deposit[] {
  return s.vaults
    .filter((v) => v.seats[YOU] && (v.seats[YOU].shares > 1e-9 || v.seats[YOU].withdrawable > 1e-6))
    .map((v) => {
      const mine = v.queue.filter((q) => q.lender === YOU);
      return {
        vault: v,
        asset: assetOf(s, v),
        value: positionValue(s, v, YOU),
        apr: blendedApr(s, v),
        leaving: queuedShares(v, YOU) * realizedPerShare(v),
        leavingBy: mine.length ? Math.max(...mine.map((q) => q.payBy)) : null,
        ready: v.seats[YOU].withdrawable,
      };
    });
}

export interface MyLoan {
  loan: Loan;
  vault: Vault;
  asset: AssetId;
  owed: number;
  ltv: number;
  /** Repay by this, or what you put up is sold. */
  lastDay: number;
  overdue: boolean;
}

export function myLoans(s: State): MyLoan[] {
  return s.loans
    .filter((l) => l.borrower === YOU && l.status !== 'closed')
    .map((l) => {
      const v = vaultById(s, l.vaultId);
      return {
        loan: l,
        vault: v,
        asset: assetOf(s, v),
        owed: owedTotal(l, s.now),
        ltv: loanLtv(s, l),
        lastDay: graceEnd(l.due),
        overdue: s.now >= l.due,
      };
    })
    .sort((a, b) => a.loan.due - b.loan.due);
}

/** Your own history, newest first. */
export function myHistory(s: State) {
  return s.events.filter((e) => e.wallets?.includes(YOU));
}

/** The next moment worth skipping to: a due date, a last day to repay, or the end of a term you are paid at. */
export function nextDate(s: State): number | null {
  const ts: number[] = [];
  for (const l of myLoans(s)) ts.push(l.overdue ? l.lastDay : l.loan.due);
  for (const d of deposits(s)) {
    if (d.leavingBy) ts.push(d.leavingBy);
    else ts.push(d.vault.maturity);
  }
  const later = ts.filter((t) => t > s.now);
  return later.length ? Math.min(...later) : null;
}

export { cutoffAt, DAY };
