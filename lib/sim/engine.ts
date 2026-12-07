import type {
  AssetId,
  Bank,
  EventAbout,
  Fill,
  Loan,
  MarketId,
  Offer,
  Result,
  RoleId,
  Skip,
  State,
  TakePlan,
  Vault,
  VaultSettings,
} from './types.ts';
import { DAY, HOUR, YEAR, avgSpread, interest, shareAtSpread, spreadAt } from './rates.ts';

/** Half a cent, in dollars. */
const EPS = 0.005;
const ALL_LENDING: RoleId[] = ['lender', 'private', 'curator'];

// Reads

export const UNIT: Record<AssetId, string> = { USDC: 'USDC', SOL: 'SOL', JITOSOL: 'JitoSOL', BTC: 'BTC' };

export const vaultById = (s: State, id: string): Vault => s.vaults.find((v) => v.id === id) as Vault;
export const bankById = (s: State, id: string): Bank => s.banks.find((b) => b.id === id) as Bank;
export const bankOf = (s: State, v: Vault): Bank => bankById(s, v.bankId);
/** The asset a Vault takes in and lends out. Every amount of the Vault and its loans is in this asset. */
export const assetOf = (s: State, v: Vault): AssetId => bankOf(s, v).asset;
export const loanAsset = (s: State, l: Loan): AssetId => assetOf(s, vaultById(s, l.vaultId));
/** A dollar figure in units of an asset. Fees and minimums are set in dollars. */
export const inAsset = (s: State, asset: AssetId, dollars: number) => dollars / s.prices[asset];
/** Half a cent, in units of an asset. An amount of this or less is treated as zero. */
export const dust = (s: State, asset: AssetId) => inAsset(s, asset, EPS);
const vaultDust = (s: State, v: Vault) => dust(s, assetOf(s, v));
/** What one unit of a loan's collateral is worth, in units of the asset that was borrowed. */
export const collateralPrice = (s: State, l: Loan) => s.prices[l.market] / s.prices[loanAsset(s, l)];
export const loanById = (s: State, id: string): Loan => s.loans.find((l) => l.id === id) as Loan;
export const principalOf = (v: Vault) => v.idleP0 + v.held + v.lent;
export const idleOf = (v: Vault) => v.idleP0 + v.held;
export const realizedPerShare = (v: Vault) => (v.shares > 0 ? principalOf(v) / v.shares : 1);
export const queuedShares = (v: Vault, lender?: string) =>
  v.queue.filter((r) => !lender || r.lender === lender).reduce((a, r) => a + r.shares, 0);
export const owedQueue = (v: Vault) => queuedShares(v) * realizedPerShare(v);
export const lendable = (v: Vault) => Math.max(0, idleOf(v) - owedQueue(v));
export const cutoffAt = (v: Vault) => v.maturity - DAY;
export const noticeAt = (v: Vault) => v.maturity - 3 * DAY;
export const graceEnd = (due: number) => due + DAY;
export const openLoans = (s: State, vaultId?: string) =>
  s.loans.filter((l) => l.status !== 'closed' && (!vaultId || l.vaultId === vaultId));

/** Principal of the loans made in, or renewed into, the Vault's current term. */
export function termLent(s: State, v: Vault): number {
  return openLoans(s, v.id)
    .filter((l) => l.status === 'open' && l.termIndex === v.termIndex)
    .reduce((a, l) => a + l.principal, 0);
}

export function lentShare(s: State, v: Vault): number {
  const base = principalOf(v) - owedQueue(v);
  const top = termLent(s, v);
  if (base <= vaultDust(s, v) || top >= base) return 1;
  return top / base;
}

export const lenderQuote = (s: State, v: Vault) => bankOf(s, v).rate + spreadAt(v.settings.curve, lentShare(s, v));
export const borrowerQuote = (s: State, v: Vault) => lenderQuote(s, v) + s.fees.protocolSpread;

export function accrued(l: Loan, now: number) {
  const dt = l.status === 'closed' ? 0 : Math.max(0, now - l.lastAccrual);
  return {
    lender: l.owedLender + interest(l.principal, l.lenderRate, dt),
    protocol: l.owedProtocol + interest(l.principal, l.borrowerRate - l.lenderRate, dt),
  };
}

export function owedTotal(l: Loan, now: number): number {
  const a = accrued(l, now);
  return l.principal + a.lender + a.protocol + l.owedFees;
}

/**
 * Repaying before maturity costs an early repayment fee, paid to the Vault's lenders. Until the
 * protocol sets its formula, the demo charges this share of the interest the repaid principal
 * would still accrue up to maturity.
 */
export const EARLY_REPAY_SHARE = 0.5;

/** The early repayment fee on each unit of principal repaid now: 0 at or after maturity. */
export const earlyFeeRate = (l: Loan, now: number) => (l.status === 'open' && now < l.due ? (EARLY_REPAY_SHARE * l.borrowerRate * (l.due - now)) / YEAR : 0);

/** What closing a loan now takes, part by part. */
export function payoff(l: Loan, now: number) {
  const a = accrued(l, now);
  const interestNow = a.lender + a.protocol;
  // Principal already due at a renewal is not repaid early.
  const early = Math.max(0, l.principal - l.dueAmount) * earlyFeeRate(l, now);
  return { principal: l.principal, interest: interestNow, fees: l.owedFees, early, total: l.principal + interestNow + l.owedFees + early };
}

export function loanLtv(s: State, l: Loan): number {
  const value = l.collateral * collateralPrice(s, l);
  return value > 0 ? owedTotal(l, s.now) / value : Infinity;
}

export function navPerShare(s: State, v: Vault): number {
  if (v.shares <= 0) return 1;
  const net = openLoans(s, v.id).reduce((a, l) => a + accrued(l, s.now).lender * (1 - v.curatorFee), 0);
  return (principalOf(v) + net) / v.shares;
}

/** What a lender's shares are worth at the share price, which counts interest that open loans have accrued and not paid yet. */
export const positionValue = (s: State, v: Vault, who: string) => (v.seats[who]?.shares ?? 0) * navPerShare(s, v);

export function blendedApr(s: State, v: Vault): number {
  const p = principalOf(v);
  if (p <= vaultDust(s, v)) return 0;
  const loans = openLoans(s, v.id).reduce((a, l) => a + l.principal * l.lenderRate * (1 - v.curatorFee), 0);
  return (v.idleP0 * bankOf(s, v).rate + loans) / p;
}

/** A Vault's yearly return split by where it comes from, each as a rate on the whole Vault. */
export function yieldMix(s: State, v: Vault) {
  const p = principalOf(v);
  if (p <= 0) return { loans: 0, idle: 0, lentShare: 0, lentRate: 0, waitingRate: 0 };
  const loans = openLoans(s, v.id).reduce((a, l) => a + l.principal * l.lenderRate * (1 - v.curatorFee), 0);
  const idle = v.idleP0 * bankOf(s, v).rate;
  const waiting = p - v.lent;
  return {
    /** Each source's part of the Vault's yearly rate. They add up to the rate. */
    loans: loans / p,
    idle: idle / p,
    /** The part of the Vault's money that is out on loans. */
    lentShare: v.lent / p,
    /** What the lent part and the waiting part each earn on their own. */
    lentRate: v.lent > 0 ? loans / v.lent : 0,
    waitingRate: waiting > 0 ? idle / waiting : 0,
  };
}

/** Why a Vault cannot lend in a Market right now, or null when it can. */
export function lendingBlock(s: State, v: Vault, market: MarketId): string | null {
  if (!v.settings.markets[market]) return 'Does not quote in this Market';
  if (v.lendingPaused) return 'The curator has paused lending';
  if (s.now >= cutoffAt(v)) return 'Past the cutoff. It lends again at maturity';
  return null;
}

/** The latest date a withdrawal request filed now, or already filed, is paid. */
export function paidBy(v: Vault, filedAt: number): number {
  return filedAt < cutoffAt(v) ? graceEnd(v.maturity) : graceEnd(v.maturity + v.termDays * DAY);
}

function settingsForNextTerm(v: Vault): VaultSettings {
  return v.pending && v.pending.appliesAt <= v.maturity ? v.pending.settings : v.settings;
}

// Helpers that change a draft

const clone = (s: State): State => structuredClone(s);
const ok = (state: State): Result => ({ ok: true, state });
const fail = (error: string): Result => ({ ok: false, error });
/** An amount of an asset, written out for the event feed and for messages. */
export function amountText(n: number, asset: AssetId): string {
  if (asset === 'USDC') return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 100 ? 2 : 4 })} ${UNIT[asset]}`;
}
const usd = (s: State, v: Vault, n: number) => amountText(n, assetOf(s, v));
const pct = (n: number) => `${(n * 100).toFixed(2)}%`;

function log(s: State, roles: RoleId[], title: string, detail?: string, tone?: 'due' | 'deadline' | 'ok' | 'risk', about: EventAbout = {}) {
  s.seq += 1;
  s.events.unshift({ id: s.seq, t: s.now, roles, title, detail, tone, ...about });
  if (s.events.length > 400) s.events.length = 400;
}

function credit(s: State, who: string, asset: AssetId, amount: number) {
  const w = (s.wallets[who] ??= {});
  w[asset] = (w[asset] ?? 0) + amount;
}

const balance = (s: State, who: string, asset: AssetId) => s.wallets[who]?.[asset] ?? 0;

function accrueLoan(l: Loan, t: number) {
  if (l.status === 'closed' || t <= l.lastAccrual) return;
  const a = accrued(l, t);
  l.owedLender = a.lender;
  l.owedProtocol = a.protocol;
  l.lastAccrual = t;
}

function accrueAll(s: State, t: number) {
  const dt = t - s.now;
  if (dt <= 0) return;
  for (const v of s.vaults) {
    const rate = bankOf(s, v).rate;
    const y = interest(v.idleP0, rate, dt);
    v.idleP0 += y;
    v.termYield += y;
    if (v.idleVenue === 'p0') {
      for (const seat of Object.values(v.seats)) seat.withdrawable += interest(seat.withdrawable, rate, dt);
    }
  }
  for (const l of s.loans) accrueLoan(l, t);
  for (const a of Object.values(s.p0Accounts)) a.debt += interest(a.debt, bankById(s, a.bankId).borrowRate, dt);
}

/** A protocol fee collected on a loan of this Vault. A set share funds the insurance vault. */
function protocolIncome(s: State, v: Vault, amount: number) {
  if (amount <= 0) return;
  const price = s.prices[assetOf(s, v)];
  const ins = amount * s.fees.insuranceShare;
  s.protocolFees += (amount - ins) * price;
  s.insuranceVault += ins * price;
  v.insurancePaidIn += ins;
}

function collectLenderInterest(v: Vault, amount: number) {
  if (amount <= 0) return;
  const fee = amount * v.curatorFee;
  v.curatorFeeAccrued += fee;
  v.held += amount - fee;
  v.termYield += amount - fee;
}

function drawIdle(v: Vault, amount: number) {
  const fromP0 = Math.min(v.idleP0, amount);
  v.idleP0 -= fromP0;
  v.held -= amount - fromP0;
}

function payQueue(s: State, v: Vault): number {
  let total = 0;
  const d = vaultDust(s, v);
  while (v.queue.length > 0 && idleOf(v) > d) {
    const r = v.queue[0];
    const price = realizedPerShare(v);
    const before = principalOf(v);
    const value = r.shares * price;
    const pay = Math.min(value, idleOf(v));
    const burn = pay >= value - d ? r.shares : pay / price;
    drawIdle(v, pay);
    v.shares -= burn;
    const seat = v.seats[r.lender];
    seat.shares = Math.max(0, seat.shares - burn);
    seat.withdrawable += pay;
    v.termYield *= before > 0 ? 1 - pay / before : 1;
    r.shares -= burn;
    total += pay;
    if (r.shares <= 1e-6) v.queue.shift();
    log(
      s,
      ALL_LENDING,
      `Exit queue of ${v.name} paid ${usd(s, v, pay)} to ${nameOf(r.lender)}`,
      r.shares <= 1e-6 ? 'The request is paid in full.' : `${usd(s, v, r.shares * price)} is still owed on this request.`,
      'ok',
      { vaultId: v.id, wallets: [r.lender], note: `The exit queue paid ${usd(s, v, pay)}. Ready to withdraw to the wallet.` },
    );
  }
  return total;
}

function placeHeld(s: State, v: Vault): number {
  if (v.idleVenue !== 'p0') return 0;
  const neededFromHeld = Math.max(0, owedQueue(v) - v.idleP0);
  const amount = Math.max(0, v.held - neededFromHeld);
  if (amount <= vaultDust(s, v)) return 0;
  v.held -= amount;
  v.idleP0 += amount;
  return amount;
}

/** Runs after money reaches a Vault. The keeper service pays the queue and places the rest. */
function afterInflow(s: State, v: Vault) {
  if (s.keeperAuto) {
    payQueue(s, v);
    placeHeld(s, v);
  }
  matchOffers(s);
}

function closeLoan(s: State, l: Loan, how: Loan['closedHow']) {
  if (l.collateral > 0) credit(s, l.borrower, l.market, l.collateral);
  l.collateral = 0;
  l.principal = 0;
  l.owedLender = 0;
  l.owedProtocol = 0;
  l.owedFees = 0;
  l.dueAmount = 0;
  l.dueAmountBy = null;
  l.status = 'closed';
  l.closedHow = how;
  l.closedAt = s.now;
}

/** A principal loss. Covered by the term's yield, then the insurance vault, then lender principal. */
function writeOff(s: State, v: Vault, l: Loan, shortfall: number) {
  if (shortfall <= vaultDust(s, v)) return;
  v.lent -= shortfall;
  l.principal -= shortfall;
  const fromYield = Math.min(shortfall, v.termYield);
  v.termYield -= fromYield;
  let fromInsurance = 0;
  if (v.kind === 'pool') {
    const cap = Math.max(0, v.insurancePaidIn * s.fees.insuranceMultiple - v.insuranceDrawn);
    const price = s.prices[assetOf(s, v)];
    fromInsurance = Math.min(shortfall - fromYield, cap, s.insuranceVault / price);
    s.insuranceVault -= fromInsurance * price;
    v.insuranceDrawn += fromInsurance;
    v.held += fromInsurance;
  }
  const fromPrincipal = shortfall - fromYield - fromInsurance;
  v.lossToPrincipal += fromPrincipal;
  log(
    s,
    ['lender', 'private', 'curator'],
    `${v.name} wrote off ${usd(s, v, shortfall)} on a loan to ${nameOf(l.borrower)}`,
    `Covered by the term's yield ${usd(s, v, fromYield)}, the insurance vault ${usd(s, v, fromInsurance)}, lender principal ${usd(s, v, fromPrincipal)}.`,
    'due',
    { vaultId: v.id, note: `A loan in this Vault lost ${usd(s, v, shortfall)}. ${usd(s, v, fromPrincipal)} of that came out of lenders' deposits.` },
  );
}

interface Target {
  principal: number;
  lenderInterest: number;
  protocol: number;
}

/** Repays a debt from a loan's collateral, under the three cases of the loss table. */
function recover(s: State, l: Loan, v: Vault, target: Target, by: string) {
  const k = s.fees.keeperFee;
  const r = s.fees.resolutionFee;
  const owed = target.principal + target.lenderInterest + target.protocol;
  const price = collateralPrice(s, l);
  const value = l.collateral * price;
  let repay = owed;
  let taken = owed * (1 + k + r);
  let resolutionFee = owed * r;
  if (value < owed * (1 + k + r)) {
    taken = value;
    if (value >= owed * (1 + k)) {
      resolutionFee = value - owed * (1 + k);
    } else {
      repay = value / (1 + k);
      resolutionFee = 0;
    }
  }
  const keeperGain = taken - repay - resolutionFee;
  let left = repay;
  const toPrincipal = Math.min(left, target.principal);
  left -= toPrincipal;
  const toInterest = Math.min(left, target.lenderInterest);
  left -= toInterest;
  const toProtocol = Math.min(left, target.protocol);
  l.collateral = Math.max(0, l.collateral - taken / price);
  l.principal -= toPrincipal;
  v.lent -= toPrincipal;
  v.held += toPrincipal;
  l.owedLender = Math.max(0, l.owedLender - toInterest);
  collectLenderInterest(v, toInterest);
  const feesPaid = Math.min(toProtocol, l.owedFees);
  l.owedFees -= feesPaid;
  l.owedProtocol = Math.max(0, l.owedProtocol - (toProtocol - feesPaid));
  protocolIncome(s, v, toProtocol + resolutionFee);
  const asset = assetOf(s, v);
  s.keeperEarned += keeperGain * s.prices[asset];
  credit(s, by, asset, keeperGain);
  return { repay, taken, keeperGain, resolutionFee, shortPrincipal: target.principal - toPrincipal };
}

function fullTarget(l: Loan): Target {
  return { principal: l.principal, lenderInterest: l.owedLender, protocol: l.owedProtocol + l.owedFees };
}

// Names (set by the seed)

let names: Record<string, string> = {};
export const setNames = (n: Record<string, string>) => {
  names = n;
};
export const nameOf = (id: string) => names[id] ?? id;

// Lender actions

export function deposit(s0: State, vaultId: string, who: string, amount: number): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  if (!(amount > 0)) return fail('Enter an amount to deposit.');
  if (v.kind === 'private' && who !== v.curator) return fail('Only its own lender can deposit into a Private Vault.');
  const asset = assetOf(s, v);
  const d = dust(s, asset);
  if (balance(s, who, asset) < amount - d) return fail(`Your wallet holds ${usd(s, v, balance(s, who, asset))}.`);
  if (principalOf(v) + amount > v.settings.depositCap + d) {
    return fail(`This Vault accepts ${usd(s, v, Math.max(0, v.settings.depositCap - principalOf(v)))} more before it reaches its deposit cap.`);
  }
  const nav = navPerShare(s, v);
  const shares = amount / nav;
  credit(s, who, asset, -amount);
  if (v.idleVenue === 'p0') v.idleP0 += amount;
  else v.held += amount;
  v.shares += shares;
  const seat = (v.seats[who] ??= { shares: 0, withdrawable: 0 });
  seat.shares += shares;
  log(s, ALL_LENDING, `${nameOf(who)} deposited ${usd(s, v, amount)} into ${v.name}`, `Bought shares at ${nav.toFixed(4)} ${UNIT[asset]} each.`, 'ok', { vaultId: v.id, wallets: [who], note: `Deposited ${usd(s, v, amount)}.` });
  afterInflow(s, v);
  return ok(s);
}

export function requestWithdraw(s0: State, vaultId: string, who: string, amount: number): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  const seat = v.seats[who];
  const price = realizedPerShare(v);
  const free = seat ? seat.shares - queuedShares(v, who) : 0;
  const freeValue = free * price;
  const d = vaultDust(s, v);
  if (!(amount > 0)) return fail('Enter an amount to withdraw.');
  if (amount > freeValue + d) return fail(`The most you can request now is ${usd(s, v, freeValue)}, your exit value.`);
  const all = amount >= freeValue - d;
  const min = inAsset(s, assetOf(s, v), s.fees.minWithdraw);
  if (!all && amount < min) return fail(`A request must be at least ${usd(s, v, min)}, or all of your shares.`);
  s.seq += 1;
  v.queue.push({ id: `q${s.seq}`, lender: who, shares: all ? free : amount / price, filedAt: s.now, payBy: paidBy(v, s.now) });
  log(
    s,
    ALL_LENDING,
    `${nameOf(who)} requested a withdrawal of ${usd(s, v, amount)} from ${v.name}`,
    'The request joins the exit queue and cannot be cancelled.',
    'deadline',
    { vaultId: v.id, wallets: [who], note: `Requested a withdrawal of ${usd(s, v, amount)}. Queued.` },
  );
  if (s.keeperAuto) payQueue(s, v);
  return ok(s);
}

export function withdrawBalance(s0: State, vaultId: string, who: string): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  const seat = v.seats[who];
  if (!seat || seat.withdrawable <= vaultDust(s, v)) return fail('There is nothing to withdraw yet.');
  const amount = seat.withdrawable;
  seat.withdrawable = 0;
  credit(s, who, assetOf(s, v), amount);
  log(s, ['lender', 'private'], `${nameOf(who)} withdrew ${usd(s, v, amount)} to their wallet`, `From their withdrawable balance in ${v.name}.`, 'ok', { vaultId: v.id, wallets: [who], note: `Withdrew ${usd(s, v, amount)} to the wallet.` });
  return ok(s);
}

// Borrowing

function lentInMarket(s: State, v: Vault, market: MarketId): number {
  return openLoans(s, v.id)
    .filter((l) => l.market === market)
    .reduce((a, l) => a + l.principal, 0);
}

export interface TakeOptions {
  /** The asset to borrow. USDC when left out. */
  asset?: AssetId;
  /** Only Vaults whose current term ends at this moment, so every part of the loan is due then. Any due date when left out. */
  due?: number;
}

/** Walks the quotes for one asset against one collateral, cheapest first, and fills each Vault up to the borrower's limit. */
export function planTake(s: State, market: MarketId, who: string, amount: number, limit: number, collateral: number, opts: TakeOptions = {}): TakePlan {
  const asset = opts.asset ?? 'USDC';
  const value = (collateral * s.prices[market]) / s.prices[asset];
  const ltv = value > 0 ? amount / value : Infinity;
  const minLoan = inAsset(s, asset, s.fees.minLoan);
  const fills: Fill[] = [];
  const skips: Skip[] = [];
  const candidates: Vault[] = [];
  for (const v of s.vaults) {
    if (assetOf(s, v) !== asset || !v.settings.markets[market]) continue;
    if (opts.due && v.maturity !== opts.due) continue;
    const block = lendingBlock(s, v, market);
    if (block) skips.push({ vaultId: v.id, reason: block });
    else candidates.push(v);
  }
  candidates.sort((a, b) => borrowerQuote(s, a) - borrowerQuote(s, b));
  let remaining = amount;
  for (const v of candidates) {
    if (remaining <= dust(s, asset)) break;
    const terms = v.settings.markets[market]!;
    if (v.curator === who) {
      skips.push({ vaultId: v.id, reason: 'You curate this Vault' });
      continue;
    }
    if (ltv > terms.maxLtv + 1e-9) {
      skips.push({ vaultId: v.id, reason: `Your LTV of ${(ltv * 100).toFixed(1)}% is above its limit of ${(terms.maxLtv * 100).toFixed(0)}%` });
      continue;
    }
    const base = principalOf(v) - owedQueue(v);
    const from = lentShare(s, v);
    const rate = bankOf(s, v).rate;
    const top = shareAtSpread(v.settings.curve, limit - rate - s.fees.protocolSpread);
    if (top <= from + 1e-9) {
      skips.push({ vaultId: v.id, reason: 'Its rate is above your limit' });
      continue;
    }
    const room = terms.exposureCap * principalOf(v) - lentInMarket(s, v, market);
    const fill = Math.min(remaining, (top - from) * base, lendable(v), room);
    if (fill < minLoan - 1e-9) {
      skips.push({ vaultId: v.id, reason: lendable(v) < minLoan ? 'It has no money to lend' : 'The fill would be under the minimum loan size' });
      continue;
    }
    const to = from + fill / base;
    const lenderRate = rate + avgSpread(v.settings.curve, from, to);
    fills.push({
      vaultId: v.id,
      amount: fill,
      lenderRate,
      borrowerRate: lenderRate + s.fees.protocolSpread,
      due: v.maturity,
      fromShare: from,
      toShare: to,
    });
    remaining -= fill;
  }
  const filled = fills.reduce((a, f) => a + f.amount, 0);
  return {
    fills,
    skips,
    filled,
    unfilled: Math.max(0, amount - filled),
    avgBorrowerRate: filled > 0 ? fills.reduce((a, f) => a + f.amount * f.borrowerRate, 0) / filled : 0,
    ltv,
    fee: filled * s.fees.origination,
  };
}

/** The lowest rate limit that fills the whole order, rounded up to 0.01%, or null when no limit does. */
export function lowestLimit(s: State, market: MarketId, who: string, amount: number, collateral: number, opts: TakeOptions = {}): number | null {
  const tiny = amount * 1e-9;
  let lo = 0;
  let hi = 0.6;
  if (planTake(s, market, who, amount, hi, collateral, opts).unfilled > tiny) return null;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (planTake(s, market, who, amount, mid, collateral, opts).unfilled > tiny) lo = mid;
    else hi = mid;
  }
  return Math.ceil(hi * 10000 - 1e-6) / 10000;
}

function openFills(s: State, plan: TakePlan, market: MarketId, who: string, collateral: number, amount: number, rateFloor = 0) {
  for (const f0 of plan.fills) {
    // A filled offer pays the rate it set when that is above the Vault's quote; lenders get the difference.
    const lift = Math.max(0, rateFloor - f0.borrowerRate);
    const f = { ...f0, borrowerRate: f0.borrowerRate + lift, lenderRate: f0.lenderRate + lift };
    const v = vaultById(s, f.vaultId);
    const terms = v.settings.markets[market]!;
    s.seq += 1;
    drawIdle(v, f.amount);
    v.lent += f.amount;
    protocolIncome(s, v, f.amount * s.fees.origination);
    s.loans.push({
      id: `L${s.seq}`,
      vaultId: v.id,
      market,
      borrower: who,
      principal: f.amount,
      lenderRate: f.lenderRate,
      borrowerRate: f.borrowerRate,
      fundedAt: s.now,
      due: v.maturity,
      termIndex: v.termIndex,
      collateral: collateral * (f.amount / amount),
      maxLtv: terms.maxLtv,
      liqLtv: terms.liqLtv,
      owedLender: 0,
      owedProtocol: 0,
      owedFees: 0,
      lastAccrual: s.now,
      recurring: false,
      rateLimit: null,
      renewals: 0,
      next: null,
      dueAmount: 0,
      dueAmountBy: null,
      status: 'open',
    });
    log(
      s,
      ['borrower', 'lender', 'private', 'curator'],
      `${v.name} lent ${usd(s, v, f.amount)} to ${nameOf(who)} at ${pct(f.borrowerRate)}`,
      `Matched and funded. The Vault earns ${pct(f.lenderRate)}, fixed until maturity.`,
      'ok',
      { vaultId: v.id, loanId: s.loans[s.loans.length - 1].id, wallets: [who], note: `Borrowed ${usd(s, v, f.amount)} at ${pct(f.borrowerRate)} Fixed APR, until maturity.` },
    );
  }
}

export function take(s0: State, market: MarketId, who: string, amount: number, limit: number, collateral: number, opts: TakeOptions = {}): Result {
  const s = clone(s0);
  const asset = opts.asset ?? 'USDC';
  if (asset === market) return fail('The collateral must be a different asset from the one you borrow.');
  if (!(amount > 0)) return fail('Enter an amount to borrow.');
  if (!(collateral > 0)) return fail('Post some collateral first.');
  if (balance(s, who, market) < collateral - 1e-9) return fail('Your wallet does not hold that much collateral.');
  const plan = planTake(s, market, who, amount, limit, collateral, opts);
  if (!(plan.filled > 0)) return fail(plan.skips[0] ? `No quote fits. ${plan.skips[0].reason}.` : 'No quote fits this order.');
  const locked = collateral * (plan.filled / amount);
  credit(s, who, market, -locked);
  credit(s, who, asset, plan.filled - plan.fee);
  openFills(s, plan, market, who, collateral, amount);
  return ok(s);
}

// ─── What happens to the part the Vaults can't lend ──────────────────────

/** As the live program's PlaceOrder residual modes: borrow it from P0 at a variable rate, post it as an offer, or drop it. */
export type RestMode = 'variable' | 'offer' | 'drop';

export interface RestOptions {
  mode: RestMode;
  /** For an offer: the most the borrower pays. */
  rateCap?: number;
  /** For an offer: when it stops waiting. Null waits until the due date. */
  expires?: number | null;
}

/** The P0 bank a variable-rate borrow of this asset uses: the one you already owe, or the cheapest. */
export function p0BankFor(s: State, who: string, asset: AssetId): { bank: Bank | null; why: string | null } {
  const a = s.p0Accounts[who];
  if (a && a.debt > dust(s, bankById(s, a.bankId).asset)) {
    const b = bankById(s, a.bankId);
    return b.asset === asset ? { bank: b, why: null } : { bank: null, why: `You already owe ${UNIT[b.asset]} on P0. Repay or fix that loan first.` };
  }
  const banks = s.banks.filter((b) => b.asset === asset).sort((x, y) => x.borrowRate - y.borrowRate);
  return banks[0] ? { bank: banks[0], why: null } : { bank: null, why: `P0 does not lend ${UNIT[asset]}.` };
}

/**
 * Borrows from the Vaults for one due date, cheapest first, then handles the
 * rest as the borrower chose. All in one step, as the live program's PlaceOrder.
 */
export function borrow(s0: State, market: MarketId, who: string, amount: number, collateral: number, opts: TakeOptions & { due: number }, rest: RestOptions): Result {
  const s = clone(s0);
  const asset = opts.asset ?? 'USDC';
  if (asset === market) return fail('The collateral must be a different asset from the one you borrow.');
  if (!(amount > 0)) return fail('Enter an amount to borrow.');
  if (!(collateral > 0)) return fail('Post some collateral first.');
  if (balance(s, who, market) < collateral - 1e-9) return fail('Your wallet does not hold that much collateral.');
  const plan = planTake(s, market, who, amount, ANY_LIMIT, collateral, opts);
  const left = plan.unfilled > dust(s, asset) ? plan.unfilled : 0;
  if (!(plan.filled > 0) && (!left || rest.mode === 'drop')) return fail('No Vault can lend this right now.');
  const restColl = left ? collateral * (left / amount) : 0;
  if (left && rest.mode === 'offer') {
    if (left < inAsset(s, asset, s.fees.minLoan) - 1e-9) return fail('The offer would be under the minimum loan size.');
    if (!(rest.rateCap! > 0)) return fail('Set the most you will pay.');
  }
  let p0: Bank | null = null;
  if (left && rest.mode === 'variable') {
    const pick = p0BankFor(s, who, asset);
    if (!pick.bank) return fail(pick.why!);
    p0 = pick.bank;
  }
  // The Vaults' part.
  if (plan.filled > 0) {
    credit(s, who, market, -collateral * (plan.filled / amount));
    credit(s, who, asset, plan.filled - plan.fee);
    openFills(s, plan, market, who, collateral, amount);
  }
  if (!left || rest.mode === 'drop') return ok(s);
  credit(s, who, market, -restColl);
  if (p0) {
    const a = (s.p0Accounts[who] ??= { bankId: p0.id, debt: 0, collateral: {} });
    a.bankId = p0.id;
    a.debt += left;
    a.collateral[market] = (a.collateral[market] ?? 0) + restColl;
    credit(s, who, asset, left);
    log(s, ['borrower'], `${nameOf(who)} borrowed ${amountText(left, asset)} on P0 at a variable rate`, `The Vaults could not lend it all. The rest came from the P0 bank at ${pct(p0.borrowRate)} today, and can be fixed later.`, 'ok', {
      wallets: [who],
      note: `Borrowed ${amountText(left, asset)} on P0 at a variable rate, ${pct(p0.borrowRate)} today. You can fix it later.`,
    });
    return ok(s);
  }
  s.seq += 1;
  const offer: Offer = { id: `O${s.seq}`, who, asset, market, amount: left, collateral: restColl, rateCap: rest.rateCap!, due: opts.due, expires: rest.expires ?? null, postedAt: s.now, filled: 0 };
  (s.offers ??= []).push(offer);
  log(s, ['borrower', 'curator'], `${nameOf(who)} posted an offer to borrow ${amountText(left, asset)} at up to ${pct(offer.rateCap)}`, 'It waits for Vaults with this maturity to have money to lend.', 'ok', {
    wallets: [who],
    note: `Posted an offer to borrow ${amountText(left, asset)} at up to ${pct(offer.rateCap)}, due ${new Date(offer.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}.`,
  });
  matchOffers(s);
  return ok(s);
}

/** Fills waiting offers from Vaults that have money to lend at or below each offer's cap. Anyone can run it, as the live MatchCrank. */
function matchOffers(s: State) {
  if (!s.offers?.length) return;
  for (const o of [...s.offers].sort((a, b) => b.rateCap - a.rateCap || a.postedAt - b.postedAt)) {
    const plan = planTake(s, o.market, o.who, o.amount, o.rateCap, o.collateral, { asset: o.asset, due: o.due });
    if (!(plan.filled > 0)) continue;
    const share = plan.filled / o.amount;
    credit(s, o.who, o.asset, plan.filled - plan.fee);
    openFills(s, plan, o.market, o.who, o.collateral, o.amount, o.rateCap);
    o.collateral -= o.collateral * share;
    o.amount -= plan.filled;
    o.filled += plan.filled;
    const done = o.amount <= dust(s, o.asset) || o.amount < inAsset(s, o.asset, s.fees.minLoan) - 1e-9;
    log(s, ['borrower'], `${whose(o.who)} offer was filled for ${amountText(plan.filled, o.asset)}`, done ? 'The offer is done.' : `${amountText(o.amount, o.asset)} still waits.`, 'ok', {
      wallets: [o.who],
      note: done ? `Your offer filled: ${amountText(plan.filled, o.asset)} borrowed at ${pct(o.rateCap)}.` : `Your offer filled ${amountText(plan.filled, o.asset)}. ${amountText(o.amount, o.asset)} still waits.`,
    });
    if (done) endOffer(s, o, null);
  }
}

/** Ends an offer and returns the collateral it still holds. */
function endOffer(s: State, o: Offer, why: string | null) {
  if (o.collateral > 0) credit(s, o.who, o.market, o.collateral);
  s.offers = (s.offers ?? []).filter((x) => x.id !== o.id);
  if (why) {
    log(s, ['borrower'], `${whose(o.who)} offer ended: ${why}`, `${amountText(o.collateral, o.market)} went back to the wallet.`, 'deadline', {
      wallets: [o.who],
      note: `Your offer ended (${why}). ${amountText(o.collateral, o.market)} is back in your wallet.`,
    });
  }
}

function expireOffers(s: State) {
  for (const o of [...(s.offers ?? [])]) {
    if (o.expires !== null && s.now >= o.expires) endOffer(s, o, 'it reached its end time');
    else if (s.now >= o.due) endOffer(s, o, 'its maturity passed');
  }
}

export function cancelOffer(s0: State, who: string, offerId: string): Result {
  const s = clone(s0);
  const o = s.offers?.find((x) => x.id === offerId && x.who === who);
  if (!o) return fail('That offer is no longer waiting.');
  endOffer(s, o, 'you cancelled it');
  return ok(s);
}

/** Changes an offer's rate cap or end time. As the live UpdateOrder, it then tries to fill again. */
export function updateOffer(s0: State, who: string, offerId: string, rateCap: number, expires: number | null): Result {
  const s = clone(s0);
  const o = s.offers?.find((x) => x.id === offerId && x.who === who);
  if (!o) return fail('That offer is no longer waiting.');
  if (!(rateCap > 0)) return fail('Set the most you will pay.');
  if (expires !== null && expires <= s.now) return fail('Pick an end time in the future.');
  o.rateCap = rateCap;
  o.expires = expires;
  o.postedAt = s.now;
  matchOffers(s);
  return ok(s);
}

/** The lowest rate a Vault with this due date could quote: its curve's start, with nothing lent. */
export function floorQuote(s: State, asset: AssetId, market: MarketId, due: number): number | null {
  const vs = s.vaults.filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && v.maturity === due && !lendingBlock(s, v, market));
  if (!vs.length) return null;
  return Math.min(...vs.map((v) => bankOf(s, v).rate + spreadAt(v.settings.curve, 0) + s.fees.protocolSpread));
}

/** The rate a Vault with this due date quotes now, the cheapest of them. */
export function nowQuote(s: State, asset: AssetId, market: MarketId, due: number): number | null {
  const vs = s.vaults.filter((v) => assetOf(s, v) === asset && v.settings.markets[market] && v.maturity === due && !lendingBlock(s, v, market));
  if (!vs.length) return null;
  return Math.min(...vs.map((v) => borrowerQuote(s, v)));
}

const ANY_LIMIT = 0.6;
const whose = (who: string) => (nameOf(who) === 'You' ? 'Your' : `${nameOf(who)}'s`);

/** Borrows from one Vault only: how the demo's sample borrower takes a quote from a Vault you made. */
export function takeFrom(s0: State, vaultId: string, market: MarketId, who: string, amount: number, collateral: number): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  const asset = assetOf(s, v);
  if (asset === market) return fail('The collateral must be a different asset from the one lent.');
  if (balance(s, who, market) < collateral - 1e-9) return fail('The borrower does not hold that much collateral.');
  const plan = planTake({ ...s, vaults: [v] }, market, who, amount, 0.6, collateral, { asset, due: v.maturity });
  if (!(plan.filled > 0)) return fail(plan.skips[0] ? `${plan.skips[0].reason}.` : 'No loan fits this Vault right now.');
  const locked = collateral * (plan.filled / amount);
  credit(s, who, market, -locked);
  credit(s, who, asset, plan.filled - plan.fee);
  openFills(s, plan, market, who, collateral, amount);
  return ok(s);
}

/** What a new Vault is made of. */
export interface NewVault {
  kind: 'pool' | 'private';
  bankId: string;
  termDays: number;
  idleVenue: 'p0' | 'cash';
  curve: VaultSettings['curve'];
  markets: VaultSettings['markets'];
  /** A Pool Vault's share of loan interest. Set once, at creation; at most 20%, as in the live program. */
  curatorFee?: number;
}

/**
 * A new Credit Vault, run by `who`. A Private Vault is theirs alone; a Pool
 * Vault takes deposits from anyone and pays its curator a share of interest.
 * Its first term starts now and ends at noon UTC on the day the term length
 * runs out, like every other Vault's.
 */
export function createVault(s0: State, who: string, x: NewVault): Result {
  const s = clone(s0);
  const bank = bankById(s, x.bankId);
  if (!bank) return fail('Pick where unused capital earns.');
  if (![7, 30, 60].includes(x.termDays)) return fail('Terms run 7, 30, or 60 days.');
  if (!Object.values(x.markets).some(Boolean)) return fail('Pick at least one collateral.');
  const fee = x.kind === 'pool' ? (x.curatorFee ?? 0.1) : 0;
  if (fee < 0 || fee > 0.2 + 1e-9) return fail('The curator fee is at most 20%.');
  for (const [m, t] of Object.entries(x.markets)) {
    if (!t) continue;
    if (m === bank.asset) return fail('A Vault cannot lend against the coin it lends.');
    if (t.liqLtv < t.maxLtv + 0.02 - 1e-9) return fail('The sale limit must be at least 2 points above the lending limit.');
    if (t.liqLtv * (1 + s.fees.keeperFee + s.fees.resolutionFee) >= 1) return fail('The sale limit is too high to leave room for the fees.');
  }
  for (let i = 1; i < x.curve.length; i++) if (x.curve[i].spread < x.curve[i - 1].spread) return fail('The margin never falls as more is lent.');
  const end = new Date(s.now + x.termDays * DAY);
  const maturity = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate(), 12);
  const mine = s.vaults.filter((v) => v.curator === who).length + 1;
  s.seq += 1;
  const v: Vault = {
    id: `${who}-vault-${s.seq}`,
    bankId: bank.id,
    name: `${x.kind === 'private' ? 'My' : 'My Pool'} ${UNIT[bank.asset]} Vault${mine > 1 ? ` ${mine}` : ''}`,
    kind: x.kind,
    curator: who,
    curatorFee: fee,
    termDays: x.termDays,
    renewalCap: 2,
    access: x.kind === 'pool' ? 'open' : 'allowlist',
    idleVenue: x.idleVenue,
    termIndex: 1,
    termStart: s.now,
    maturity,
    settings: { curve: x.curve, markets: x.markets, depositCap: inAsset(s, bank.asset, 10_000_000) },
    pending: null,
    idleP0: 0,
    held: 0,
    lent: 0,
    shares: 0,
    seats: {},
    queue: [],
    termYield: 0,
    curatorFeeAccrued: 0,
    insurancePaidIn: 0,
    insuranceDrawn: 0,
    lendingPaused: false,
    liftAt: null,
    cutoff: null,
    lastDueShare: null,
    lossToPrincipal: 0,
  };
  s.vaults.push(v);
  log(
    s,
    ['curator', 'private', 'lender'],
    `${nameOf(who)} created ${v.name}`,
    x.kind === 'pool' ? 'A Pool Vault: anyone can lend into it, and its curator earns a share of the interest.' : 'A Private Vault: only its owner lends from it.',
    'ok',
    { vaultId: v.id, wallets: [who], note: `Created ${v.name}, lending ${UNIT[bank.asset]} for ${x.termDays}-day rounds.` },
  );
  return ok(s);
}

export function convert(s0: State, market: MarketId, who: string, debt: number, limit: number, collateral: number, due?: number): Result {
  const s = clone(s0);
  const account = s.p0Accounts[who];
  if (!account) return fail('You have no loan on P0 to convert.');
  const asset = bankById(s, account.bankId).asset;
  if (!(debt > 0) || debt > account.debt + dust(s, asset)) return fail(`Your P0 debt is ${amountText(account.debt, asset)}.`);
  if ((account.collateral[market] ?? 0) < collateral - 1e-9) return fail('Your P0 account does not hold that much collateral.');
  const principal = debt / (1 - s.fees.origination);
  const plan = planTake(s, market, who, principal, limit, collateral, { asset, due });
  if (plan.unfilled > principal * 1e-9) {
    return fail(`Conversion is all or nothing, and the quotes cover ${amountText(plan.filled * (1 - s.fees.origination), asset)} at your limit.`);
  }
  account.debt = Math.max(0, account.debt - debt);
  account.collateral[market] = (account.collateral[market] ?? 0) - collateral;
  openFills(s, plan, market, who, collateral, principal);
  const fee = amountText(principal - debt, asset);
  log(
    s,
    ['borrower'],
    `${nameOf(who)} converted ${amountText(debt, asset)} of P0 debt to a fixed rate`,
    `The Vault repaid the P0 debt and the collateral moved in the same step. The new principal is ${amountText(principal, asset)}: the debt plus a ${fee} origination fee.`,
    'ok',
    { wallets: [who], note: `Fixed the rate on ${amountText(debt, asset)} of Project 0 debt. The new principal is ${amountText(principal, asset)}, with a ${fee} origination fee.` },
  );
  return ok(s);
}

export function repay(s0: State, who: string, loanId: string, amount: number): Result {
  const s = clone(s0);
  const l = loanById(s, loanId);
  const v = vaultById(s, l.vaultId);
  accrueLoan(l, s.now);
  const rate = earlyFeeRate(l, s.now);
  const owed = payoff(l, s.now).total;
  if (!(amount > 0)) return fail('Enter an amount to repay.');
  const pay = Math.min(amount, owed);
  const asset = assetOf(s, v);
  const d = dust(s, asset);
  if (balance(s, who, asset) < pay - d) return fail(`Your wallet holds ${usd(s, v, balance(s, who, asset))}.`);
  let left = pay;
  const dueFirst = l.status === 'open' ? Math.min(left, l.dueAmount) : 0;
  left -= dueFirst;
  const fees = Math.min(left, l.owedFees);
  left -= fees;
  const protocol = Math.min(left, l.owedProtocol);
  left -= protocol;
  const lenderInterest = Math.min(left, l.owedLender);
  left -= lenderInterest;
  // The rest repays principal before maturity, with the early repayment fee on it.
  const early = Math.min(l.principal - dueFirst, left / (1 + rate));
  const earlyFee = early * rate;
  const principal = dueFirst + early;
  const remaining = l.principal - principal;
  const minLoan = inAsset(s, asset, s.fees.minLoan);
  if (remaining > d && remaining < minLoan) {
    return fail(`A repayment cannot leave a loan under ${usd(s, v, minLoan)}. Repay ${usd(s, v, owed)} to close it.`);
  }
  credit(s, who, asset, -pay);
  l.dueAmount = Math.max(0, l.dueAmount - dueFirst);
  if (l.dueAmount <= d) {
    l.dueAmount = 0;
    l.dueAmountBy = null;
  }
  l.owedFees -= fees;
  l.owedProtocol -= protocol;
  l.owedLender -= lenderInterest;
  l.principal -= principal;
  v.lent -= principal;
  v.held += principal;
  protocolIncome(s, v, fees + protocol);
  collectLenderInterest(v, lenderInterest + earlyFee);
  const closed = l.principal <= d && l.owedLender + l.owedProtocol + l.owedFees <= d;
  const feeNote = earlyFee > d ? ` It included an early repayment fee of ${usd(s, v, earlyFee)}, paid to the Vault's lenders.` : '';
  log(
    s,
    ['borrower', 'lender', 'private', 'curator'],
    `${nameOf(who)} repaid ${usd(s, v, pay)} to ${v.name}`,
    (closed ? 'The loan is closed and its collateral is released.' : `${usd(s, v, owedTotal(l, s.now))} is still owed.`) + feeNote,
    'ok',
    { vaultId: v.id, loanId: l.id, wallets: [who], note: (closed ? `Repaid ${usd(s, v, pay)}. The loan is closed and its collateral is back in the wallet.` : `Repaid ${usd(s, v, pay)}.`) + feeNote },
  );
  if (closed) closeLoan(s, l, 'repaid');
  afterInflow(s, v);
  return ok(s);
}

export function setRecurring(s0: State, who: string, loanId: string, on: boolean, limit: number | null): Result {
  const s = clone(s0);
  const l = loanById(s, loanId);
  const v = vaultById(s, l.vaultId);
  if (l.status !== 'open') return fail('This loan is already due.');
  if (s.now >= cutoffAt(v)) return fail('Recurring choices lock at the cutoff, one day before maturity.');
  if (on && l.renewals >= v.renewalCap) return fail(`This loan has used all ${v.renewalCap} renewals this Vault allows.`);
  if (on && !(limit && limit > 0)) return fail('State the highest rate you accept for the next term.');
  l.recurring = on;
  l.rateLimit = on ? limit : null;
  log(
    s,
    ['borrower', 'curator', 'private'],
    on ? `${nameOf(who)} set a loan from ${v.name} to recurring` : `${nameOf(who)} set a loan from ${v.name} to end at maturity`,
    on ? `It renews if the new rate is at or under ${pct(limit as number)}.` : 'It is due in full at maturity.',
    'deadline',
    { vaultId: v.id, loanId: l.id, wallets: [who], note: on ? `Set to recurring, at up to ${pct(limit as number)}.` : 'Set to end at maturity.' },
  );
  return ok(s);
}

export function addCollateral(s0: State, who: string, loanId: string, quantity: number): Result {
  const s = clone(s0);
  const l = loanById(s, loanId);
  if (!(quantity > 0)) return fail('Enter an amount of collateral.');
  if (balance(s, who, l.market) < quantity - 1e-9) return fail('Your wallet does not hold that much.');
  credit(s, who, l.market, -quantity);
  l.collateral += quantity;
  log(s, ['borrower'], `${nameOf(who)} added collateral to a loan`, `LTV is now ${(loanLtv(s, l) * 100).toFixed(1)}%.`, 'ok', { vaultId: l.vaultId, loanId: l.id, wallets: [who], note: `Added ${amountText(quantity, l.market)} of collateral.` });
  return ok(s);
}

// Curator actions

/**
 * The curator proposes new rules (pricing spread, LTVs). They take effect from the next round that
 * starts at least 72 hours later, so lenders can request a withdrawal first. Open loans keep the
 * terms they were made on. The curator fee never changes. A new proposal replaces one still waiting.
 */
export function proposeChange(s0: State, vaultId: string, who: string, settings: VaultSettings, note: string): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  if (v.curator !== who) return fail('Only the curator changes this Vault.');
  const c = settings.curve;
  for (let i = 0; i < c.length; i++) {
    if (c[i].spread < 0) return fail('A spread is never below zero.');
    if (i > 0 && c[i].spread < c[i - 1].spread - 1e-12) return fail('The spread never falls as utilization rises.');
  }
  for (const [m, t] of Object.entries(settings.markets)) {
    if (!t) continue;
    if (t.liqLtv < t.maxLtv + 0.02 - 1e-9) return fail(`In ${m}, the liquidation LTV must be at least the maximum borrowing LTV plus 2 points.`);
    if (t.liqLtv * (1 + s.fees.keeperFee + s.fees.resolutionFee) >= 1) return fail(`In ${m}, the liquidation LTV is too high to leave room for the fees.`);
  }
  const appliesAt = changeAppliesAt(v, s.now);
  v.pending = { settings, publishedAt: s.now, appliesAt, note };
  const when = new Date(appliesAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  log(
    s,
    ALL_LENDING,
    `${v.name} proposed a rule change: ${note}`,
    `It takes effect from the round that starts ${when}, at least 72 hours from now. Open loans keep their terms.`,
    'deadline',
    { vaultId: v.id, wallets: [who], note: `Proposed for ${v.name}: ${note}. Takes effect ${when}.` },
  );
  return ok(s);
}

/** When a rule change proposed at `now` takes effect: the next round start at least 72 hours away. */
export const changeAppliesAt = (v: Vault, now: number) => (v.maturity - now >= 3 * DAY ? v.maturity : v.maturity + v.termDays * DAY);

/** Withdraws a proposed change that has not taken effect yet. */
export function cancelChange(s0: State, vaultId: string, who: string): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  if (v.curator !== who) return fail('Only the curator changes this Vault.');
  if (!v.pending) return fail('There is no proposed change.');
  log(s, ALL_LENDING, `${v.name} withdrew its proposed change: ${v.pending.note}`, undefined, 'ok', { vaultId: v.id, wallets: [who], note: `Withdrew the proposed change: ${v.pending.note}.` });
  v.pending = null;
  return ok(s);
}

export function setLendingPause(s0: State, vaultId: string, on: boolean): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  if (on) {
    v.lendingPaused = true;
    v.liftAt = null;
    log(s, ['curator', 'private', 'lender', 'borrower'], `${v.name} paused new lending`, 'Open loans, repayments, renewals, and exits carry on.', 'risk', { vaultId: v.id });
  } else {
    if (!v.lendingPaused) return fail('Lending is not paused.');
    v.liftAt = s.now + HOUR;
    log(s, ['curator', 'private', 'lender', 'borrower'], `${v.name} asked to lift its lending pause`, 'The lift takes effect one hour later.', 'deadline', { vaultId: v.id });
  }
  return ok(s);
}

export function claimCuratorFee(s0: State, vaultId: string): Result {
  const s = clone(s0);
  const v = vaultById(s, vaultId);
  if (v.curatorFeeAccrued <= vaultDust(s, v)) return fail('No curator fee has been collected yet.');
  const amount = v.curatorFeeAccrued;
  v.curatorFeeAccrued = 0;
  credit(s, v.curator, assetOf(s, v), amount);
  log(s, ['curator'], `${nameOf(v.curator)} claimed ${usd(s, v, amount)} of curator fee from ${v.name}`, undefined, 'ok', { vaultId: v.id, wallets: [v.curator] });
  return ok(s);
}

// Steps of the term

/** The loans of a Vault's current term that are neither due nor closed. */
const liveLoans = (s: State, v: Vault) => openLoans(s, v.id).filter((l) => l.status === 'open' && l.termIndex === v.termIndex);

/**
 * The share of each recurring loan that would be due at renewal if the term ended now:
 * what the exit queue still needs after waiting money and ending loans, spread over the loans that renew.
 */
export function renewalDueShare(s: State, v: Vault): number {
  const live = liveLoans(s, v);
  const recurring = live.filter((l) => l.recurring).reduce((a, l) => a + l.principal, 0);
  const ending = live.filter((l) => !l.recurring).reduce((a, l) => a + l.principal, 0);
  const need = Math.max(0, owedQueue(v) - idleOf(v) - ending);
  return recurring > 0 ? Math.min(1, need / recurring) : 0;
}

function closeCutoff(s: State, v: Vault) {
  const ceiling = renewalDueShare(s, v);
  v.cutoff = { ref: bankOf(s, v).rate, ceiling, nextLent: 0 };
  log(
    s,
    ['lender', 'private', 'curator', 'borrower', 'keeper'],
    `${v.name} reached its cutoff`,
    `No new loans until maturity. Renewals are open. Recurring loans repay at most ${(ceiling * 100).toFixed(2)}% of their principal at maturity.`,
    'deadline',
    { vaultId: v.id, note: 'The Vault reached its cutoff. It makes no new loans until the term ends.' },
  );
}

function closeMaturity(s: State, v: Vault) {
  const maturity = v.maturity;
  const live = liveLoans(s, v);
  const share = Math.min(renewalDueShare(s, v), v.cutoff ? v.cutoff.ceiling : 1);
  v.lastDueShare = share;
  v.termIndex += 1;
  v.termStart = maturity;
  v.maturity = maturity + v.termDays * DAY;
  v.termYield = 0;
  v.cutoff = null;
  if (v.pending && v.pending.appliesAt <= maturity) {
    v.settings = v.pending.settings;
    log(s, ALL_LENDING, `${v.name}'s rule change took effect: ${v.pending.note}`, 'New loans use the new rules. Open loans keep theirs.', 'deadline', { vaultId: v.id, wallets: [v.curator], note: `Rule change took effect: ${v.pending.note}.` });
    v.pending = null;
  }
  for (const l of live) {
    if (l.next) {
      const terms = v.settings.markets[l.market];
      l.termIndex = v.termIndex;
      l.lenderRate = l.next.lenderRate;
      l.borrowerRate = l.next.borrowerRate;
      l.next = null;
      l.renewals += 1;
      l.due = v.maturity;
      if (terms) {
        l.maxLtv = Math.min(l.maxLtv, terms.maxLtv);
        l.liqLtv = Math.min(l.liqLtv, terms.liqLtv);
      }
      l.dueAmount = share * l.principal;
      const owes = l.dueAmount > vaultDust(s, v);
      l.dueAmountBy = owes ? graceEnd(maturity) : null;
      if (l.renewals >= v.renewalCap) l.recurring = false;
      log(
        s,
        ['borrower', 'curator', 'private'],
        `Loan to ${nameOf(l.borrower)} from ${v.name} renewed at ${pct(l.borrowerRate)}`,
        owes ? `${usd(s, v, l.dueAmount)} of it is due by the end of the grace day, to pay lenders who are leaving.` : 'Nothing is due now.',
        owes ? 'due' : 'ok',
        {
          vaultId: v.id,
          loanId: l.id,
          wallets: [l.borrower],
          note: owes
            ? `Renewed at ${pct(l.borrowerRate)}. ${usd(s, v, l.dueAmount)} of it is due within one day, because lenders in this Vault asked to withdraw.`
            : `Renewed at ${pct(l.borrowerRate)} for another term. Nothing is due now.`,
        },
      );
    } else {
      l.status = 'due';
      log(s, ['borrower', 'curator', 'private'], `Loan to ${nameOf(l.borrower)} from ${v.name} is due`, 'It has one day of grace.', 'due', { vaultId: v.id, loanId: l.id, wallets: [l.borrower], note: `Reached maturity. Repay by the grace deadline, 24 hours from now, or enough collateral is sold to repay it.` });
    }
  }
  log(
    s,
    ['lender', 'private', 'curator', 'borrower', 'keeper'],
    `Term ${v.termIndex - 1} of ${v.name} matured`,
    share > 0
      ? `Term ${v.termIndex} is open. Each renewed loan repays ${(share * 100).toFixed(2)}% of its principal by the end of grace, to pay lenders who are leaving.`
      : `Term ${v.termIndex} is open. Loans that did not renew are due, with one day of grace.`,
    'due',
    { vaultId: v.id, note: `Term ${v.termIndex - 1} ended and term ${v.termIndex} began.` },
  );
}

/** Renews a recurring loan. First come, first served on the next term's curve. */
export function renewalCheck(s: State, l: Loan): { ok: true; lenderRate: number; borrowerRate: number } | { ok: false; reason: string } {
  const v = vaultById(s, l.vaultId);
  if (!l.recurring) return { ok: false, reason: 'The loan is not set to recurring' };
  if (l.next) return { ok: false, reason: 'Already renewed' };
  const late = l.status === 'due';
  if (!late && (!v.cutoff || l.termIndex !== v.termIndex)) return { ok: false, reason: 'Renewals open at the cutoff' };
  if (late && s.now >= cutoffAt(v)) return { ok: false, reason: 'Not renewed by the next cutoff, so it is due in full' };
  if (l.renewals >= v.renewalCap) return { ok: false, reason: 'No renewals left under the renewal cap' };
  const settings = late ? v.settings : settingsForNextTerm(v);
  const terms = settings.markets[l.market];
  if (!terms) return { ok: false, reason: 'The Vault no longer quotes in this Market' };
  const base = Math.max(vaultDust(s, v), principalOf(v) - owedQueue(v));
  const from = late ? lentShare(s, v) : Math.min(1, v.cutoff!.nextLent / base);
  const to = Math.min(1, from + l.principal / base);
  const ref = late || !v.cutoff ? bankOf(s, v).rate : v.cutoff.ref;
  const lenderRate = ref + avgSpread(settings.curve, from, to);
  const borrowerRate = lenderRate + s.fees.protocolSpread;
  if (l.rateLimit !== null && borrowerRate > l.rateLimit + 1e-9) {
    return { ok: false, reason: `The new rate of ${pct(borrowerRate)} is above the borrower's limit of ${pct(l.rateLimit)}` };
  }
  const ltv = loanLtv(s, l);
  const cap = Math.min(l.maxLtv, terms.maxLtv);
  if (ltv > cap + 1e-9) return { ok: false, reason: `LTV of ${(ltv * 100).toFixed(1)}% is above the limit of ${(cap * 100).toFixed(0)}%` };
  return { ok: true, lenderRate, borrowerRate };
}

function processRenewal(s: State, l: Loan, by: string): boolean {
  const check = renewalCheck(s, l);
  if (!check.ok) return false;
  const v = vaultById(s, l.vaultId);
  accrueLoan(l, s.now);
  const asset = assetOf(s, v);
  const fee = inAsset(s, asset, s.fees.renewalFee);
  const reward = fee * s.fees.renewalRewardShare;
  const late = l.status === 'due';
  l.owedFees += fee;
  s.protocolFees -= reward * s.prices[asset];
  s.keeperEarned += reward * s.prices[asset];
  credit(s, by, asset, reward);
  if (l.status === 'due') {
    l.status = 'open';
    l.termIndex = v.termIndex;
    l.lenderRate = check.lenderRate;
    l.borrowerRate = check.borrowerRate;
    l.renewals += 1;
    const previous = l.due;
    l.due = v.maturity;
    l.dueAmount = (v.lastDueShare ?? 0) * l.principal;
    l.dueAmountBy = l.dueAmount > dust(s, asset) ? graceEnd(previous) : null;
  } else {
    l.next = { lenderRate: check.lenderRate, borrowerRate: check.borrowerRate };
    v.cutoff!.nextLent += l.principal;
  }
  log(
    s,
    ['borrower', 'keeper', 'curator', 'private', 'lender'],
    `Loan to ${nameOf(l.borrower)} from ${v.name} renewed at ${pct(check.borrowerRate)}`,
    `Processed by ${nameOf(by)}, which earned ${usd(s, v, reward)} of the ${usd(s, v, fee)} renewal fee.`,
    'ok',
    { vaultId: v.id, loanId: l.id, wallets: [l.borrower, by], note: late ? `Renewed at ${pct(check.borrowerRate)}.` : `Set to renew at ${pct(check.borrowerRate)} at maturity.` },
  );
  return true;
}

function settleable(s: State, l: Loan): 'loan' | 'due-amount' | null {
  if (l.status === 'due' && s.now >= graceEnd(l.due)) return 'loan';
  if (l.status === 'open' && l.dueAmount > dust(s, loanAsset(s, l)) && l.dueAmountBy !== null && s.now >= l.dueAmountBy) return 'due-amount';
  return null;
}

function settle(s: State, l: Loan, by: string): boolean {
  const what = settleable(s, l);
  if (!what) return false;
  const v = vaultById(s, l.vaultId);
  accrueLoan(l, s.now);
  if (what === 'loan' && l.recurring && processRenewal(s, l, by)) return true;
  if (what === 'due-amount') {
    const amount = l.dueAmount;
    const had = l.collateral;
    const r = recover(s, l, v, { principal: amount, lenderInterest: 0, protocol: 0 }, by);
    l.dueAmount = 0;
    l.dueAmountBy = null;
    log(
      s,
      ['borrower', 'keeper', 'curator', 'private', 'lender'],
      `${nameOf(by)} settled an unpaid due amount of ${usd(s, v, amount)} from the collateral of ${nameOf(l.borrower)}`,
      `Took collateral worth ${usd(s, v, r.taken)}. The rest of the loan carries on.`,
      'due',
      { vaultId: v.id, loanId: l.id, wallets: [l.borrower, by], note: `The due amount of ${usd(s, v, amount)} was not paid in time. ${amountText(had - l.collateral, l.market)} of collateral was sold to cover it and the fees.` },
    );
  } else {
    const had = l.collateral;
    const r = recover(s, l, v, fullTarget(l), by);
    log(
      s,
      ['borrower', 'keeper', 'curator', 'private', 'lender'],
      `${nameOf(by)} settled the unpaid loan to ${nameOf(l.borrower)} from ${v.name}`,
      `Repaid ${usd(s, v, r.repay)} and took collateral worth ${usd(s, v, r.taken)}. The rest of the collateral went back to the borrower.`,
      'due',
      { vaultId: v.id, loanId: l.id, wallets: [l.borrower, by], note: `Not repaid by the grace deadline. ${amountText(had - l.collateral, l.market)} of collateral was sold to repay ${usd(s, v, r.repay)}. The rest went back to the wallet and the loan is closed.` },
    );
    writeOff(s, v, l, r.shortPrincipal);
    closeLoan(s, l, 'settled');
  }
  afterInflow(s, v);
  return true;
}

export const liquidatable = (s: State, l: Loan) => l.status !== 'closed' && loanLtv(s, l) >= l.liqLtv - 1e-9;

/** The most a liquidation may repay: no more than brings the loan back to its max LTV. */
export function maxLiquidation(s: State, l: Loan): number {
  const f = 1 + s.fees.keeperFee + s.fees.resolutionFee;
  const owed = owedTotal(l, s.now);
  const value = l.collateral * collateralPrice(s, l);
  return Math.min(owed, Math.max(0, (owed - l.maxLtv * value) / (1 - l.maxLtv * f)));
}

function liquidate(s: State, l: Loan, by: string): boolean {
  if (!liquidatable(s, l)) return false;
  const v = vaultById(s, l.vaultId);
  accrueLoan(l, s.now);
  const f = 1 + s.fees.keeperFee + s.fees.resolutionFee;
  const owed = owedTotal(l, s.now);
  const had = l.collateral;
  const value = had * collateralPrice(s, l);
  if (value < owed * f) {
    const r = recover(s, l, v, fullTarget(l), by);
    log(
      s,
      ['borrower', 'keeper', 'curator', 'private', 'lender'],
      `${nameOf(by)} resolved the loan to ${nameOf(l.borrower)} from ${v.name}: its collateral no longer covered the debt`,
      `Repaid ${usd(s, v, r.repay)} from all of the collateral.`,
      'due',
      { vaultId: v.id, loanId: l.id, wallets: [l.borrower, by], note: `Liquidated in full: the collateral was worth less than the debt. All of it was sold to repay ${usd(s, v, r.repay)}.` },
    );
    writeOff(s, v, l, r.shortPrincipal);
    closeLoan(s, l, 'liquidated');
  } else {
    let repayAmount = maxLiquidation(s, l);
    if (l.principal - repayAmount < inAsset(s, assetOf(s, v), s.fees.minLoan)) repayAmount = owed;
    let left = repayAmount;
    const principal = Math.min(left, l.principal);
    left -= principal;
    const lenderInterest = Math.min(left, l.owedLender);
    left -= lenderInterest;
    const protocol = Math.min(left, l.owedProtocol + l.owedFees);
    const r = recover(s, l, v, { principal, lenderInterest, protocol }, by);
    const closed = l.principal <= vaultDust(s, v);
    log(
      s,
      ['borrower', 'keeper', 'curator', 'private', 'lender'],
      `${nameOf(by)} liquidated ${usd(s, v, r.repay)} of the loan to ${nameOf(l.borrower)} from ${v.name}`,
      closed
        ? 'The loan is closed. The rest of the collateral went back to the borrower.'
        : `Took collateral worth ${usd(s, v, r.taken)}. The loan is back at its Maximum borrowing LTV of ${(l.maxLtv * 100).toFixed(0)}%.`,
      'risk',
      { vaultId: v.id, loanId: l.id, wallets: [l.borrower, by], note: `Liquidated: ${amountText(had - l.collateral, l.market)} of collateral was sold to repay ${usd(s, v, r.repay)}.${closed ? ' The loan is closed.' : ` The LTV is back at ${(l.maxLtv * 100).toFixed(0)}%.`}` },
    );
    if (closed) closeLoan(s, l, 'liquidated');
  }
  afterInflow(s, v);
  return true;
}

// Keeper

export interface KeeperAction {
  key: string;
  kind: 'reading' | 'pay-queue' | 'place' | 'renew' | 'liquidate' | 'settle';
  title: string;
  target: string;
  why: string;
  reward: number;
  /** The asset the reward is paid in. */
  asset: AssetId;
  vaultId?: string;
  loanId?: string;
}

/** Every permissionless action that can be submitted right now. */
export function keeperActions(s: State): KeeperAction[] {
  const out: KeeperAction[] = [];
  if (s.now - s.lastReading >= HOUR) {
    out.push({ key: 'reading', kind: 'reading', title: 'Record the reference rate', target: 'every Global Vault', why: 'The hourly reading of each bank\'s share value is due.', reward: 0, asset: 'USDC' });
  }
  for (const v of s.vaults) {
    const d = vaultDust(s, v);
    const payable = v.queue.length > 0 && idleOf(v) > d;
    if (payable) {
      out.push({
        key: `pay-${v.id}`,
        kind: 'pay-queue',
        title: 'Pay the exit queue',
        target: v.name,
        why: `${usd(s, v, Math.min(idleOf(v), owedQueue(v)))} of idle money can go to lenders who are waiting.`,
        reward: 0,
        asset: assetOf(s, v),
        vaultId: v.id,
      });
    }
    const placeable = v.idleVenue === 'p0' ? Math.max(0, v.held - Math.max(0, owedQueue(v) - v.idleP0)) : 0;
    if (placeable > d && !payable) {
      out.push({
        key: `place-${v.id}`,
        kind: 'place',
        title: 'Place held money',
        target: v.name,
        why: `${usd(s, v, placeable)} is held in the liquidity vault and earns nothing until it is in the P0 bank.`,
        reward: 0,
        asset: assetOf(s, v),
        vaultId: v.id,
      });
    }
  }
  for (const l of openLoans(s)) {
    const v = vaultById(s, l.vaultId);
    const who = nameOf(l.borrower);
    if (liquidatable(s, l)) {
      const value = l.collateral * collateralPrice(s, l);
      const owed = owedTotal(l, s.now);
      const f = 1 + s.fees.keeperFee + s.fees.resolutionFee;
      const repayAmount = value < owed * f ? Math.min(owed, value / (1 + s.fees.keeperFee)) : maxLiquidation(s, l);
      out.push({
        key: `liq-${l.id}`,
        kind: 'liquidate',
        title: 'Liquidate',
        target: `${who}, ${v.name}`,
        why: `LTV is ${(loanLtv(s, l) * 100).toFixed(1)}%, at or over its liquidation LTV of ${(l.liqLtv * 100).toFixed(0)}%.`,
        reward: repayAmount * s.fees.keeperFee,
        asset: assetOf(s, v),
        loanId: l.id,
      });
      continue;
    }
    const what = settleable(s, l);
    if (what) {
      const amount = what === 'loan' ? owedTotal(l, s.now) : l.dueAmount;
      out.push({
        key: `settle-${l.id}`,
        kind: 'settle',
        title: what === 'loan' ? 'Settle at maturity' : 'Settle a due amount',
        target: `${who}, ${v.name}`,
        why: `${usd(s, v, amount)} is unpaid and the grace period is over.`,
        reward: amount * s.fees.keeperFee,
        asset: assetOf(s, v),
        loanId: l.id,
      });
      continue;
    }
    if (renewalCheck(s, l).ok) {
      out.push({
        key: `renew-${l.id}`,
        kind: 'renew',
        title: 'Process a renewal',
        target: `${who}, ${v.name}`,
        why: 'The loan is recurring and renewals are open. Earlier renewals get lower rates.',
        reward: inAsset(s, assetOf(s, v), s.fees.renewalFee) * s.fees.renewalRewardShare,
        asset: assetOf(s, v),
        loanId: l.id,
      });
    }
  }
  return out;
}

function runAction(s: State, a: KeeperAction, by: string): boolean {
  if (a.kind === 'reading') {
    s.lastReading = Math.floor(s.now / HOUR) * HOUR;
    return true;
  }
  if (a.kind === 'pay-queue') return payQueue(s, vaultById(s, a.vaultId!)) > 0;
  if (a.kind === 'place') return placeHeld(s, vaultById(s, a.vaultId!)) > 0;
  const l = loanById(s, a.loanId!);
  if (a.kind === 'renew') return processRenewal(s, l, by);
  if (a.kind === 'liquidate') return liquidate(s, l, by);
  return settle(s, l, by);
}

function keeperPass(s: State, by: string) {
  for (let round = 0; round < 6; round++) {
    const actions = keeperActions(s);
    if (actions.length === 0) return;
    let did = false;
    for (const a of actions) did = runAction(s, a, by) || did;
    if (!did) return;
  }
}

export function runKeeperAction(s0: State, key: string, by: string): Result {
  const s = clone(s0);
  const a = keeperActions(s).find((x) => x.key === key);
  if (!a) return fail('That action is no longer available.');
  if (!runAction(s, a, by)) return fail('The action did not go through.');
  if (a.kind === 'reading') log(s, ['keeper'], `${nameOf(by)} recorded the reference rate reading`, undefined, 'ok', { wallets: [by] });
  if (a.kind === 'place') log(s, ['keeper', 'curator'], `${nameOf(by)} placed held money of ${a.target} into the P0 bank`, undefined, 'ok', { vaultId: a.vaultId, wallets: [by] });
  return ok(s);
}

export function setKeeperAuto(s0: State, on: boolean): Result {
  const s = clone(s0);
  s.keeperAuto = on;
  log(s, ['keeper'], on ? 'The keeper service is running' : 'The keeper service is stopped', on ? 'Routine actions are submitted as soon as they are due.' : 'Routine actions now wait until someone submits them.', on ? 'ok' : 'risk');
  if (on) keeperPass(s, 'keeper');
  return ok(s);
}

// Scenario controls

function othersRepay(s: State) {
  for (const l of s.loans) {
    // People who act for themselves repay by hand: the sample borrower, and you.
    if (l.status === 'closed' || l.borrower === 'mira' || l.borrower === 'you') continue;
    const v = vaultById(s, l.vaultId);
    if (l.status === 'due' && !l.recurring) {
      accrueLoan(l, s.now);
      const owed = owedTotal(l, s.now);
      const principal = l.principal;
      v.lent -= principal;
      v.held += principal;
      protocolIncome(s, v, l.owedProtocol + l.owedFees);
      collectLenderInterest(v, l.owedLender);
      log(s, ['lender', 'private', 'curator'], `${nameOf(l.borrower)} repaid ${usd(s, v, owed)} to ${v.name} at maturity`, 'The loan is closed and its collateral is released.', 'ok', { vaultId: v.id, loanId: l.id, wallets: [l.borrower] });
      closeLoan(s, l, 'repaid');
      afterInflow(s, v);
    } else if (l.status === 'open' && l.dueAmount > vaultDust(s, v)) {
      const amount = l.dueAmount;
      l.principal -= amount;
      v.lent -= amount;
      v.held += amount;
      l.dueAmount = 0;
      l.dueAmountBy = null;
      log(s, ['lender', 'private', 'curator'], `${nameOf(l.borrower)} paid a due amount of ${usd(s, v, amount)} to ${v.name}`, 'It lowers the principal of the renewed loan.', 'ok', { vaultId: v.id, loanId: l.id, wallets: [l.borrower] });
      afterInflow(s, v);
    }
  }
}

function nextBoundary(s: State): number {
  let t = Infinity;
  const consider = (x: number | null) => {
    if (x !== null && x > s.now && x < t) t = x;
  };
  for (const v of s.vaults) {
    consider(cutoffAt(v));
    consider(v.maturity);
    consider(v.liftAt);
  }
  for (const o of s.offers ?? []) {
    consider(o.expires);
    consider(o.due);
  }
  for (const l of openLoans(s)) {
    if (l.status === 'due') {
      consider(graceEnd(l.due));
    }
    consider(l.dueAmountBy);
  }
  return t;
}

function atBoundary(s: State) {
  for (const v of s.vaults) {
    if (v.liftAt !== null && s.now >= v.liftAt) {
      v.lendingPaused = false;
      v.liftAt = null;
      log(s, ['curator', 'private', 'lender', 'borrower'], `${v.name} is lending again`, 'The lift of its lending pause took effect.', 'ok', { vaultId: v.id });
    }
    if (!v.cutoff && s.now >= cutoffAt(v) && s.now < v.maturity) closeCutoff(s, v);
  }
  if (s.keeperAuto) keeperPass(s, 'keeper');
  for (const v of s.vaults) {
    if (s.now >= v.maturity) closeMaturity(s, v);
  }
  othersRepay(s);
  if (s.keeperAuto) keeperPass(s, 'keeper');
  expireOffers(s);
  matchOffers(s);
}

export function advanceTo(s0: State, target: number): Result {
  const s = clone(s0);
  if (target <= s.now) return fail('The clock only moves forward.');
  for (let i = 0; i < 400 && s.now < target; i++) {
    const t = Math.min(target, nextBoundary(s));
    accrueAll(s, t);
    s.now = t;
    atBoundary(s);
  }
  return ok(s);
}

export function setPrice(s0: State, market: MarketId, price: number): Result {
  const s = clone(s0);
  if (!(price > 0)) return fail('Enter a price above zero.');
  const before = s.prices[market];
  s.prices[market] = price;
  log(s, ['borrower', 'keeper', 'curator', 'private', 'lender'], `${UNIT[market]} moved from $${before.toLocaleString('en-US')} to $${price.toLocaleString('en-US')}`, 'Loan LTVs are re-read at the new price.', price < before ? 'risk' : 'ok');
  if (s.keeperAuto) keeperPass(s, 'keeper');
  return ok(s);
}

/** Moves every bank's lending and borrowing rate by the same amount. */
export function shiftBankRates(s0: State, delta: number): Result {
  const s = clone(s0);
  for (const b of s.banks) {
    b.rate = Math.max(0, b.rate + delta);
    b.borrowRate = Math.max(b.rate, b.borrowRate + delta);
  }
  log(s, ['lender', 'private', 'curator', 'borrower'], `Every P0 lending rate moved ${delta > 0 ? 'up' : 'down'} by ${pct(Math.abs(delta))}`, 'Unused capital and new quotes reprice. Open loans keep their rate.', 'deadline');
  return ok(s);
}
