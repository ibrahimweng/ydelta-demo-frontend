/**
 * The guided first runs. Each points at one real control at a time and waits
 * for you to use it: a step moves on when you press what it points at, when
 * the thing it asked for has happened, or when you press Next.
 */
import type { State } from './sim/types.ts';
import { keeperActions } from './sim/engine.ts';
import type { Tab } from './tabs';
import { deposits, myLoans, myVaults } from './views';

export interface Step {
  /** A `data-tour` name, or a CSS selector starting with "." */
  target?: string;
  title: string;
  body: string;
  /** Open this tab before the step. */
  tab?: Tab;
  /** Move on when what it points at is pressed. */
  click?: boolean;
  /** Move on when this becomes true, given the state when the step began. */
  until?: (s: State, at: State) => boolean;
}

export interface Tour {
  id: string;
  /** The tab that offers it the first time it is opened. */
  tab: Tab;
  pro?: boolean;
  name: string;
  blurb: string;
  steps: Step[];
  /** The tour to suggest when this one ends. */
  next?: string;
}

const lentTotal = (s: State) => deposits(s).reduce((a, d) => a + d.value, 0);
const vaultMoney = (s: State) => myVaults(s).reduce((a, v) => a + v.deposits, 0);
const vaultLoans = (s: State) => myVaults(s).reduce((a, v) => a + v.loans, 0);

export const TOURS: Tour[] = [
  {
    id: 'lend',
    tab: 'lend',
    name: 'Lend for the first time',
    blurb: 'Lend $1,000 of test money, then skip ahead to see it earn.',
    next: 'borrow',
    steps: [
      { tab: 'lend', target: 'lend-coin', title: 'Pick what to lend', body: 'This is the coin you lend. Start with USDC, a dollar coin.', click: true },
      { target: 'lend-term', title: 'Pick how long', body: 'Each length is a round with its own end date. Your money can be lent out until then.', click: true },
      { target: 'lend-amount', title: 'Choose an amount', body: '$1,000 of your test money is filled in. Change it if you like, then press Next.' },
      { target: 'lend-summary', title: 'What you get', body: 'The rate, roughly what it earns by the end of the round, and the latest date you’re paid if you ask for it back.' },
      { target: 'lend-go', title: 'Lend it', body: 'Press Lend. Nothing is sent until you confirm.', click: true },
      { target: '.dialog', title: 'Check, then confirm', body: 'This is the only popup in the app. Read it over, then confirm.', until: (s, at) => lentTotal(s) > lentTotal(at) + 1e-6 },
      { target: '.dialog-done', title: 'Done', body: 'Press “See it in Dashboard” to watch it work.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'The test clock lives in Test mode, at the top of every page. Open it.', click: true },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Open the Clock.', click: true },
      { target: '.kit', title: 'Look ahead', body: 'Drag the date, or tap a marked one, and watch your money change. Press Go, then confirm.', until: (s, at) => s.now > at.now },
      { target: 'kit-back', title: 'What changed', body: 'Test mode tells you what happened to your money. Close it to see for yourself.', click: true },
      { tab: 'money', title: 'That’s lending', body: 'Your money earned while it was lent, and it keeps going round after round until you ask for it back. Take it out from the Dashboard any time.' },
    ],
  },
  {
    id: 'borrow',
    tab: 'borrow',
    name: 'Borrow for the first time',
    blurb: 'Borrow $2,000 against SOL, then skip to the due date and repay.',
    steps: [
      { tab: 'borrow', target: 'borrow-coin', title: 'What to borrow', body: 'Pick the coin you want. USDC is a dollar coin.', click: true },
      { target: 'borrow-amount', title: 'How much', body: '$2,000 is filled in. The smallest loan is $1,000. Press Next.' },
      { target: 'borrow-collateral', title: 'What you put up', body: 'You lock something you own until you repay. Half its value is a comfortable start: if its price falls a lot, some of it is sold.' },
      { target: 'borrow-dates', title: 'When you’ll repay', body: 'Each date is the end of a Vault’s round. Pick one. The rate is fixed until then.', click: true },
      { target: 'borrow-summary', title: 'What it costs', body: 'What you get now, what you repay and by when, and the price at which what you put up would start being sold.' },
      { target: 'borrow-go', title: 'Borrow it', body: 'Press Borrow, then confirm.', click: true },
      { target: '.dialog', title: 'Check, then confirm', body: 'Repay by the date shown. After one extra day, what you put up is sold to cover the loan.', until: (s, at) => myLoans(s).length > myLoans(at).length },
      { target: '.dialog-done', title: 'Done', body: 'Press “See it in Dashboard” to watch it work.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'The test clock lives in Test mode, at the top of every page. Open it.', click: true },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Open the Clock.', click: true },
      { target: '.kit', title: 'Go to the due date', body: 'Tap the “Loan due” mark, press Go, then confirm.', until: (s, at) => s.now > at.now },
      { target: 'kit-back', title: 'Your loan is due', body: 'Test mode says what you owe. Go and repay it.', click: true },
      { tab: 'money', target: 'loan-repay', title: 'Repay it', body: 'Repay and what you put up comes back to your wallet.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'The loan closes. There is no charge for repaying early.', until: (s, at) => myLoans(s).length < myLoans(at).length },
      { title: 'That’s borrowing', body: 'You borrowed at a rate that never moved, repaid on time, and got everything you put up back.' },
    ],
  },
  {
    id: 'vaults',
    tab: 'vaults',
    pro: true,
    name: 'Read the Vaults table',
    blurb: 'What each column tells you, in three steps.',
    next: 'mine',
    steps: [
      { tab: 'vaults', target: 'vaults-table', title: 'Every Vault', body: 'One row per Vault: the coin it lends, how long its rounds are, and where its waiting money earns.' },
      { target: 'vaults-rates', title: 'Two rates', body: 'Lenders earn the Vault’s rate. Borrowers pay a little more: the difference is the protocol’s fee.' },
      { target: 'vaults-lend', title: 'Lend into one', body: 'Lend opens the Lend tab with that Vault picked.' },
      { title: 'That’s the overview', body: 'Next, make a Vault of your own.' },
    ],
  },
  {
    id: 'mine',
    tab: 'mine',
    pro: true,
    name: 'Run your own Vault',
    blurb: 'Create a Vault, put money in, and watch it lend at your rate.',
    next: 'keeper',
    steps: [
      { tab: 'mine', target: 'vault-kind', title: 'Whose money', body: '“Just mine” lends only your money. “Open to other lenders” makes you a curator who earns a fee. Pick one.', click: true },
      { target: 'vault-coin', title: 'Coin', body: 'Pick the coin your Vault lends.', click: true },
      { target: 'vault-term', title: 'Round length', body: 'Every loan from your Vault is due when the round ends.', click: true },
      { target: 'vault-price', title: 'Your margin', body: 'Your rate is the Project 0 rate plus your margin. Higher earns more per loan but may lend slower.' },
      { target: 'vault-markets', title: 'What you lend against', body: 'Pick what borrowers can put up, and how much of its value you’ll lend.' },
      { target: 'vault-create', title: 'Create it', body: 'Press Create Vault, then confirm.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'You can change these rules later, with notice to lenders.', until: (s, at) => myVaults(s).length > myVaults(at).length },
      { target: '.dialog-done', title: 'Created', body: 'Your Vault is ready. Close this to put money in.', click: true },
      { target: 'vault-add-btn', title: 'Put money in', body: 'A Vault lends what’s in it. Put some of your test money in.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'It earns while it waits, and lends at your rate when a borrower takes it.', until: (s, at) => vaultMoney(s) > vaultMoney(at) + 1e-9 },
      { target: '.dialog-done', title: 'It’s in', body: 'Close this, then bring in a borrower.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'In the real app borrowers find your Vault on their own. Here, bring one in from Test mode.', click: true },
      { target: 'kit-tab-market', title: 'Market', body: 'Open Market.', click: true },
      { target: '.kit', title: 'A borrower arrives', body: 'Press “Bring in a borrower” for your Vault, then confirm.', until: (s, at) => vaultLoans(s) > vaultLoans(at) },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Now open the Clock.', click: true },
      { target: '.kit', title: 'Look ahead to the round end', body: 'Tap the mark and watch your Vault through the round. Press Go and confirm: the borrower repays and a new round starts.', until: (s, at) => s.now > at.now },
      { target: 'kit-back', title: 'Round done', body: 'Close Test mode and see your Vault.', click: true },
      { title: 'That’s running a Vault', body: 'You set the rules, your Vault lent at your rate, and it was repaid. A Pool Vault works the same way, with other people’s money and a fee for you.' },
    ],
  },
  {
    id: 'keeper',
    tab: 'keeper',
    pro: true,
    name: 'Run a keeper job',
    blurb: 'Run one of the protocol’s jobs yourself and earn the fee.',
    steps: [
      { tab: 'keeper', target: 'keeper-auto', title: 'The automatic service', body: 'yDelta runs every job as soon as it’s due. Turn it off so jobs wait for you.', until: (s) => !s.keeperAuto },
      { target: 'kit-pill', title: 'Make something happen', body: 'Jobs come from prices moving and time passing. Open Test mode to move them.', click: true },
      { target: 'kit-tab-market', title: 'Market', body: 'Open Market.', click: true },
      { target: '.kit', title: 'Move the market', body: 'Drop SOL by 25%, or move time on an hour, then confirm. Either creates work.', until: (s) => keeperActions(s).length > 0 },
      { target: 'kit-back', title: 'Back to Keeper', body: 'A job is waiting. Open Keeper to see it.', click: true },
      { tab: 'keeper', target: 'keeper-run', title: 'Run a job', body: 'Each job says what it does and what it pays. Run one.', until: (s, at) => (s.youKeeper ?? 0) > (at.youKeeper ?? 0) || keeperActions(s).length < keeperActions(at).length },
      { title: 'That’s a keeper', body: 'Anyone can run these jobs. It keeps loans safe and lenders paid. Turn the service back on whenever you like.' },
    ],
  },
];

export const tourById = (id: string) => TOURS.find((t) => t.id === id);
