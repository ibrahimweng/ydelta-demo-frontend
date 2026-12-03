# yDelta: test app

A landing page and a test version of the yDelta app. Visitors lend, borrow and switch a loan to a fixed rate with a test wallet, then skip ahead to the due date to see what happens. No wallet to connect and no real money.

- `/`: the landing page.
- `/app`: the app. Lend, Borrow and Your money on one screen. The only popup is the confirmation before each action.

## Run it on your computer

You need Node.js 18.17 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## Put it on Vercel

1. Push this folder to a new GitHub repository.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Leave every setting as it is. Vercel recognises Next.js. No environment variables are needed.
4. Click **Deploy**.

## How it works

The figures come from yDelta's own protocol rules, not from made-up numbers. `lib/sim` is the simulation engine from the yDelta UI repository, copied as it is apart from two small changes:

- `lib/sim/seed.ts` adds a test wallet called `you`, with $10,000 USDC, 40 SOL, 0.05 BTC and 20 JitoSOL, and a $2,500 variable-rate Project 0 loan to switch to fixed.
- `lib/sim/engine.ts` leaves your loans for you to repay. Before, the engine repaid every sample borrower's loan automatically at the due date.

The engine prices each Vault at the Project 0 rate plus a margin that rises as more of the Vault is lent. Every loan in a Vault's round is due on the same date, there is one extra day to repay, and then what was put up is sold.

Each visitor's test is saved in their own browser. **Start over** on Your money resets it.

## Files

| Path | What it is |
| --- | --- |
| `app/page.tsx` | The landing page |
| `app/app/page.tsx` | The app page |
| `components/app-home.tsx` | Top bar, tabs and test wallet |
| `components/lend.tsx` | Lend: coin, length, amount, and what you get |
| `components/borrow.tsx` | Borrow, and Fix my rate |
| `components/money.tsx` | Your money: loans, deposits, skip ahead, history |
| `components/ui.tsx` | Coins, amount boxes, the confirmation popup, messages |
| `components/store.tsx` | The test's state, saved in the browser |
| `lib/views.ts` | Turns the engine's state into what each screen shows |
| `lib/format.ts` | Money, rates and dates in plain form |
| `lib/sim/` | The yDelta simulation engine |
| `app/globals.css` | All styling, in yDelta's dark colours |
