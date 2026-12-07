# yDelta design system

This file sets how yDelta looks, reads and moves. The tokens named here live in `app/globals.css` under `:root`; the app's rules are in the "Aave layer" at the end of that file. Use the tokens. Do not type a raw value that is not on a scale below.

**Source.** The app follows the design language of Aave's app (pro.aave.com), measured from the live site: neutral greys, cards without borders, 36px pill controls, Inter at two weights, and hierarchy made mostly with two text greys. We take how Aave thinks (spacing, contrast, hierarchy), not its content. yDelta keeps its own purple for the main button and its own top bar. The landing page keeps its own layout and shares the font and colours.

## 1. Principles

1. **Money first.** The figure the person came for is the biggest thing on the screen.
2. **One main action per view.** One purple button. Everything else is a grey pill.
3. **Say it once, plainly.** No title plus a subtitle that repeats it. Give the fact and let people try it.
4. **Rank with grey, not with weight.** Labels are grey, values are white. Size and the two greys do most of the work; weight only goes from 400 to 500.
5. **Calm.** Flat greys, no borders on cards, nothing glows.

## 2. Voice

- Short full sentences, with the exact financial term for each thing (see Terms). Never promise more than the protocol does: a lending return is an estimate, a withdrawal is a request.
- Direct and precise. Do not over-explain.
- Name actions with verbs: "Lend for the first time", "Repay", "Request withdrawal", "Withdraw to wallet".
- After an action, say what happened and the number: "Lent $1,000.00. Earning about 4.00% a year."
- Never "seamless", "unlock", "elevate". No exclamation marks. No em dashes. An empty value is an en dash: "–".
- Money in the asset's own format (`$1,000.00`, `40 SOL`); rates as `4.00% APR`; dates as `Mon 30 Nov`, with `09:00` where the time matters, in the visitor's own time zone. Repayment deadlines also give UTC: `Thu 10 Dec, 13:00 (12:00 UTC)`.

**Terms.** Use these words, in the app and on the landing page, in labels, help tips and sentences alike.

| Say | Not |
|---|---|
| asset | coin |
| collateral | what you put up |
| unused capital | waiting money |
| quoted rate (a borrower's quote) | price |
| Estimated lending APR (what lenders earn; it varies) | rate, fixed rate, "earn a year" |
| Fixed APR / Variable APR (a loan's rate) | fixed rate, rate that moves |
| Supplied (all a lender has in a Vault) | Lent out |
| Estimated monthly equivalent | a month, monthly payment |
| Maximum borrowing LTV, Liquidation LTV | max LTV, sold at, sale LTV |
| pricing spread (points over the reference rate) | margin |
| Request withdrawal, then Withdraw to wallet; states Queued, Ready to withdraw, Withdrawn | Take it out, take it back any time |
| maturity (round end) and grace deadline | due, one day late |
| early repayment fee | no charge for repaying early |
| Managed by you | Mine |
| Cards / Table | Boxes / Rows |

## 3. Colour

Surfaces step up in small grey steps; there are no borders on cards.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#100F0F` | Page |
| `--bg-card` / `--panel` | `#1A1919` | Cards, tables, segmented control tracks |
| `--bg-control` / `--raised` | `#1F1E1E` | Buttons, chips, inputs, choice tiles; the popup surface |
| `--bg-selected` / `--raised-2` | `#2A2828` | Selected segment, hover, controls inside a popup |
| `--bg-strong` | `#393737` | Hover on controls inside a popup |
| `--line` | white 6% | Dividers inside cards and tables |
| `--line-2` | white 12% | The rare visible outline |
| `--text` | `#FFFFFF` | Values, titles, anything you read first |
| `--text-2` | `#BCBBBB` | Secondary labels inside controls ("Group by:") |
| `--text-3` | `#8F8E8E` | Labels, descriptions, sub-values, column heads |
| `--text-4` | `#636161` | Disabled, decorative |
| `--accent` | `#A797FF` | The main button, selected outline, links, chart lines |
| `--accent-wash` | accent 14% | Selected tile fill, featured row |
| `--pos` | `#3DDC97` | Rates you earn or get, success |
| `--neg` | `#FF7272` | Loss, overdue, errors |
| `--warn` | `#F6B94B` | Due soon |

A popup sits on `--bg-control` with a 1px white 10% ring and a soft shadow (`0 6px 32px` black 35%). Controls inside it step up to `--bg-selected`.

## 4. Type

**Inter** for everything (bundled, `@fontsource-variable/inter`). A system mono only for wallet addresses. Figures that sit in columns use tabular numbers; text never does (Inter widens hyphens with it on).

**Weights: 400 and 500 only.** 500 for titles, values, buttons and names; 400 for labels and descriptions.

| Size | Weight | Colour | Use |
|---|---|---|---|
| 28 / 1.2 | 500 | text | Page title; the main figure in a summary |
| 24 / 1.2 | 500 | text (second word text-3) | Section title, stat values |
| 18 / 1.2 | 500 | text | Card title, a card's figure (rate) |
| 16 | 500 | text | Form step titles |
| 14 / 1.35 | 500 | text | Values, names, buttons, list items |
| 14 / 1.35 | 400 | text-3 | Labels, descriptions, sub-values |
| 12 / 1.35 | 400 | text-3 | Meta, hints, notes |
| 11 | 500, uppercase | text-3 | Column heads and group labels |

Body text is 14. Phone: page titles 24, everything else the same.

## 5. Spacing

A 4px grid: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 (tokens `--s-1` to `--s-24`).

| Between | Space |
|---|---|
| Icon and its label | 8 |
| Pills in a row | 8 |
| Title and the grey line under it | 8 to 12 |
| Value and its grey sub-value | 4 |
| Tiles in a grid | 8 |
| Form steps in a card | 32 |
| Card padding | 20 to 24 (16 on phone) |
| Page title to content | 24 |
| Fact rows | 12 above and below, a 6% line between |
| Table rows | 72 high |

## 6. Corners and sizes

- Cards, tables, tiles, inputs: 10. Small inner boxes: 8. Popups: 20.
- Every button, chip, segmented control and the wallet: full pill.
- Heights: buttons and chips 36 (32 for small chips), main summary button 44, popup Done 52, inputs 56, table rows 72.
- Icons: outline, 16 in buttons and lists, 20 in headers. Coin marks: 16 inline, 24 in tiles, 32 in table rows. Overlapping coin stacks step 16 for 24px coins.

## 7. Buttons and controls

| Kind | Look | Use |
|---|---|---|
| Primary | Purple pill, dark text, 500 | The one main action: Lend, Borrow, Confirm, Done |
| Secondary | `--bg-control` pill, white text, no border | Back, Cancel, row actions ("Lend" in a table) |
| Tertiary | Purple text and an arrow, no fill, never underlined | A next step: "See it in Dashboard →", "All markets" |
| Chip | `--bg-control` pill, 32 high | Quick values: +1d, −25%, +$1,000 |
| Segmented | `--bg-card` track, 2px inset, selected segment `--bg-selected` | Simple / Pro, filters |
| Choice tile | `--bg-control`, 10 corners, no border; selected: purple outline and wash | Picking a coin, a term, a rule |

Not allowed: gradients or glows on any control; underlined links; borders on cards; more than one primary in a view; square buttons; weights above 500.

States: hover steps the grey up one; press scales to 0.97; disabled 35% opacity; focus a 2px purple ring.

## 8. Layout

**App.** Top bar: logo and the Test mode pill on the left; Simple/Pro and the wallet (green dot, short address, balance) on the right; the app's tabs on their own bar underneath. Page head: title 28 with one grey line under it, stats on the right (grey label over a white value). Forms: steps in a card on the left, a sticky summary card on the right with the one main button. On phone everything is one column and the main action sits in a bar fixed to the bottom.

**Choice rows** fill the row in equal widths. On phone a row of three stays three across; a row of four goes two by two. Nothing is left alone on a row.

**Tables** (Aave's market table): 11px uppercase grey heads, 72px rows, a 32px coin, the name in white over its detail in grey, numbers in white over their dollar value in grey, the row action as a grey pill on the right.

**Positions are tables, never stacks of cards.** What you lent and what you owe (Dashboard) are rows in one card: the asset and amount over the Vault, the rate over its Fixed or Variable badge, the maturity over "in N days", the status, and the actions as grey pills (View details, then Repay or Request withdrawal). Extra steps (requesting a withdrawal) open inside the row. On phone each row shows the asset on top, its columns below, each with its small uppercase label, and its actions in a row under them.

**Stat tiles** (top of a Dashboard view): a card at least 112px tall, the grey label with its icon, then the figure at 24/500, then an optional grey line.

**Landing.** Centred hero with the drawing below the words, each section about one screen, tags in the left margin, big medium-weight titles. The hero grid's squares are sized so both vertical guide lines fall on grid lines. Footer: logo and link columns sit right above the big outlined yDelta, nearly touching its top; the copyright row sits at the very bottom of the page, over the faded lower part of the wordmark. On hover the wordmark only fills with a very faint grey; nothing moves.

## 9. Modals

Both kinds close on X, a click outside or Esc, and never on their own.

**Confirm popup.** Ask: the action's drawing at rest, the action as a title, the figure large, the facts as label and value rows, then Cancel and the action (primary, with the amount). Done: the drawing plays once and the check appears; then, centred, what happened ("Lent"), the amount large, one grey line, the facts in one card, a full-width Done and one tertiary link onward.

**Test mode modal.** Grows out of the Test mode pill and shrinks back into it. Opens on every page load. Overview: the test date and time with −1w, −1d, +1d, +1w; a one-line wallet; anything urgent; walkthroughs with a Simple / Pro switch (opens on the app's mode); prices. Every change asks first, then says what changed, in the same modal.

## 10. Illustrations

One line style: 1 to 1.5px strokes, rounded joins, no sharp corners, flat dark fills, one accent at most. No glows, gradient fills or shadows.

**Dramatic**, only in the landing hero and the closing call to action: large canvas scenes of orbits, rounds and Vaults, slow and continuous, may react to the pointer.

**Quiet**, everywhere else: a single object for the idea, small, mostly grey lines with one accent detail. In the app nothing moves continuously. Action drawings (`components/action-art.tsx`) play once after confirming: lend, a coin drops into the Vault; borrow, a coin comes out and a lock closes; repay, the coin goes in and the lock opens; take out, the coin goes to the wallet; fix rate, a wavy line straightens; new Vault, the Vault draws itself. Then the green check.

Charts follow Aave: a single thin purple line, a dot on the latest value, a dotted grey reference line labelled in 9 to 12px grey.

## 11. Motion

Easing `--ease`. 120ms press, 160ms hover, 220 to 300ms panels, about 400ms the Test mode modal, up to 1.1s an action drawing. Transform and opacity only. `prefers-reduced-motion` stops movement and shows end states.

## 12. Before shipping a screen

- Is the most important figure the biggest thing, and white?
- Is everything that is a label grey, and every value white?
- One primary button?
- Weights only 400 and 500? Sizes, gaps and corners on the scales above?
- Equal widths in every row of choices, nothing alone on a row?
- Could any sentence be shorter?
- Holds at 390px wide? Screenshots on desktop and phone, and every walkthrough passes.

## 13. Screens that follow the live protocol

These follow the protocol repository (yDelta-main) and the original UI (yDelta-UI-main). When they disagree with this simulation, the live code wins.

- **Lend, "Select credit vault".** Each tile is one Credit Vault: its rate, its end date, and the total in it. The selected Vault's details sit in one card right under the tiles: round, what lenders earn, what borrowers pay, how much is lent out and free, what it lends against, max LTV and sale LTV (one pair per Vault, as in the program), where waiting money earns, the curator and fee, and when money taken out is paid.
- **Borrow, "Credit vaults".** Under the repay dates, the offer book for the chosen date: every Vault whose round ends then, with what it has free, its rate and max LTV, and how much of your amount it lends. The amount fills from the cheapest first and splits across Vaults when one can't lend it all; every part is due on the same date, as in the program's matching. Vaults left out say why.
- **Curate** (Pro). Create a Pool Vault for other lenders or a Private Vault for your own money. The curator fee is chosen once, at creation, and is at most 20%. A change to the pricing spread or LTVs is proposed, then takes effect from the next round that starts at least 72 hours later; open loans keep theirs. There is no pause (that belongs to the protocol admin), and waiting money always sits in Project 0. A Pool Vault shows its lenders and the fee to collect.
- **Fix my rate** is for borrowers only: it turns a variable Project 0 loan into a fixed loan from Credit Vaults (ConvertP2PoolToFixed), all or nothing, with the collateral moving across. The protocol has no one-step way to move variable lending into a Vault, so the app does not offer one.
- **Repay.** Repaying before maturity adds an early repayment fee (demo rule: half the interest left to maturity, paid to lenders). The Repay popup shows principal, accrued interest, the fee and the total.
- **Request withdrawal.** The most you can request is the exit value (principal only), shown next to the position value. A request is Queued, then Ready to withdraw, then Withdrawn once you Withdraw to wallet.
- **Dashboard breakdown.** Clicking a position or an activity opens a drawer from the right: the figure, the facts, the one action (Repay, Fix my rate), the Credit Vault's details for lending, and that position's history.
- **No Keeper tab.** Keeper jobs are permissionless and run on their own in the test.

## 14. Help tips

- Every form step, summary and fact row, table column, Dashboard stat and Test mode section has a small **?**. Hover to read it; click or tap to keep it open; Esc or a click elsewhere closes it.
- A tip is one or two plain sentences: what it is, and why or what to do next. Where the app's word differs from the docs, the tip names the docs term once in brackets, e.g. "round end (maturity)".
- The text lives in `lib/hints.ts`, keyed by name, written from the product docs. "Read more" opens the matching docs section; set `DOCS_URL` and the section paths in `lib/docs.ts` to turn it on.
- **Curate** shows your Vaults as boxes or rows (the switch is remembered). A Vault's money, fee, lenders and rules open in a drawer, as positions do on the Dashboard.

## 15. Show cause and effect

- The amount for Lend and Borrow sits at the top of the summary card: typed large, or picked with a slider that runs from 0 to the most this action can take right now (`AmountSlider`).
- Choosing a length on Lend folds the Vaults shut and opens them again under the tiles, each row fading in from the top (`.reveal`).
- A changed figure in a summary row counts to its new value and the row glows briefly (`Line`, `Roll`). Let this carry the explanation; don't add words for it.
- Long lists of choices stay in view: Borrow's pay-back dates are one row of chips, and the Credit vaults behind the date fold to one line.
- Dashboard is always the last tab.
- Under reduced motion, all of this switches off.

## 16. Lists, offers and test tips

- **Table or cards.** Every list of positions or Vaults has the same switch at its right (`LayoutToggle`, `useLayout`): Dashboard borrowing, lending and activity, All Vaults and Curate. Each list remembers its own choice. A box (`Box`) shows what it is, one figure, up to four facts, and its actions; clicking it opens the same breakdown as the row.
- **All Vaults** filters to All or Managed by you, and by asset, term and Pool or Private.
- **Borrowing past what the Vaults hold** follows the live program's three outcomes for the rest: borrow it now on Project 0 at a variable rate (the default), post an offer (a rate cap with a − / + stepper, a live odds line, and an end), or take only what the Vaults have. Offers sit in Borrowing with Edit and Cancel.
- **Test tips** sit bottom left, above the phone's button bar, and stay until closed. Only the newest is open; on a phone all start folded to one line. They offer the quickest next test step: speed up time (a slider that previews every screen live, and moves the test there on release), move a price, top up the wallet, jump to a due date or repay, pick a Vault or date with room, or lend into the Vault that fills your offer. Each shows once on its own, again when you open its position, and never during a walkthrough.
