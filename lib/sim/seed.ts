import type { AssetId, Bank, CurvePoint, EventAbout, Loan, MarketId, RoleId, SimEvent, State, Vault, VaultSettings } from './types.ts';
import { DAY, HOUR, avgSpread } from './rates.ts';
import { setNames } from './engine.ts';

/**
 * The sample data is written for a test that opens on Tuesday 24 November 2026, 09:00 UTC.
 * initialState moves all of it by whole days, so it sits around the day the test really opens.
 */
export const START = Date.UTC(2026, 10, 24, 9);

/** A date in the sample data: noon UTC on that day, moved by `shift` whole days. */
type At = (month: number, day: number, year?: number) => number;
const dates =
  (shift: number): At =>
  (month, day, year = 2026) =>
    Date.UTC(year, month - 1, day, 12) + shift * DAY;

/** Every wallet shows as a short address. */
export const NAMES: Record<string, string> = {
  ada: '7xKp…3fQa',
  bayo: 'Bq4N…w8Ys',
  chen: 'C9vT…h2Lk',
  dupe: 'Du6m…Xr4P',
  eze: 'Ez3W…8nJc',
  okoro: 'F2tR…9cLm',
  lagoon: 'Lg8a…V5dQ',
  halden: 'Hd7c…Q2mE',
  marlow: 'Mw3X…t9Ka',
  mira: '9aWz…Tk5e',
  tunde: '5cYu…Jm7b',
  priya: '3Hs8…pV6d',
  kofi: 'Dn5j…2RxG',
  lena: 'Gk1E…a4Zt',
  sade: '8Lr3…yN9h',
  keeper: 'Kp6S…e1Wc',
  you: 'You',
  gus: 'Gu7s…b0rW',
};
setNames(NAMES);

export const PERSONAS: Record<RoleId, { actor: string; label: string; job: string }> = {
  lender: { actor: 'ada', label: 'Pool lender', job: 'Deposits into Vaults that a curator runs, and leaves through the exit queue.' },
  private: { actor: 'okoro', label: 'Private lender', job: 'One lender who runs their own Vault and sets its rules.' },
  curator: { actor: 'halden', label: 'Curator', job: 'Sets the spread curve, the Markets, and the limits of the Vaults it runs.' },
  borrower: { actor: 'mira', label: 'Borrower', job: 'Posts collateral and takes fixed-rate loans that are due on a set date.' },
  keeper: { actor: 'keeper', label: 'Keeper', job: 'Submits the routine and recovery actions that any wallet can run.' },
};

export const ROLE_ORDER: RoleId[] = ['lender', 'private', 'curator', 'borrower', 'keeper'];

/** Every asset in the demo, in the order screens list them. */
export const ASSETS: AssetId[] = ['USDC', 'SOL', 'BTC', 'JITOSOL'];

const PRICES: Record<AssetId, number> = { USDC: 1, SOL: 184, JITOSOL: 221, BTC: 97_500 };
const UNITS: Record<AssetId, string> = { USDC: 'USDC', SOL: 'SOL', JITOSOL: 'JitoSOL', BTC: 'BTC' };

/** Each P0 bank has one Global Vault. Banks of one asset differ by where waiting money sits. Not every asset is on every venue. */
const BANKS: Bank[] = [
  { id: 'usdc-native', asset: 'USDC', venue: 'Native', about: "Waiting money sits in Project 0's own USDC pool.", rate: 0.03, borrowRate: 0.09 },
  { id: 'usdc-juplend', asset: 'USDC', venue: 'JupLend', about: 'Waiting money sits in JupLend, through Project 0, and carries the risk of both.', rate: 0.033, borrowRate: 0.086 },
  { id: 'usdc-kamino', asset: 'USDC', venue: 'Kamino', about: 'Waiting money sits in Kamino, through Project 0, and carries the risk of both.', rate: 0.036, borrowRate: 0.082 },
  { id: 'sol-native', asset: 'SOL', venue: 'Native', about: "Waiting money sits in Project 0's own SOL pool.", rate: 0.046, borrowRate: 0.078 },
  { id: 'sol-juplend', asset: 'SOL', venue: 'JupLend', about: 'Waiting money sits in JupLend, through Project 0, and carries the risk of both.', rate: 0.052, borrowRate: 0.081 },
  { id: 'sol-kamino', asset: 'SOL', venue: 'Kamino', about: 'Waiting money sits in Kamino, through Project 0, and carries the risk of both.', rate: 0.049, borrowRate: 0.079 },
  { id: 'btc-native', asset: 'BTC', venue: 'Native', about: "Waiting money sits in Project 0's own BTC pool.", rate: 0.004, borrowRate: 0.021 },
  { id: 'btc-kamino', asset: 'BTC', venue: 'Kamino', about: 'Waiting money sits in Kamino, through Project 0, and carries the risk of both.', rate: 0.006, borrowRate: 0.024 },
];

/** A Credit Vault is named for what it lends, where its waiting money sits, and how long its terms run. */
const vaultName = (bankId: string, days: number) => {
  const b = BANKS.find((x) => x.id === bankId) as Bank;
  return `${UNITS[b.asset]} ${b.venue} ${days}D`;
};

const curve = (...points: [number, number][]): CurvePoint[] => points.map(([share, spread]) => ({ share, spread: spread / 100 }));

interface VaultSeed {
  id: string;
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
  maturity: number;
  settings: VaultSettings;
  idle: number;
  lent: number;
  perShare: number;
  /** Lender to the value of their shares. The last one takes the remainder. */
  seats: [string, number][];
  termYield: number;
  curatorFeeAccrued?: number;
  insurancePaidIn?: number;
}

function vault(x: VaultSeed): Vault {
  const principal = x.idle + x.lent;
  const shares = principal / x.perShare;
  const seats: Vault['seats'] = {};
  let used = 0;
  x.seats.forEach(([who, value], i) => {
    const n = i === x.seats.length - 1 ? shares - used : value / x.perShare;
    seats[who] = { shares: n, withdrawable: 0 };
    used += n;
  });
  return {
    id: x.id,
    bankId: x.bankId,
    name: x.name,
    kind: x.kind,
    curator: x.curator,
    curatorFee: x.curatorFee,
    termDays: x.termDays,
    renewalCap: x.renewalCap,
    access: x.access,
    idleVenue: x.idleVenue,
    termIndex: x.termIndex,
    termStart: x.maturity - x.termDays * DAY,
    maturity: x.maturity,
    settings: x.settings,
    pending: null,
    idleP0: x.idleVenue === 'p0' ? x.idle : 0,
    held: x.idleVenue === 'cash' ? x.idle : 0,
    lent: x.lent,
    shares,
    seats,
    queue: [],
    termYield: x.termYield,
    curatorFeeAccrued: x.curatorFeeAccrued ?? 0,
    insurancePaidIn: x.insurancePaidIn ?? 0,
    insuranceDrawn: 0,
    lendingPaused: false,
    liftAt: null,
    cutoff: null,
    lastDueShare: null,
    lossToPrincipal: 0,
  };
}

function loan(
  id: string,
  v: Vault,
  market: MarketId,
  borrower: string,
  principal: number,
  lenderRate: number,
  fundedAt: number,
  collateral: number,
  extra: Partial<Loan> = {},
): Loan {
  const terms = v.settings.markets[market]!;
  return {
    id,
    vaultId: v.id,
    market,
    borrower,
    principal,
    lenderRate: lenderRate / 100,
    borrowerRate: (lenderRate + 0.3) / 100,
    fundedAt,
    due: v.maturity,
    termIndex: v.termIndex,
    collateral,
    maxLtv: terms.maxLtv,
    liqLtv: terms.liqLtv,
    owedLender: 0,
    owedProtocol: 0,
    owedFees: 0,
    lastAccrual: Math.max(fundedAt, v.termStart),
    recurring: false,
    rateLimit: null,
    renewals: 0,
    next: null,
    dueAmount: 0,
    dueAmountBy: null,
    status: 'open',
    ...extra,
  };
}

const TERM_CURVE: Record<number, CurvePoint[]> = {
  7: curve([0, 0.6], [0.6, 1.4], [1, 3.5]),
  30: curve([0, 0.8], [0.5, 1.7], [0.8, 2.8], [1, 5]),
  60: curve([0, 1.2], [0.4, 2], [0.75, 3.2], [1, 6.5]),
};

/** What each asset is lent against: collateral, max LTV, liquidation LTV, exposure cap. */
const COLLATERAL: Record<AssetId, [MarketId, number, number, number][]> = {
  USDC: [
    ['SOL', 0.7, 0.78, 0.8],
    ['BTC', 0.75, 0.83, 0.8],
    ['JITOSOL', 0.65, 0.74, 0.5],
  ],
  SOL: [
    ['JITOSOL', 0.85, 0.92, 0.8],
    ['USDC', 0.8, 0.88, 0.8],
    ['BTC', 0.6, 0.7, 0.5],
  ],
  BTC: [
    ['USDC', 0.8, 0.88, 0.8],
    ['SOL', 0.55, 0.65, 0.5],
  ],
  JITOSOL: [],
};

/** Pool Vaults whose curator chose to keep waiting money in the liquidity vault, out of the P0 bank. */
const PARKED = new Set(['sol-native-60', 'btc-native-30']);

const POOL_LENDERS = ['chen', 'dupe', 'eze', 'bayo'];
const POOL_BORROWERS = ['tunde', 'priya', 'kofi', 'lena', 'sade'];

/** Pool Vaults filled in by rule: bank, term in days, deposits, and the share of them that is lent. */
const POOLS: [string, number, number, number][] = [
  ['usdc-juplend', 7, 412_600, 0.52],
  ['usdc-juplend', 30, 1_364_900, 0.61],
  ['usdc-kamino', 60, 738_250, 0.27],
  ['sol-native', 7, 5_310, 0.44],
  ['sol-native', 60, 13_870, 0.36],
  ['sol-juplend', 30, 7_240, 0.58],
  ['btc-native', 30, 54.6, 0.47],
  ['btc-kamino', 60, 16.25, 0.22],
];

function pool([bankId, days, deposits, lentShare]: (typeof POOLS)[number], n: number, at: At): { v: Vault; loans: Loan[] } {
  const bank = BANKS.find((b) => b.id === bankId) as Bank;
  const lent = deposits * lentShare;
  const maturity = days === 7 ? at(11, 26 + (n % 5)) : days === 30 ? at(12, 4 + ((n * 2) % 18)) : at(1, 3 + ((n * 2) % 16), 2027);
  const v = vault({
    id: `${bankId}-${days}`,
    bankId,
    name: vaultName(bankId, days),
    kind: 'pool',
    curator: n % 2 ? 'marlow' : 'halden',
    curatorFee: 0.1,
    termDays: days,
    renewalCap: days === 7 ? 8 : 3,
    access: 'open',
    idleVenue: PARKED.has(`${bankId}-${days}`) ? 'cash' : 'p0',
    termIndex: 1 + (n % 5),
    maturity,
    settings: {
      curve: TERM_CURVE[days],
      markets: Object.fromEntries(COLLATERAL[bank.asset].map(([m, maxLtv, liqLtv, exposureCap]) => [m, { maxLtv, liqLtv, exposureCap }])),
      depositCap: deposits * 2.5,
    },
    idle: deposits - lent,
    lent,
    perShare: 1 + 0.0017 * (1 + ((n * 5) % 7)),
    seats: [
      [POOL_LENDERS[n % 4], deposits * (0.41 + ((n * 0.13) % 0.3))],
      [POOL_LENDERS[(n + 1) % 4], 0],
    ],
    termYield: deposits * (0.0003 + ((n * 0.00011) % 0.0004)),
    insurancePaidIn: deposits * (0.0004 + ((n * 0.00007) % 0.0003)),
  });
  const fits = COLLATERAL[bank.asset].filter(([, , , cap]) => cap >= lentShare);
  const [market, maxLtv] = fits[n % fits.length];
  const rate = (bank.rate + avgSpread(TERM_CURVE[days], 0, lentShare)) * 100;
  const collateral = (lent * PRICES[bank.asset]) / ((maxLtv - 0.14) * PRICES[market]);
  const extra = n % 3 === 0 ? { recurring: true, rateLimit: rate / 100 + 0.02 } : {};
  return { v, loans: [loan(`G${n + 1}`, v, market, POOL_BORROWERS[n % POOL_BORROWERS.length], lent, rate, v.termStart + 2 * HOUR, collateral, extra)] };
}

/**
 * The sample market for a test opening at `opensAt` (real time in the app). Its clock starts that
 * day at 09:00 UTC, or the day before when that is still to come, so every round still ends at noon
 * UTC. The app moves it on to `opensAt` with advanceTo.
 */
export function initialState(opensAt: number = START): State {
  const shift = Math.floor((opensAt - START) / DAY);
  const at = dates(shift);
  const start = START + shift * DAY;
  const core = vault({
    id: 'usdc-native-30',
    bankId: 'usdc-native',
    name: vaultName('usdc-native', 30),
    kind: 'pool',
    curator: 'halden',
    curatorFee: 0.1,
    termDays: 30,
    renewalCap: 3,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 4,
    maturity: at(12, 12),
    settings: {
      curve: curve([0, 1], [0.5, 2], [0.8, 3], [1, 6]),
      markets: { SOL: { maxLtv: 0.7, liqLtv: 0.78, exposureCap: 0.8 } },
      depositCap: 5_000_000,
    },
    idle: 858_730,
    lent: 1_536_000,
    perShare: 1.024,
    seats: [
      ['ada', 250_000],
      ['bayo', 614_400],
      ['chen', 819_200],
      ['dupe', 0],
    ],
    termYield: 6_820,
    curatorFeeAccrued: 1_284.5,
    insurancePaidIn: 5_200,
  });
  core.seats.ada.withdrawable = 18_400;

  const sprint = vault({
    id: 'usdc-native-7',
    bankId: 'usdc-native',
    name: vaultName('usdc-native', 7),
    kind: 'pool',
    curator: 'halden',
    curatorFee: 0.08,
    termDays: 7,
    renewalCap: 8,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 21,
    maturity: at(11, 27),
    settings: {
      curve: curve([0, 0.8], [0.6, 1.6], [0.9, 2.8], [1, 5]),
      markets: {
        SOL: { maxLtv: 0.65, liqLtv: 0.74, exposureCap: 0.8 },
        JITOSOL: { maxLtv: 0.6, liqLtv: 0.7, exposureCap: 0.5 },
      },
      depositCap: 2_000_000,
    },
    idle: 0,
    lent: 800_000,
    perShare: 1.0125,
    seats: [
      ['bayo', 260_000],
      ['ada', 60_000],
      ['chen', 0],
    ],
    termYield: 410,
    curatorFeeAccrued: 96.2,
    insurancePaidIn: 1_460,
  });
  sprint.queue = [
    { id: 'q1', lender: 'bayo', shares: 110_000 / 1.0125, filedAt: at(11, 22), payBy: at(11, 28) },
    { id: 'q2', lender: 'ada', shares: sprint.seats.ada.shares, filedAt: at(11, 23), payBy: at(11, 28) },
  ];

  const long = vault({
    id: 'usdc-native-60',
    bankId: 'usdc-native',
    name: vaultName('usdc-native', 60),
    kind: 'pool',
    curator: 'marlow',
    curatorFee: 0.12,
    termDays: 60,
    renewalCap: 2,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 2,
    maturity: at(1, 4, 2027),
    settings: {
      curve: curve([0, 1.5], [0.4, 2.2], [0.75, 3.4], [1, 7]),
      markets: {
        SOL: { maxLtv: 0.7, liqLtv: 0.78, exposureCap: 0.4 },
        JITOSOL: { maxLtv: 0.65, liqLtv: 0.74, exposureCap: 0.4 },
        BTC: { maxLtv: 0.75, liqLtv: 0.83, exposureCap: 0.6 },
      },
      depositCap: 8_000_000,
    },
    idle: 3_184_650,
    lent: 1_900_000,
    perShare: 1.0061,
    seats: [
      ['chen', 2_000_000],
      ['dupe', 1_750_000],
      ['eze', 0],
    ],
    termYield: 9_300,
    insurancePaidIn: 2_150,
  });

  const okoro = vault({
    id: 'usdc-private-1',
    bankId: 'usdc-native',
    name: 'USDC Private 1',
    kind: 'private',
    curator: 'okoro',
    curatorFee: 0,
    termDays: 30,
    renewalCap: 2,
    access: 'allowlist',
    idleVenue: 'p0',
    termIndex: 3,
    maturity: at(12, 2),
    settings: {
      curve: curve([0, 0.9], [0.5, 1.5], [1, 3]),
      markets: {
        JITOSOL: { maxLtv: 0.6, liqLtv: 0.7, exposureCap: 0.8 },
        BTC: { maxLtv: 0.7, liqLtv: 0.8, exposureCap: 0.8 },
      },
      depositCap: 6_000_000,
    },
    idle: 1_762_400,
    lent: 1_200_000,
    perShare: 1.0307,
    seats: [['okoro', 0]],
    termYield: 4_950,
  });

  const lagoon = vault({
    id: 'usdc-private-2',
    bankId: 'usdc-native',
    name: 'USDC Private 2',
    kind: 'private',
    curator: 'lagoon',
    curatorFee: 0,
    termDays: 30,
    renewalCap: 2,
    access: 'allowlist',
    idleVenue: 'cash',
    termIndex: 6,
    maturity: at(12, 18),
    settings: {
      curve: curve([0, 1.2], [1, 1.2]),
      markets: { BTC: { maxLtv: 0.65, liqLtv: 0.75, exposureCap: 1 } },
      depositCap: 3_000_000,
    },
    idle: 912_750,
    lent: 618_400,
    perShare: 1.0102,
    seats: [['lagoon', 0]],
    termYield: 1_880,
  });

  const harbor = vault({
    id: 'usdc-kamino-30',
    bankId: 'usdc-kamino',
    name: vaultName('usdc-kamino', 30),
    kind: 'pool',
    curator: 'marlow',
    curatorFee: 0.1,
    termDays: 30,
    renewalCap: 3,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 2,
    maturity: at(12, 9),
    settings: {
      curve: curve([0, 0.7], [0.6, 1.5], [1, 4]),
      markets: {
        SOL: { maxLtv: 0.68, liqLtv: 0.76, exposureCap: 0.7 },
        BTC: { maxLtv: 0.72, liqLtv: 0.8, exposureCap: 0.6 },
      },
      depositCap: 4_000_000,
    },
    idle: 871_300,
    lent: 600_000,
    perShare: 1.011,
    seats: [
      ['chen', 800_000],
      ['eze', 0],
    ],
    termYield: 2_100,
    insurancePaidIn: 900,
  });

  const solstice = vault({
    id: 'sol-native-30',
    bankId: 'sol-native',
    name: vaultName('sol-native', 30),
    kind: 'pool',
    curator: 'halden',
    curatorFee: 0.1,
    termDays: 30,
    renewalCap: 3,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 3,
    maturity: at(12, 15),
    settings: {
      curve: curve([0, 0.6], [0.5, 1.4], [0.85, 2.6], [1, 5]),
      markets: {
        JITOSOL: { maxLtv: 0.85, liqLtv: 0.92, exposureCap: 0.8 },
        USDC: { maxLtv: 0.8, liqLtv: 0.88, exposureCap: 0.8 },
        BTC: { maxLtv: 0.6, liqLtv: 0.7, exposureCap: 0.5 },
      },
      depositCap: 60_000,
    },
    idle: 9_412,
    lent: 15_000,
    perShare: 1.018,
    seats: [
      ['chen', 10_000],
      ['bayo', 0],
    ],
    termYield: 52,
    insurancePaidIn: 18,
  });

  const jet = vault({
    id: 'sol-juplend-7',
    bankId: 'sol-juplend',
    name: vaultName('sol-juplend', 7),
    kind: 'pool',
    curator: 'marlow',
    curatorFee: 0.08,
    termDays: 7,
    renewalCap: 8,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 12,
    maturity: at(11, 30),
    settings: {
      curve: curve([0, 0.5], [0.7, 1.3], [1, 3.5]),
      markets: {
        JITOSOL: { maxLtv: 0.85, liqLtv: 0.92, exposureCap: 1 },
        USDC: { maxLtv: 0.78, liqLtv: 0.86, exposureCap: 0.6 },
      },
      depositCap: 30_000,
    },
    idle: 3_655,
    lent: 6_180,
    perShare: 1.006,
    seats: [
      ['dupe', 5_000],
      ['eze', 0],
    ],
    termYield: 6,
    insurancePaidIn: 5,
  });

  const boost = vault({
    id: 'sol-kamino-30',
    bankId: 'sol-kamino',
    name: vaultName('sol-kamino', 30),
    kind: 'pool',
    curator: 'halden',
    curatorFee: 0.1,
    termDays: 30,
    renewalCap: 3,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 1,
    maturity: at(12, 20),
    settings: {
      curve: curve([0, 0.8], [0.5, 1.6], [1, 4]),
      markets: {
        USDC: { maxLtv: 0.75, liqLtv: 0.84, exposureCap: 0.8 },
        BTC: { maxLtv: 0.6, liqLtv: 0.7, exposureCap: 0.5 },
      },
      depositCap: 40_000,
    },
    idle: 7_268,
    lent: 2_640,
    perShare: 1.002,
    seats: [
      ['chen', 6_000],
      ['bayo', 0],
    ],
    termYield: 4,
    insurancePaidIn: 2,
  });

  const halving = vault({
    id: 'btc-native-60',
    bankId: 'btc-native',
    name: vaultName('btc-native', 60),
    kind: 'pool',
    curator: 'marlow',
    curatorFee: 0.12,
    termDays: 60,
    renewalCap: 2,
    access: 'open',
    idleVenue: 'p0',
    termIndex: 1,
    maturity: at(1, 20, 2027),
    settings: {
      curve: curve([0, 0.9], [0.5, 1.8], [1, 4.5]),
      markets: {
        USDC: { maxLtv: 0.8, liqLtv: 0.88, exposureCap: 0.8 },
        SOL: { maxLtv: 0.55, liqLtv: 0.65, exposureCap: 0.5 },
      },
      depositCap: 400,
    },
    idle: 104.3,
    lent: 38.4,
    perShare: 1.0015,
    seats: [
      ['dupe', 90],
      ['eze', 0],
    ],
    termYield: 0.05,
    insurancePaidIn: 0.02,
  });

  const loans: Loan[] = [
    loan('L101', core, 'SOL', 'mira', 120_000, 4.62, at(11, 14), 1_186),
    loan('L102', core, 'SOL', 'tunde', 431_250, 4.85, at(11, 12), 3_770, { recurring: true, rateLimit: 0.065, renewals: 1, owedLender: 1_590.4, owedProtocol: 102.58, owedFees: 2 }),
    loan('L103', core, 'SOL', 'priya', 512_600, 5.1, at(11, 16), 5_435),
    loan('L104', core, 'SOL', 'kofi', 472_150, 5.32, at(11, 19), 4_383, { recurring: true, rateLimit: 0.07 }),
    loan('L201', sprint, 'SOL', 'mira', 70_000, 4.4, at(11, 6), 732, { recurring: true, rateLimit: 0.06, renewals: 2, owedLender: 116.6, owedProtocol: 8.05, owedFees: 4 }),
    loan('L202', sprint, 'JITOSOL', 'tunde', 230_000, 4.45, at(11, 13), 1_892, { recurring: true, rateLimit: 0.065, renewals: 1, owedLender: 196.29, owedProtocol: 13.23, owedFees: 2 }),
    loan('L203', sprint, 'SOL', 'lena', 400_000, 4.6, at(11, 20), 3_748, { recurring: true, rateLimit: 0.07 }),
    loan('L204', sprint, 'SOL', 'priya', 100_000, 4.7, at(11, 21), 1_208),
    loan('L301', long, 'BTC', 'kofi', 912_400, 5.05, at(11, 5), 15.3846),
    loan('L302', long, 'JITOSOL', 'lena', 587_150, 5.3, at(11, 9), 5_430),
    loan('L303', long, 'SOL', 'sade', 400_450, 5.48, at(11, 11), 2_938),
    loan('L401', okoro, 'BTC', 'kofi', 706_300, 4.1, at(11, 3), 11.9658),
    loan('L402', okoro, 'JITOSOL', 'lena', 493_700, 4.35, at(11, 8), 4_525, { recurring: true, rateLimit: 0.06 }),
    loan('L501', lagoon, 'BTC', 'sade', 618_400, 4.2, at(11, 18), 11.1888),
    loan('L601', harbor, 'SOL', 'tunde', 362_800, 4.75, at(11, 12), 3_459),
    loan('L602', harbor, 'BTC', 'sade', 237_200, 4.95, at(11, 15), 4.2735),
    loan('L701', solstice, 'JITOSOL', 'kofi', 8_240, 5.5, at(11, 17), 8_881, { recurring: true, rateLimit: 0.08 }),
    loan('L702', solstice, 'USDC', 'lena', 6_760, 5.9, at(11, 19), 2_146_667),
    loan('L801', jet, 'JITOSOL', 'priya', 6_180, 5.9, at(11, 23), 6_404, { recurring: true, rateLimit: 0.085 }),
    loan('L901', boost, 'USDC', 'sade', 2_640, 5.6, at(11, 21), 766_667),
    loan('L1001', halving, 'USDC', 'tunde', 38.4, 1.5, at(11, 2), 6_000_000),
  ];

  const filled = POOLS.map((p, n) => pool(p, n, at));
  loans.push(...filled.flatMap((x) => x.loans));
  const order = (v: Vault) => BANKS.findIndex((b) => b.id === v.bankId) * 1000 + (v.kind === 'pool' ? 0 : 500) + v.termDays;
  const vaults = [core, sprint, long, harbor, okoro, lagoon, solstice, jet, boost, halving, ...filled.map((x) => x.v)].sort((a, b) => order(a) - order(b));

  const past: [number, RoleId[], string, string | undefined, SimEvent['tone'], EventAbout][] = [
    [at(11, 23), ['lender', 'curator'], `${NAMES.ada} asked to withdraw $60,000.00 from ${sprint.name}`, `The request joins the exit queue behind ${NAMES.bayo} and cannot be cancelled.`, 'deadline', { vaultId: sprint.id, wallets: ['ada'], note: 'Asked to withdraw $60,000.00.' }],
    [at(11, 22), ['lender', 'curator'], `${NAMES.bayo} asked to withdraw $110,000.00 from ${sprint.name}`, `${sprint.name} is fully lent, so the request waits for repayments.`, 'deadline', { vaultId: sprint.id, wallets: ['bayo'] }],
    [at(11, 21), ['lender', 'curator', 'borrower'], `${sprint.name} lent $100,000.00 to ${NAMES.priya} at 5.00%`, 'Matched and funded. The Vault earns 4.70%, fixed until maturity.', 'ok', { vaultId: sprint.id, loanId: 'L204', wallets: ['priya'] }],
    [at(11, 20), ['borrower', 'curator'], `Loan to ${NAMES.mira} from ${sprint.name} renewed at 4.70%`, 'Nothing is due now.', 'ok', { vaultId: sprint.id, loanId: 'L201', wallets: ['mira'], note: 'Renewed at 4.70% for another term. Nothing is due now.' }],
    [at(11, 20), ['lender', 'curator', 'borrower', 'keeper'], `Term 20 of ${sprint.name} matured`, 'Term 21 is open. Loans that did not renew are due, with one day of grace.', 'due', { vaultId: sprint.id, note: 'Term 20 ended and term 21 began.' }],
    [at(11, 19), ['lender', 'curator'], `${core.name} lent $472,150.00 to ${NAMES.kofi} at 5.62%`, 'Matched and funded. The Vault earns 5.32%, fixed until maturity.', 'ok', { vaultId: core.id, loanId: 'L104', wallets: ['kofi'] }],
    [at(11, 14), ['borrower', 'lender', 'curator'], `${core.name} lent $120,000.00 to ${NAMES.mira} at 4.92%`, 'Matched and funded. The Vault earns 4.62%, fixed until maturity.', 'ok', { vaultId: core.id, loanId: 'L101', wallets: ['mira'], note: 'Borrowed $120,000.00 at 4.92%, fixed until the due date.' }],
    [at(11, 12), ['lender', 'curator'], `Exit queue of ${core.name} paid $18,400.00 to ${NAMES.ada}`, 'It sits in their withdrawable balance and keeps earning the P0 rate.', 'ok', { vaultId: core.id, wallets: ['ada'], note: 'The exit queue paid $18,400.00. It is ready to move to the wallet.' }],
    [at(11, 10), ['lender', 'curator'], `${NAMES.ada} deposited $60,000.00 into ${sprint.name}`, undefined, 'ok', { vaultId: sprint.id, wallets: ['ada'], note: 'Deposited $60,000.00.' }],
    [at(11, 6), ['borrower', 'lender', 'curator'], `${sprint.name} lent $70,000.00 to ${NAMES.mira} at 4.85%`, 'Matched and funded.', 'ok', { vaultId: sprint.id, loanId: 'L201', wallets: ['mira'], note: 'Borrowed $70,000.00 at 4.85%, fixed until the due date.' }],
    [at(11, 3), ['lender', 'curator'], `${NAMES.ada} deposited $268,400.00 into ${core.name}`, undefined, 'ok', { vaultId: core.id, wallets: ['ada'], note: 'Deposited $268,400.00.' }],
  ];

  // As in the live program: one max LTV and sale LTV per Vault, whatever it
  // lends against (its first market's pair), and no per-market exposure caps.
  for (const v of vaults) {
    const first = Object.values(v.settings.markets)[0];
    if (!first) continue;
    for (const m of Object.keys(v.settings.markets) as MarketId[]) {
      v.settings.markets[m] = { maxLtv: first.maxLtv, liqLtv: first.liqLtv, exposureCap: 1 };
    }
  }

  /** New ids are numbered from the counter, which opens on the highest number any id in this data uses. */
  const ids = [...loans.map((l) => l.id), ...vaults.flatMap((v) => v.queue.map((r) => r.id))];
  const seq = Math.max(past.length, ...ids.map((id) => Number(id.replace(/\D/g, ''))));

  return {
    now: start,
    banks: BANKS.map((b) => ({ ...b })),
    prices: { ...PRICES },
    collateralYield: { USDC: 0.03, SOL: 0.021, JITOSOL: 0.006, BTC: 0.003 },
    fees: {
      protocolSpread: 0.003,
      origination: 0.001,
      renewalFee: 2,
      renewalRewardShare: 0.5,
      keeperFee: 0.02,
      resolutionFee: 0.005,
      insuranceShare: 0.2,
      insuranceMultiple: 5,
      minLoan: 1_000,
      minWithdraw: 100,
    },
    vaults,
    loans,
    wallets: {
      ada: { USDC: 85_000, SOL: 420, BTC: 1.2 },
      okoro: { USDC: 400_000 },
      halden: { USDC: 12_000 },
      mira: { USDC: 38_000, SOL: 900, JITOSOL: 150, BTC: 0.4 },
      keeper: { USDC: 250_000 },
      // The visitor's test wallet: a clean start, nothing lent or borrowed yet.
      you: { USDC: 10_000, SOL: 40, BTC: 0.05, JITOSOL: 20 },
      // Sample people who lend into and borrow from the Vaults you create.
      lena: { USDC: 2_000_000, SOL: 20_000, BTC: 40 },
      sade: { USDC: 1_500_000, SOL: 12_000, BTC: 25 },
      gus: { USDC: 5_000_000, SOL: 60_000, BTC: 120, JITOSOL: 40_000 },
    },
    p0Accounts: {
      mira: { bankId: 'usdc-native', debt: 50_000, collateral: { SOL: 600 } },
      // A variable-rate loan the visitor already has on Project 0, to switch to fixed.
      you: { bankId: 'usdc-native', debt: 2_500, collateral: { SOL: 30 } },
    },
    protocolFees: 61_400,
    insuranceVault: 8_810,
    keeperEarned: 0,
    keeperAuto: true,
    lastReading: start,
    events: past.map(([t, roles, title, detail, tone, about], i) => ({ id: past.length - i, t, roles, title, detail, tone, ...about })),
    seq,
  };
}

export { HOUR, DAY };
