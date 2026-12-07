# yDelta: test app

A landing page and a test version of the yDelta app. Visitors lend, borrow and switch a loan to a fixed rate with a test wallet, then skip ahead to the due date to see what happens. No wallet to connect and no real money.

- `/`: the landing page.
- `/app`: the app. **Simple** has Lend, Borrow and Dashboard. **Pro** adds All Vaults and Curate (create and run your own Vault, or a Pool Vault for other lenders). Test mode, next to the logo, moves prices, rates and time.

Clicking a position on the Dashboard opens its breakdown. Every tab offers a short guided walkthrough the first time it is opened; **?** in the top bar replays any of them. The app runs on real time, in the visitor's own time zone: it opens on today, and every action is stamped with the moment it is made. A saved test catches up when you come back, and starts fresh after 30 days away. The **test clock** in Test mode lets you drag forward and watch every figure roll to that day before you commit with **Go**. While it is ahead, a bar under the header says so and takes you back to real time, undoing anything done while ahead. Each confirmation shows a line drawing of what is about to happen, and the wallet shows what each action used and what is left.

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
- `lib/sim/engine.ts` leaves your loans for you to repay (before, it repaid every sample borrower's loan at the due date), and adds `createVault` and `takeFrom`, so you can make your own Vault and have a sample borrower take a loan from it. Sample lenders and a sample borrower (`lena`, `sade`, `gus`) have wallets for this.

The engine prices each Vault at the Project 0 rate plus a margin that rises as more of the Vault is lent. Every loan in a Vault's round is due on the same date, there is one extra day to repay, and then what was put up is sold.

Each visitor's test is saved in their own browser. **Start over** on the Dashboard resets it.

Icons are from Beetle Glyphs (core set, ISC licence: `LICENSE-glyphs-core.txt`), rendered by the library's own engine into `lib/glyphs.ts`.

## Files

| Path | What it is |
| --- | --- |
| `app/page.tsx` | The landing page |
| `app/app/page.tsx` | The app page |
| `components/app-home.tsx` | Top bar, tabs and test wallet |
| `components/lend.tsx` | Lend: coin, length, amount, and what you get |
| `components/borrow.tsx` | Borrow, and Fix my rate |
| `components/money.tsx` | Dashboard: All (what needs you, collateral, lending, money on its way, activity), Borrowing, Lending, Activity. Plain words in Simple, market terms in Pro |
| `components/roll.tsx` | Rolling digits for numbers that move with the clock |
| `components/pro-explorer.tsx` | Landing page: the Pro roles, with the chosen one's detail beside the list |
| `components/time.tsx` | The test clock: drag or step a day to look ahead, live figures, Go to move; the test-time bar |
| `components/vaults.tsx` | Pro: All Vaults |
| `components/my-vaults.tsx` | Pro: create and run your own Vault |
| `components/moves.tsx` | Pro: move prices, rates and time |
| `components/tour.tsx`, `lib/tours.ts` | The guided walkthroughs |
| `components/art.tsx` | The line drawings in the confirmations |
| `components/glyph.tsx`, `lib/glyphs.ts` | Beetle Glyphs icons |
| `components/ui.tsx` | Coins, amount boxes, the confirmation popup, messages |
| `components/store.tsx` | The test's state, saved in the browser |
| `lib/views.ts` | Turns the engine's state into what each screen shows |
| `lib/format.ts` | Money, rates and dates in plain form |
| `lib/sim/` | The yDelta simulation engine |
| `app/globals.css` | All styling, in yDelta's dark colours |

## Landing page design system

The landing page (`app/page.tsx`) shares the app's colours and body text, and adds its own heading scale. The sizes and gaps are named in `app/globals.css` under "Landing type scale". Change them there, not in each section.

| Name | Size | Used for |
| --- | --- | --- |
| `--l-h1` | 52 to 100px, medium weight | The hero line and the closing call to action |
| `--l-h2` | 38 to 64px, medium weight | Each section's title |
| `--l-h3` | 22 to 28px, medium weight | Titles inside a section, such as cards and columns |
| `--l-gap-sub` | 18px | From a title to the line under it |
| `--l-gap-body` | 56px (36px on phones) | From a section's heading to its content |

Body text keeps its sizes: 15 to 17px, regular weight.

Layout rules:

- Two thin guide lines run down the page at the content's edges, from the top to the footer. No lines run across between sections. Sections change by a flat shift in shade.
- Each section has its own screen-sized space. Content that changes inside a section (the app demo, the Pro roles, the What to know cards) sits in a fixed space, so nothing below it moves.
- On wide screens, the section tags sit in the right margin and read top to bottom. They stick and stack as you scroll, and clicking one jumps to its section (`components/section-rail.tsx`). On smaller screens each tag sits above its title.
- Flat colours only, with no gradients behind content.
