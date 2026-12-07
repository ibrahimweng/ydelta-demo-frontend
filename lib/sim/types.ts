export type AssetId = 'USDC' | 'SOL' | 'JITOSOL' | 'BTC';
/** The collateral of a loan. Any asset can back a loan of another asset. */
export type MarketId = AssetId;
export type RoleId = 'lender' | 'private' | 'curator' | 'borrower' | 'keeper';

/** A point of a spread curve: lent share from 0 to 1, spread as a rate (0.01 is 1%). */
export interface CurvePoint {
  share: number;
  spread: number;
}

/** A Project 0 bank: one pool of one asset. Each bank has one Global Vault, which holds its Credit Vaults. */
export interface Bank {
  id: string;
  asset: AssetId;
  /** Where the bank's money sits while no Vault has lent it. */
  venue: string;
  /** One plain sentence on what sets this bank apart from others of the same asset. */
  about: string;
  /** What the bank pays lenders. Idle money earns it, and quotes are priced from it. */
  rate: number;
  /** What a variable-rate borrower pays the bank. */
  borrowRate: number;
}

export interface MarketTerms {
  maxLtv: number;
  liqLtv: number;
  /** Largest share of Vault principal that can be lent against this collateral. */
  exposureCap: number;
}

export interface VaultSettings {
  curve: CurvePoint[];
  markets: Partial<Record<MarketId, MarketTerms>>;
  depositCap: number;
}

export interface PendingChange {
  settings: VaultSettings;
  publishedAt: number;
  appliesAt: number;
  note: string;
}

export interface QueueRequest {
  id: string;
  lender: string;
  shares: number;
  filedAt: number;
  /** The latest date this request is paid, fixed when it is filed. */
  payBy: number;
}

export interface Seat {
  shares: number;
  /** Paid out by the exit queue. Outside the Vault, earns the P0 rate until withdrawn. */
  withdrawable: number;
}

export interface CutoffState {
  /** Reference rate fixed for renewals of this maturity. */
  ref: number;
  /** Ceiling on the due share, fixed at the cutoff. */
  ceiling: number;
  /** Principal already renewed into the next term. */
  nextLent: number;
}

export interface Vault {
  id: string;
  /** The bank whose Global Vault holds this Credit Vault. It sets the asset the Vault lends. */
  bankId: string;
  name: string;
  kind: 'pool' | 'private';
  curator: string;
  curatorFee: number;
  termDays: number;
  renewalCap: number;
  access: 'open' | 'allowlist';
  idleVenue: 'p0' | 'cash';
  termIndex: number;
  termStart: number;
  maturity: number;
  settings: VaultSettings;
  pending: PendingChange | null;
  /** Idle money in the P0 bank. */
  idleP0: number;
  /** Idle money held in the liquidity vault. Earns nothing. */
  held: number;
  lent: number;
  shares: number;
  seats: Record<string, Seat>;
  queue: QueueRequest[];
  /** Yield added to principal in the current term. First to absorb a loss. */
  termYield: number;
  curatorFeeAccrued: number;
  insurancePaidIn: number;
  insuranceDrawn: number;
  lendingPaused: boolean;
  liftAt: number | null;
  cutoff: CutoffState | null;
  lastDueShare: number | null;
  lossToPrincipal: number;
}

export interface Loan {
  id: string;
  vaultId: string;
  market: MarketId;
  borrower: string;
  principal: number;
  lenderRate: number;
  borrowerRate: number;
  fundedAt: number;
  due: number;
  termIndex: number;
  collateral: number;
  maxLtv: number;
  liqLtv: number;
  /** Interest owed to the Vault. Never earns interest itself. */
  owedLender: number;
  /** Protocol spread owed. */
  owedProtocol: number;
  /** Fees owed, such as the renewal fee. */
  owedFees: number;
  lastAccrual: number;
  recurring: boolean;
  /** Highest borrower rate accepted for a renewal. */
  rateLimit: number | null;
  renewals: number;
  /** Set when a renewal has been processed and waits for maturity. */
  next: { lenderRate: number; borrowerRate: number } | null;
  /** Principal due after a renewal, by the end of grace. */
  dueAmount: number;
  dueAmountBy: number | null;
  status: 'open' | 'due' | 'closed';
  closedHow?: 'repaid' | 'settled' | 'liquidated';
  closedAt?: number;
}

export interface P0Account {
  /** The bank the variable-rate debt is owed to. */
  bankId: string;
  debt: number;
  collateral: Partial<Record<MarketId, number>>;
}

/**
 * A borrower's offer that waits to be filled, as the live program's resting
 * bid (PlaceOrder with residual mode "rest"). Its collateral is locked while it
 * waits. Vaults with this due date fill it, cheapest first, whenever they have
 * money to lend at or below its rate cap. It ends at `expires`, at its due
 * date, or when cancelled; the unfilled collateral then goes back.
 */
export interface Offer {
  id: string;
  who: string;
  asset: AssetId;
  market: MarketId;
  /** Still to borrow. */
  amount: number;
  /** Still locked for the part not yet borrowed. */
  collateral: number;
  /** The most the borrower pays, as a yearly rate. */
  rateCap: number;
  due: number;
  expires: number | null;
  postedAt: number;
  /** Borrowed through it so far. */
  filled: number;
}

export interface Fees {
  protocolSpread: number;
  origination: number;
  renewalFee: number;
  renewalRewardShare: number;
  keeperFee: number;
  resolutionFee: number;
  insuranceShare: number;
  insuranceMultiple: number;
  minLoan: number;
  minWithdraw: number;
}

export interface SimEvent {
  id: number;
  t: number;
  /** Roles this event matters to. */
  roles: RoleId[];
  title: string;
  detail?: string;
  tone?: 'due' | 'deadline' | 'ok' | 'risk';
  /** The Vault this event happened in. */
  vaultId?: string;
  /** The loan this event happened to. */
  loanId?: string;
  /** The wallets it happened to, or that did it. Left out when it touches everyone in the Vault. */
  wallets?: string[];
  /** The same event as one line of that loan's or that position's own history. */
  note?: string;
}

export type EventAbout = Pick<SimEvent, 'vaultId' | 'loanId' | 'wallets' | 'note'>;

export interface State {
  now: number;
  /** How far the test clock runs ahead of real time, in ms. 0, or missing, on real time. Only the test app sets it. */
  ahead?: number;
  banks: Bank[];
  prices: Record<MarketId, number>;
  collateralYield: Record<MarketId, number>;
  fees: Fees;
  vaults: Vault[];
  loans: Loan[];
  wallets: Record<string, Partial<Record<AssetId, number>>>;
  p0Accounts: Record<string, P0Account>;
  /** Collected across every bank, in dollars. */
  protocolFees: number;
  /** Held for every Pool Vault, in dollars. */
  insuranceVault: number;
  /** In dollars. */
  keeperEarned: number;
  keeperAuto: boolean;
  lastReading: number;
  events: SimEvent[];
  /** Borrowers' offers waiting to be filled. */
  offers?: Offer[];
  seq: number;
  /** What you have earned running keeper jobs yourself, in dollars. Only the test app sets it. */
  youKeeper?: number;
}

export interface Fill {
  vaultId: string;
  amount: number;
  lenderRate: number;
  borrowerRate: number;
  due: number;
  fromShare: number;
  toShare: number;
}

export interface Skip {
  vaultId: string;
  reason: string;
}

export interface TakePlan {
  fills: Fill[];
  skips: Skip[];
  filled: number;
  unfilled: number;
  avgBorrowerRate: number;
  ltv: number;
  fee: number;
}

export type Result = { ok: true; state: State } | { ok: false; error: string };
