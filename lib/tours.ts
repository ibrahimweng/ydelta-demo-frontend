/**
 * The guided first runs. Each points at one real control at a time and waits
 * for you to use it: a step moves on when you press what it points at, when
 * the thing it asked for has happened, or when you press Next.
 */
import type { State } from './sim/types.ts';
import type { Tab } from './tabs';
import { deposits, myLoans, myVaults } from './views';

/** The clock was moved on in Test mode. It runs on real time too, so `now` alone can't tell. */
const movedOn = (s: State, at: State) => (s.ahead ?? 0) > (at.ahead ?? 0);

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
  /** Skipped when what it points at is not on the page (the step cards of Simple mode, in Pro). */
  optional?: boolean;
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
      { tab: 'lend', target: 'lend-coin', title: 'Pick what to lend', body: 'This is the asset you lend. Start with USDC, a dollar stablecoin.', click: true },
      { target: 'lend-next', title: 'Continue', body: 'Each step is its own card. Press Continue for the next one.', click: true, optional: true },
      { target: 'lend-term', title: 'Pick how long', body: 'Each Vault lends in terms that end at a set maturity. Your money can be lent out until then.', click: true },
      { target: 'lend-next', title: 'Continue', body: 'The Vault is picked. Press Continue.', click: true, optional: true },
      { target: 'lend-amount', title: 'Choose an amount', body: '$1,000 of your test money is filled in. Change it if you like, then press Next.' },
      { target: 'lend-next', title: 'Continue', body: 'Press Continue to check it over.', click: true, optional: true },
      { target: 'lend-summary', title: 'What you get', body: 'The estimated lending APR, roughly what it earns by maturity, and when a withdrawal would be available.' },
      { target: 'lend-go', title: 'Lend it', body: 'Press Lend. Nothing is sent until you confirm.', click: true },
      { target: '.dialog', title: 'Check, then confirm', body: 'This is the only popup in the app. Read it over, then confirm.', until: (s, at) => lentTotal(s) > lentTotal(at) + 1e-6 },
      { target: '.dialog-done', title: 'Done', body: 'Press “See it in Dashboard” to watch it work.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'The test clock lives in Test mode, at the top of every page. Open it.', click: true },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Open the Clock.', click: true },
      { target: '.kit', title: 'Look ahead', body: 'Drag the date, or tap a marked one, and watch your money change. Press Go, then confirm.', until: movedOn },
      { target: 'kit-back', title: 'What changed', body: 'Test mode tells you what happened to your money. Close it to see for yourself.', click: true },
      { tab: 'money', title: 'That’s lending', body: 'Your money earned while it was lent, and it stays invested term after term. Request a withdrawal from the Dashboard at any time.' },
    ],
  },
  {
    id: 'borrow',
    tab: 'borrow',
    name: 'Borrow for the first time',
    blurb: 'Borrow $2,000 against SOL, then skip to maturity and repay.',
    steps: [
      { tab: 'borrow', target: 'borrow-coin', title: 'What to borrow', body: 'Pick the asset you want. USDC is a dollar stablecoin.', click: true },
      { target: 'borrow-amount', title: 'How much', body: '$2,000 is filled in. The smallest loan is $1,000. Press Next.' },
      { target: 'borrow-next', title: 'Continue', body: 'Each step is its own card. Press Continue for the next one.', click: true, optional: true },
      { target: 'borrow-collateral', title: 'Collateral', body: 'You lock an asset you own as collateral until you repay. Half its value is a comfortable start: if the loan reaches its Liquidation LTV, some of it is sold.' },
      { target: 'borrow-next', title: 'Continue', body: 'Collateral is set. Press Continue.', click: true, optional: true },
      { target: 'borrow-dates', title: 'When you’ll repay', body: 'Each date is a Vault’s maturity. Pick one. Your APR is fixed for this loan term.', click: true },
      { target: 'borrow-next', title: 'Continue', body: 'Press Continue to check it over.', click: true, optional: true },
      { target: 'borrow-summary', title: 'What it costs', body: 'What you receive now, what you repay and by when, and the price at which the loan reaches its Liquidation LTV.' },
      { target: 'borrow-go', title: 'Borrow it', body: 'Press Borrow, then confirm.', click: true },
      { target: '.dialog', title: 'Check, then confirm', body: 'Repay by maturity. After the grace deadline, 24 hours later, enough collateral is sold to repay the loan.', until: (s, at) => myLoans(s).length > myLoans(at).length },
      { target: '.dialog-done', title: 'Done', body: 'Press “See it in Dashboard” to watch it work.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'The test clock lives in Test mode, at the top of every page. Open it.', click: true },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Open the Clock.', click: true },
      { target: '.kit', title: 'Go to maturity', body: 'Tap the “Loan due” mark, press Go, then confirm.', until: movedOn },
      { target: 'kit-back', title: 'Your loan is at maturity', body: 'Test mode says what you owe. Go and repay it.', click: true },
      { tab: 'money', target: 'loan-repay', title: 'Repay it', body: 'Repay, and your collateral comes back to your wallet.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'The loan closes. At maturity there is no early repayment fee.', until: (s, at) => myLoans(s).length < myLoans(at).length },
      { title: 'That’s borrowing', body: 'You borrowed at an APR that never moved, repaid on time, and got all your collateral back.' },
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
      { tab: 'vaults', target: 'vaults-table', title: 'Every Vault', body: 'One row per Vault: the asset it lends, its term, and where its unused capital earns.' },
      { target: 'vaults-rates', title: 'Two rates', body: 'Lenders get the Estimated lending APR. New loans pay the New-loan APR, a little more: the difference is the protocol’s fee.' },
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
    steps: [
      { tab: 'mine', target: 'vault-kind', title: 'Whose money', body: '“Just mine” lends only your money. “Open to other lenders” makes you a curator who earns a fee. Pick one.', click: true },
      { target: 'vault-coin', title: 'Asset', body: 'Pick the asset your Vault lends.', click: true },
      { target: 'vault-term', title: 'Term', body: 'Every loan from your Vault is due at maturity, when the term ends.', click: true },
      { target: 'vault-price', title: 'Your pricing spread', body: 'New loans pay the Project 0 rate plus your pricing spread, which rises with utilization. A higher spread earns more per loan but may lend slower.' },
      { target: 'vault-markets', title: 'What you lend against', body: 'Pick the collateral borrowers can post, with its Maximum borrowing LTV and Liquidation LTV.' },
      { target: 'vault-create', title: 'Create it', body: 'Press Create Vault, then confirm.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'You can change the pricing spread and LTVs later. A change takes effect from the next round at least 72 hours away.', until: (s, at) => myVaults(s).length > myVaults(at).length },
      { target: '.dialog-done', title: 'Created', body: 'Your Vault is ready. Close this to put money in.', click: true },
      { target: 'vault-open', title: 'Open your Vault', body: 'Each Vault opens in its own panel. Open the one you made.', click: true },
      { target: 'vault-add-btn', title: 'Put money in', body: 'A Vault lends what’s in it. Put some of your test money in.', click: true },
      { target: '.dialog', title: 'Confirm', body: 'Unused capital earns the idle APR until a borrower takes it, then lends at your rate.', until: (s, at) => vaultMoney(s) > vaultMoney(at) + 1e-9 },
      { target: '.dialog-done', title: 'It’s in', body: 'Close this.', click: true },
      { target: 'vault-drawer-close', title: 'Close the panel', body: 'Then bring in a borrower.', click: true },
      { target: 'kit-pill', title: 'Open Test mode', body: 'In the real app borrowers find your Vault on their own. Here, bring one in from Test mode.', click: true },
      { target: 'kit-tab-market', title: 'Market', body: 'Open Market.', click: true },
      { target: '.kit', title: 'A borrower arrives', body: 'Press “Bring in a borrower” for your Vault, then confirm.', until: (s, at) => vaultLoans(s) > vaultLoans(at) },
      { target: 'kit-tab-clock', title: 'The test clock', body: 'Now open the Clock.', click: true },
      { target: '.kit', title: 'Look ahead to maturity', body: 'Tap the mark and watch your Vault through the round. Press Go and confirm: the borrower repays and a new round starts.', until: movedOn },
      { target: 'kit-back', title: 'Round done', body: 'Close Test mode and see your Vault.', click: true },
      { title: 'That’s running a Vault', body: 'You set the rules, your Vault lent at your rate, and it was repaid. A Pool Vault works the same way, with other people’s money and a fee for you.' },
    ],
  },
];

export const tourById = (id: string) => TOURS.find((t) => t.id === id);
