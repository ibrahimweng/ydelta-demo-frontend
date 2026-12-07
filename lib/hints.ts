import type { DocSection } from './docs';

/**
 * The ? tips, by key. Written from the product docs; the docs term is named once where the app's word differs.
 * `label` names the field the tip explains; the ? button is read out as "About {label}".
 */
export const HINTS: Record<string, { text: string; doc: DocSection; label?: string }> = {
  // Lend
  'lend-coin': { label: 'Asset to lend', doc: 'glossary', text: 'Pick the asset you want to lend. Borrowers repay you in this same asset, called the loan asset.' },
  'lend-vault': { label: 'Credit Vaults', doc: 'vaults', text: 'Each Credit Vault lends for terms of one fixed length, and every loan in it is due at maturity. If you join partway through a term, fewer days are left until maturity.' },
  'lend-amount': { label: 'Amount to lend', doc: 'lenders', text: 'How much to supply. It buys shares of the Vault and stays invested across terms until you request a withdrawal.' },
  'lend-rate': { label: 'Estimated lending APR', doc: 'lenders', text: 'An estimate, not a promise. It varies with utilization, the interest loans pay, the yield on unused capital (idle yield) and fees.' },
  'lend-earned': { label: 'Estimated earnings', doc: 'lenders', text: 'What you would earn by maturity at today\'s Estimated lending APR. Your deposit then stays invested for the next term until you request a withdrawal.' },
  'lend-takeout': { label: 'Withdrawals', doc: 'lenders', text: 'Request a withdrawal at any time. Requests join the exit queue and are paid oldest first, as loans are repaid or recovered and as liquidity frees up. A paid request shows as Ready to withdraw, and you then Withdraw to wallet.' },

  // Vault details card
  'vd-total': { label: 'Total supplied', doc: 'lenders', text: 'All that lenders have supplied to this Vault, both in loans and unused. The docs call it Vault principal.' },
  'vd-round': { label: 'Maturity', doc: 'vaults', text: 'Every loan from this Vault is due at maturity, the end of its term. New loans stop a day before it, and the next term starts at once.' },
  'vd-lenders': { label: 'Estimated lending APR', doc: 'rates', text: 'An estimate of what lenders earn now, after the curator fee. It varies with utilization, the interest loans pay, the yield on unused capital (idle yield) and fees.' },
  'vd-borrowers': { label: 'New-loan APR', doc: 'rates', text: 'The Fixed APR a new loan is quoted today: the lenders\' rate plus a protocol fee (protocol spread). Quotes climb as the Vault fills, and each loan keeps its APR until maturity.' },
  'vd-lent': { label: 'Utilization', doc: 'lenders', text: 'The share of the Vault lent to borrowers now (utilization), and what is still free to lend. Unused capital earns the idle venue\'s rate until a borrower takes it.' },
  'vd-against': { label: 'Accepted collateral', doc: 'vaults', text: 'The assets borrowers can post as collateral to borrow from this Vault, and how many loans are open now. Each loan has its own collateral.' },
  'vd-ltv': { label: 'Maximum borrowing LTV', doc: 'liquidation', text: 'The most a borrower can take, as debt divided by collateral value (loan-to-value). New loans must stay within it.' },
  'vd-liq': { label: 'Liquidation LTV', doc: 'liquidation', text: 'Debt divided by collateral value at which a keeper can sell collateral. It is not how far the asset price must fall. Only enough is sold to bring the loan back to its Maximum borrowing LTV, plus a 2% keeper fee and a 0.5% resolution fee.' },
  'vd-waiting': { label: 'Idle venue', doc: 'vaults', text: 'Money not lent yet (unused capital) sits in this idle venue and earns its changing rate, until a borrower takes it or a lender leaves.' },
  'vd-fee': { label: 'Curator fee', doc: 'rates', text: 'The curator keeps this share of the interest borrowers pay, and nothing from unused capital. It is set when the Vault is made and never changes.' },
  'vd-takeout': { label: 'Withdrawals', doc: 'lenders', text: 'Requests join the exit queue and are paid oldest first, as loans are repaid or recovered and as liquidity frees up. The date is an estimate. A paid request shows as Ready to withdraw, and you then Withdraw to wallet.' },

  // Borrow
  'borrow-coin': { label: 'Asset to borrow', doc: 'borrowing', text: 'Pick the asset you want to borrow. You repay in the same asset, with interest at a Fixed APR.' },
  'borrow-amount': { label: 'Amount to borrow', doc: 'borrowing', text: 'How much to borrow (principal). The slider goes up to the most the selected quote lends against your collateral, set by its Maximum borrowing LTV.' },
  'borrow-collateral': { label: 'Collateral', doc: 'borrowing', text: 'Pick the asset you post as collateral to back the loan. It keeps earning while it is held, and you get it back when you repay.' },
  'borrow-date': { label: 'Maturity dates', doc: 'borrowing', text: 'Each date is a Vault\'s maturity, and the whole loan is due then. The quoted APR is fixed until that date. A renewal gets a new quote.' },
  'borrow-vaults': { label: 'Credit Vaults for this date', doc: 'borrowing', text: 'The Vaults that lend to you for this date. The cheapest is used first, and each Vault\'s quote rises as you take more, so the amount is split to keep your APR low.' },
  'borrow-rest': { label: 'The rest of the loan', doc: 'borrowing', text: 'The Vaults for this date can lend only part of it. The rest can come from Project 0 at a Variable APR (the default in the protocol), wait as an offer for Vaults to fill, or be left out.' },
  'b-offer-rate': { label: 'Offer rate cap', doc: 'borrowing', text: 'Your offer (a resting bid) fills only from Vaults quoting at or below this rate, and you pay this rate. A higher rate fills sooner.' },
  'b-offer-ends': { label: 'Offer end', doc: 'borrowing', text: 'When the offer stops waiting. Whatever has not filled by then is cancelled, and the collateral it locks goes back to your wallet.' },
  'b-rate': { label: 'Fixed APR', doc: 'rates', text: 'Your APR stays the same until maturity, whatever happens to rates elsewhere. It is simple interest with no compounding. A renewal gets a new quote.' },
  'b-fee': { label: 'Origination fee', doc: 'rates', text: 'A one-time fee taken when the loan starts. You receive the principal less this fee, and you owe the full principal.' },
  'b-repay': { label: 'Maturity and grace deadline', doc: 'borrowing', text: 'Principal and interest are due at maturity. The grace deadline is 24 hours later. If the loan is not repaid by then, a keeper sells only enough collateral to repay what is owed, plus fees, and the rest comes back to you.' },
  'b-locked': { label: 'Locked collateral', doc: 'borrowing', text: 'Your collateral stays tied to this loan until you repay. You can add more at any time, and take some back if the loan stays within its Maximum borrowing LTV.' },
  'b-sale': { label: 'Liquidation LTV', doc: 'liquidation', text: 'Debt divided by collateral value, not how far the price must fall. If the loan reaches it, a keeper sells only enough collateral to bring the loan back to its Maximum borrowing LTV, plus a 2% keeper fee and a 0.5% resolution fee.' },
  'vs-free': { label: 'Available liquidity', doc: 'lenders', text: 'Unused capital this Vault can lend to you now, after withdrawals already queued.' },
  'vs-rate': { label: 'Vault quoted rate', doc: 'rates', text: 'The Fixed APR this Vault quotes for your part, until maturity. It is the average over the part you take, because a Vault\'s quote rises as it fills.' },
  'vs-maxltv': { label: 'Maximum borrowing LTV', doc: 'liquidation', text: 'The most this Vault lends, as debt divided by your collateral\'s value. A lower figure means you need more collateral.' },
  'vs-take': { label: 'Amount from this Vault', doc: 'borrowing', text: 'How much of your loan comes from this Vault. Each part becomes its own loan, with its own rate and its own collateral.' },
  'fix-rate': { label: 'Fix my rate', doc: 'borrowing', text: 'Your Project 0 loan has a Variable APR, which can change. Fix my rate moves it to Credit Vaults at a Fixed APR until maturity, in one step, without repaying it first.' },
  'fix-fee': { label: 'Origination fee', doc: 'rates', text: 'The new loan\'s one-time fee. It is added to the principal, so the new principal is your Project 0 debt plus this fee.' },

  // Curate
  'c-kind': { label: 'Pool and Private Vaults', doc: 'vaults', text: 'A Private Vault lends only your capital, under your own rules. A Pool Vault takes capital from other lenders, and you earn a curator fee on its loan interest.' },
  'c-fee': { label: 'Curator fee', doc: 'rates', text: 'Your share of the loan interest this Vault earns. It is at most 20%, and it can never change after the Vault is created.' },
  'c-waiting': { label: 'Asset and idle venue', doc: 'vaults', text: 'The asset this Vault lends, and where its unused capital earns until it is lent (idle venue). Native is Project 0\'s own pool; Kamino and JupLend are live integrations through Project 0. Neither can change later.' },
  'c-term': { label: 'Term', doc: 'vaults', text: 'Every loan is due at the round end (maturity). The term can never change after the Vault is created. Shorter rounds let lenders leave sooner.' },
  'c-margin': { label: 'Pricing spread', doc: 'rates', text: 'Points your Vault adds over the reference rate, the idle venue\'s lending rate. The spread rises with utilization, and each loan\'s rate is fixed when it opens. A higher spread pays lenders more but may draw fewer borrowers.' },
  'c-ltv': { label: 'Collateral and LTVs', doc: 'liquidation', text: 'Choose the collateral borrowers can use, the Maximum borrowing LTV, and the Liquidation LTV at which part of the collateral is liquidated. The Liquidation LTV is at least 2 points higher.' },
  'c-rules': { label: 'Rule changes', doc: 'vaults', text: 'Propose a new pricing spread or LTVs. A change takes effect from the next round that starts at least 72 hours later, so lenders can request a withdrawal first. Open loans keep their terms.' },
  'c-pending': { label: 'Proposed change', doc: 'vaults', text: 'Published to lenders now, and in effect from the round shown. Until then the current rules apply, and you can withdraw the proposal.' },
  'c-lenders': { label: 'Lenders', doc: 'lenders', text: 'Everyone with capital in this Vault and how much each holds. Each lender owns shares and can request a withdrawal through the exit queue.' },
  'c-collect': { label: 'Collecting the curator fee', doc: 'rates', text: 'Moves the curator fee you have earned to your wallet. It comes only from loan interest borrowers have paid.' },

  // All Vaults, and a Vault's rates wherever they show
  'av-lenders': { label: 'Estimated lending APR', doc: 'rates', text: 'What lenders earn now, after the curator fee: loan interest blended with what unused capital earns. An estimate that varies. An empty Vault has none yet.' },
  'av-borrowers': { label: 'New-loan APR', doc: 'rates', text: 'The quoted rate a new borrower pays now: the reference rate, plus the pricing spread at today\'s utilization, plus the protocol spread. It is fixed when a loan opens.' },
  'av-lent': { label: 'Utilization', doc: 'lenders', text: 'The share of the Vault\'s capital lent to borrowers now. The rest is unused capital: it earns the idle APR, and borrowers can take it.' },
  'av-in': { label: 'Total supplied', doc: 'lenders', text: 'All the capital lenders have supplied to this Vault, lent and unused. The docs call it Vault principal.' },
  'av-round': { label: 'Maturity', doc: 'vaults', text: 'When the current round ends (maturity) and all its loans are due. The next round starts at once.' },
  'av-idle': { label: 'Idle APR', doc: 'vaults', text: 'What unused capital earns now at the idle venue. Native is Project 0\'s own pool; Kamino and JupLend are live integrations through Project 0. Parked capital is held as cash and earns nothing.' },
  'av-gross': { label: 'Gross loan APR', doc: 'rates', text: 'What a new loan pays lenders before the curator fee: the reference rate plus the pricing spread at today\'s utilization. A loan quote, not what lenders earn.' },
  'av-liquidity': { label: 'Available liquidity', doc: 'lenders', text: 'Unused capital a borrower can take now, after withdrawals already queued. With none, the Vault still takes deposits.' },
  'av-ltv': { label: 'Maximum borrowing LTV and Liquidation LTV', doc: 'liquidation', text: 'Borrowers get at most the first share of their collateral\'s value. If a loan reaches the Liquidation LTV, part of the collateral is liquidated to repay the Vault.' },
  'av-fee': { label: 'Curator fee', doc: 'rates', text: 'The curator\'s share of loan interest. It is set when the Vault is created and never changes. Unused capital pays no fee.' },

  // Dashboard
  'd-total': { label: 'Total value', doc: 'summary', text: 'Everything you hold here, counted once: your wallet, supplied positions, withdrawal balances and collateral (yDelta loans, offers and Project 0). All debt, yDelta and Project 0, is subtracted. At today\'s prices.' },
  'd-wallet': { label: 'Wallet', doc: 'summary', text: 'Assets in your wallet that are not supplied or posted as collateral. You can lend them, post them as collateral, or use them to repay.' },
  'd-lent': { label: 'Supplied', doc: 'lenders', text: 'Your supplied positions at position value, plus anything ready to withdraw. Part is in loans and part is unused capital, which earns the idle APR.' },
  'd-owe': { label: 'What you owe', doc: 'borrowing', text: 'Principal plus interest so far on all your loans, yDelta and Project 0. Repaying before maturity adds an early repayment fee.' },
  'd-locked': { label: 'Collateral', doc: 'borrowing', text: 'The collateral behind your loans and offers, on yDelta and on Project 0. It comes back to you when you repay.' },
  'd-month': { label: 'Estimated monthly equivalent', doc: 'lenders', text: 'What your supplied positions earn minus what your loans cost, for one month at today\'s rates. An estimate, not a payment: lending APRs change.' },
  'd-month-lend': { label: 'Estimated monthly equivalent', doc: 'lenders', text: 'One month of interest at today\'s Estimated lending APR. An estimate, not a payment: the APR changes with utilization, loan income, idle yield and fees.' },
  'd-net-apr': { label: 'Net APR', doc: 'rates', text: 'Yearly interest earned minus yearly interest paid, divided by your net equity. A simple rate at today\'s APRs, with no compounding.' },
  'd-early': { label: 'Early repayment fee', doc: 'rates', text: 'Repaying before maturity costs half the interest the repaid principal would still accrue up to maturity. It is paid to the Vault\'s lenders. There is no fee at or after maturity. A demo rule until the protocol sets its formula.' },
  'd-avg-earn': { label: 'Average Estimated lending APR', doc: 'lenders', text: 'Your Estimated lending APR averaged across your supplied positions, by value. It varies with utilization, loan income, idle yield and fees.' },
  'd-avg-pay': { label: 'Average borrow APR', doc: 'rates', text: 'Your APR averaged across all your loans, by what you owe. yDelta loans are fixed for their term; the Project 0 loan is variable.' },
  'd-next': { label: 'Next maturity', doc: 'borrowing', text: 'Your next loan maturity. A 24-hour grace period follows. After the grace deadline, a keeper sells enough collateral to repay the loan plus fees.' },
  'd-coming': { label: 'Withdrawals', doc: 'lenders', text: 'Your withdrawal requests. Queued requests wait in the exit queue and are paid oldest first as loans are repaid or recovered. Then they are Ready to withdraw, and you Withdraw to wallet.' },
  'pt-status': { label: 'Status', doc: 'lenders', text: 'Earning: your money is working in the Vault. Queued: a withdrawal request waits in the exit queue. Ready to withdraw: it is paid out and you can withdraw it to your wallet.' },
  'pt-roundends': { label: 'Maturity', doc: 'vaults', text: 'When this Vault\'s current term ends (maturity). Your money stays invested in the next term unless you request a withdrawal.' },
  'pt-due': { label: 'Maturity', doc: 'borrowing', text: 'When the loan must be repaid: the Vault\'s maturity. A 24-hour grace period follows. After the grace deadline, a keeper sells enough collateral to repay the loan plus fees.' },
  'pt-rate': { label: 'Rate', doc: 'rates', text: 'The loan\'s APR. Fixed stays the same until maturity; a renewal gets a new quote. Variable changes with the Project 0 market.' },
  'pt-locked': { label: 'Collateral health', doc: 'liquidation', text: 'The collateral behind this loan. Safe means the loan is well below its Liquidation LTV. Near liquidation means repay or add collateral soon.' },
  'dr-lastday': { label: 'Grace deadline', doc: 'borrowing', text: 'Maturity plus a 24-hour grace period. If the loan is not repaid by then, a keeper sells only enough collateral to repay it plus 2.5% in fees, and the rest comes back to you.' },
  'dr-ltv': { label: 'LTV', doc: 'liquidation', text: 'Loan-to-value: what you owe divided by your collateral\'s value. Lower is safer.' },
  'dr-liq': { label: 'Liquidation LTV', doc: 'liquidation', text: 'When your LTV (debt divided by collateral value) reaches this, a keeper sells enough collateral to bring the loan back to its Maximum borrowing LTV, plus fees. It is not how far the price must fall.' },
  'dr-sold': { label: 'Liquidation price', doc: 'liquidation', text: 'The collateral price at which this loan reaches its Liquidation LTV. Only enough is sold to bring it back to its Maximum borrowing LTV, and you keep the rest.' },
  'dr-exit': { label: 'Exit value', doc: 'lenders', text: 'What a withdrawal request can take out now: your share of the Vault\'s principal. Interest borrowers have not paid yet stays with the remaining lenders, so it can be a little below the position value.' },
  'dr-payby': { label: 'Withdrawal paid by', doc: 'lenders', text: 'If you request a withdrawal now, the latest it would be paid. Requests are paid oldest first from unused capital and loan repayments.' },
  'dr-p0': { label: 'Project 0 loan', doc: 'borrowing', text: 'A loan on Project 0 at a Variable APR, with no maturity. Fix my rate moves it to Credit Vaults at an APR fixed for the term you pick.' },

  // Test mode
  'tm-date': { label: 'Test time', doc: 'summary', text: 'Real time, in your time zone. Move it ahead to see interest build, rounds end and loans fall due, then come back. What you did while ahead is undone.' },
  'tm-wallet': { label: 'Test wallet', doc: 'summary', text: 'A test wallet filled with demo assets. Nothing in it is real money.' },
  'tm-walk': { label: 'Walkthroughs', doc: 'summary', text: 'Guided tours of the app, for testing. Simple covers lending and borrowing, and Pro adds running your own Vault.' },
  'tm-prices': { label: 'Test prices', doc: 'liquidation', text: 'A test tool that moves the SOL price. Use it to see loans backed by SOL near, or reach, their Liquidation LTV.' },

  // Pro
  'pro-mode': { label: 'Simple and Pro', doc: 'vaults', text: 'Simple shows lending and borrowing. Pro adds more detail and lets you run your own Vault as its curator.' },
};
