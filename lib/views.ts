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
import { borrowerQuote, floorQuote, lendable, lenderQuote, lentShare, nameOf, nowQuote, openLoans } from './sim/engine.ts';
import type { CurvePoint, MarketTerms } from './sim/types.ts';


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
  /** What the Vaults lend for this date, and what they can't. The rest is borrowed variable, offered, or left. */
  filled: number;
  unfilled: number;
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
    const here = s.vaults.filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && v.maturity === due);
    const vaults = plan.fills.length ? plan.fills.map((f) => vaultById(s, f.vaultId)) : here;
    const interest = plan.fills.reduce((a, f) => a + (f.amount * f.borrowerRate * (due - s.now)) / YEAR, 0);
    const unfilled = plan.unfilled > amount * 1e-6 ? plan.unfilled : 0;
    out.push({
      due,
      plan,
      rate: plan.filled > 0 ? plan.avgBorrowerRate : Math.min(...here.map((v) => borrowerQuote(s, v))),
      interest,
      receive: plan.filled - plan.fee,
      repay: plan.filled + interest,
      liqLtv: Math.min(...vaults.map((v) => v.settings.markets[market]!.liqLtv)),
      maxLtv: Math.min(...vaults.map((v) => v.settings.markets[market]!.maxLtv)),
      vaults,
      filled: plan.filled,
      unfilled,
    });
  }
  // Dates whose Vaults have nothing to lend show only when no date has anything.
  const some = out.filter((o) => o.filled > 0);
  return (some.length ? some : out).sort((a, b) => a.due - b.due);
}

/** The date to start on: one the Vaults fill in full, the cheapest at least a week away; else the one they fill most. */
export function defaultOption(options: BorrowOption[], now: number): BorrowOption | undefined {
  const full = options.filter((o) => !o.unfilled);
  if (!full.length) return [...options].sort((a, b) => b.filled - a.filled || a.rate - b.rate)[0];
  const week = full.filter((o) => o.due - now >= 7 * DAY);
  const pool = week.length ? week : full;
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

// ─── Offers ─────────────────────────────────────────────────────────────

/** Your offers that wait to be filled, newest first. */
export const myOffers = (s: State) => (s.offers ?? []).filter((o) => o.who === YOU).sort((a, b) => b.postedAt - a.postedAt);

/** How likely an offer at this rate is to fill, from what the Vaults for its date quote now and could quote at best. */
export function offerOdds(s: State, asset: AssetId, market: MarketId, due: number, cap: number): { word: string; tone: 'pos' | 'warn' | 'neg'; now: number | null } {
  const now = nowQuote(s, asset, market, due);
  const floor = floorQuote(s, asset, market, due);
  if (now !== null && cap >= now - 1e-9) return { word: 'Fills as lenders add money', tone: 'pos', now };
  if (floor !== null && cap >= floor - 1e-9) return { word: 'Fills once Vaults have more to lend', tone: 'warn', now };
  return { word: "Won't fill at today's rates", tone: 'neg', now };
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

// ─── Pro ────────────────────────────────────────────────────────────────


export interface VaultRow {
  vault: Vault;
  asset: AssetId;
  venue: string;
  /** What a lender earns now, all in. */
  apr: number;
  /** What the next borrower pays. */
  borrowRate: number;
  lent: number;
  deposits: number;
  open: boolean;
  mine: boolean;
}

/**
 * What a screen says a Vault has lent and what its next loan costs. The
 * engine treats an empty Vault as full (it has nothing to lend); a person
 * reads that as "0% lent, and the first loan pays the bottom of the curve".
 */
export function shownLent(s: State, v: Vault): number {
  return principalOf(v) > 1e-9 ? lentShare(s, v) : 0;
}

export function shownLenderRate(s: State, v: Vault): number {
  if (principalOf(v) > 1e-9) return lenderQuote(s, v);
  return bankOf(s, v).rate + (v.settings.curve[0]?.spread ?? 0);
}

export function shownBorrowRate(s: State, v: Vault): number {
  if (principalOf(v) > 1e-9) return borrowerQuote(s, v);
  return bankOf(s, v).rate + (v.settings.curve[0]?.spread ?? 0) + s.fees.protocolSpread;
}

export function allVaults(s: State): VaultRow[] {
  return s.vaults
    .map((v) => ({
      vault: v,
      asset: assetOf(s, v),
      venue: v.idleVenue === 'cash' ? 'Parked' : bankOf(s, v).venue,
      apr: blendedApr(s, v),
      borrowRate: shownBorrowRate(s, v),
      lent: shownLent(s, v),
      deposits: principalOf(v),
      open: v.kind === 'pool' && v.access === 'open',
      mine: v.curator === YOU,
    }))
    .sort((a, b) => LOAN_ASSETS.indexOf(a.asset) - LOAN_ASSETS.indexOf(b.asset) || a.vault.termDays - b.vault.termDays || b.deposits - a.deposits);
}

/** Everything worth knowing about one Vault before lending into it. */
export interface VaultDetail {
  vault: Vault;
  asset: AssetId;
  kind: 'Pool Vault' | 'Private Vault';
  termDays: number;
  ends: number;
  lenderApr: number;
  borrowerApr: number;
  lent: number;
  total: number;
  lendable: number;
  markets: MarketId[];
  maxLtv: number;
  liqLtv: number;
  venue: string;
  venueRate: number;
  curator: string;
  curatorFee: number;
  paidBy: number;
  loans: number;
}

export function vaultDetail(s: State, v: Vault): VaultDetail {
  const markets = Object.keys(v.settings.markets) as MarketId[];
  const first = markets.length ? v.settings.markets[markets[0]]! : { maxLtv: 0, liqLtv: 0 };
  const bank = bankOf(s, v);
  return {
    vault: v,
    asset: assetOf(s, v),
    kind: v.kind === 'pool' ? 'Pool Vault' : 'Private Vault',
    termDays: v.termDays,
    ends: v.maturity,
    lenderApr: blendedApr(s, v),
    borrowerApr: shownBorrowRate(s, v),
    lent: shownLent(s, v),
    total: principalOf(v),
    lendable: lendable(v),
    markets,
    maxLtv: first.maxLtv,
    liqLtv: first.liqLtv,
    venue: v.idleVenue === 'cash' ? 'Parked' : bank.venue,
    venueRate: v.idleVenue === 'cash' ? 0 : bank.rate,
    curator: nameOf(v.curator),
    curatorFee: v.kind === 'pool' ? v.curatorFee : 0,
    paidBy: paidBy(v, s.now),
    loans: s.loans.filter((l) => l.vaultId === v.id && l.status === 'open').length,
  };
}

export interface MyVault {
  vault: Vault;
  asset: AssetId;
  deposits: number;
  mineIn: number;
  lent: number;
  lenderRate: number;
  borrowRate: number;
  loans: number;
  feeToCollect: number;
  lenders: number;
}

export function myVaults(s: State): MyVault[] {
  return s.vaults
    .filter((v) => v.curator === YOU)
    .map((v) => ({
      vault: v,
      asset: assetOf(s, v),
      deposits: principalOf(v),
      mineIn: positionValue(s, v, YOU),
      lent: shownLent(s, v),
      lenderRate: shownLenderRate(s, v),
      borrowRate: shownBorrowRate(s, v),
      loans: openLoans(s, v.id).length,
      feeToCollect: v.curatorFeeAccrued,
      lenders: Object.values(v.seats).filter((x) => x.shares > 1e-9).length,
    }));
}

/** The three ways to price a new Vault, from careful to bold. Margins in points over the Project 0 rate. */
export const PRICING: { id: 'low' | 'mid' | 'high'; label: string; hint: string; curve: CurvePoint[] }[] = [
  { id: 'low', label: 'Low margin', hint: 'Cheaper for borrowers, so it lends out faster.', curve: [ { share: 0, spread: 0.003 }, { share: 0.8, spread: 0.008 }, { share: 1, spread: 0.015 } ] },
  { id: 'mid', label: 'Middle', hint: 'A balance of speed and rate.', curve: [ { share: 0, spread: 0.006 }, { share: 0.8, spread: 0.015 }, { share: 1, spread: 0.03 } ] },
  { id: 'high', label: 'High margin', hint: 'You earn more on each loan, but it may lend out slower.', curve: [ { share: 0, spread: 0.012 }, { share: 0.8, spread: 0.025 }, { share: 1, spread: 0.045 } ] },
];

/** How much of what is put up a Vault lends, and when it is sold. */
export const LIMITS: { id: 'careful' | 'standard' | 'bold'; label: string; terms: MarketTerms }[] = [
  { id: 'careful', label: 'Careful · 50%', terms: { maxLtv: 0.5, liqLtv: 0.62, exposureCap: 1 } },
  { id: 'standard', label: 'Standard · 65%', terms: { maxLtv: 0.65, liqLtv: 0.77, exposureCap: 1 } },
  { id: 'bold', label: 'Bold · 75%', terms: { maxLtv: 0.75, liqLtv: 0.85, exposureCap: 1 } },
];
