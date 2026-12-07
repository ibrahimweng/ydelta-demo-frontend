import type { DocSection } from './docs';

/** The ? tips, by key. Written from the product docs; the docs term is named once where the app's word differs. */
export const HINTS: Record<string, { text: string; doc: DocSection }> = {
  // Lend
  'lend-coin': { doc: 'glossary', text: 'Pick the coin you want to lend. Borrowers repay you in this same coin, called the loan asset.' },
  'lend-vault': { doc: 'vaults', text: 'Each Credit Vault lends in rounds of one fixed length, and every loan in it is due at the round end (maturity). Shorter rounds let you take money out sooner.' },
  'lend-amount': { doc: 'lenders', text: 'How much to put in. Your money buys shares of the Vault and starts earning once it arrives.' },
  'lend-rate': { doc: 'lenders', text: 'An estimate, not a promise. It blends the fixed rate on money lent out with the changing rate on waiting money, so it moves as more or less is lent.' },
  'lend-earned': { doc: 'lenders', text: 'What you would earn by the round end (maturity) at today\'s estimate. Your money then stays in for the next round unless you ask to take it out.' },
  'lend-takeout': { doc: 'lenders', text: 'You can ask to take it out (withdraw) at any time. Requests are paid oldest first as money frees up, and this is the latest date yours would be paid.' },

  // Vault details card
  'vd-total': { doc: 'lenders', text: 'All the money lenders have in this Vault, both lent out and waiting. The docs call it Vault principal.' },
  'vd-round': { doc: 'vaults', text: 'Every loan from this Vault is due at the round end (maturity). New loans stop a day before it, and the next round starts at once.' },
  'vd-lenders': { doc: 'rates', text: 'The fixed rate a new loan would pay lenders now: the P0 lending rate plus the Vault\'s margin (spread). It rises as more of the Vault is lent.' },
  'vd-borrowers': { doc: 'rates', text: 'The starting rate for a borrower today: the lenders\' rate plus a protocol fee (protocol spread). It climbs as the Vault fills and is fixed when the loan is taken.' },
  'vd-lent': { doc: 'lenders', text: 'The share of the Vault lent out now (lent share), and the money still free to lend. Free money earns the waiting rate until a borrower takes it.' },
  'vd-against': { doc: 'vaults', text: 'The coins borrowers can put up (collateral) to borrow from this Vault, and how many loans are open now. Each loan has its own collateral.' },
  'vd-ltv': { doc: 'liquidation', text: 'Borrowers get at most this share of their collateral\'s value (max LTV). If a loan reaches the second figure, part of the collateral is sold (liquidated) to bring it back to the max.' },
  'vd-waiting': { doc: 'vaults', text: 'Money not lent out yet (idle funds) sits in a lending pool and earns that pool\'s changing rate. It stays there until a borrower takes it or a lender leaves.' },
  'vd-fee': { doc: 'rates', text: 'The curator keeps this share of the interest borrowers pay, and nothing from the waiting money. It is set when the Vault is made and never changes.' },
  'vd-takeout': { doc: 'lenders', text: 'You can ask to take money out (withdraw) at any time. Requests join a queue (exit queue) and are paid oldest first, by this date at the latest.' },

  // Borrow
  'borrow-coin': { doc: 'borrowing', text: 'Pick the coin you want to borrow. You repay in the same coin, with interest at a fixed rate.' },
  'borrow-amount': { doc: 'borrowing', text: 'How much to borrow. The slider goes up to the most the Vaults lend against what you put up, set by their max LTV.' },
  'borrow-collateral': { doc: 'borrowing', text: 'Pick the coin you will put up (collateral) to back the loan. It keeps earning interest while it is held, and you get it back when you repay.' },
  'borrow-date': { doc: 'borrowing', text: 'Each date is the round end (maturity) of a Vault, and the whole loan is due then. The rate shown next to it is fixed until that date.' },
  'borrow-vaults': { doc: 'borrowing', text: 'The Vaults that lend to you for this date. The cheapest is used first, and each Vault\'s rate rises as you take more, so the amount is split to keep your rate low.' },
  'borrow-rest': { doc: 'borrowing', text: 'The Vaults for this date can lend only part of it. The rest can come from Project 0 at a variable rate (the default in the protocol), wait as an offer for Vaults to fill, or be left out.' },
  'b-offer-rate': { doc: 'borrowing', text: 'Your offer (a resting bid) fills only from Vaults quoting at or below this rate, and you pay this rate. A higher rate fills sooner.' },
  'b-offer-ends': { doc: 'borrowing', text: 'When the offer stops waiting. Whatever has not filled by then is cancelled, and what it locks goes back to your wallet.' },
  'b-rate': { doc: 'rates', text: 'Your rate stays the same until the pay-back date, whatever happens to rates elsewhere. It is a simple yearly rate with no compounding.' },
  'b-fee': { doc: 'rates', text: 'A one-time fee (origination fee) taken when the loan starts. You receive the amount less this fee, and you owe the full amount.' },
  'b-repay': { doc: 'borrowing', text: 'The loan and its interest are due on this date. After a one-day grace period, anything unpaid is repaid from what you put up.' },
  'b-locked': { doc: 'borrowing', text: 'What you put up stays tied to this loan until you repay. You can add more at any time, and take some back if the loan stays within its max LTV.' },
  'b-sale': { doc: 'liquidation', text: 'At this price the loan reaches its sell point and part of what you put up is sold (liquidated). Only enough is sold to bring the loan back to its max LTV.' },
  'vs-free': { doc: 'lenders', text: 'Money this Vault has that is not lent out yet and can be lent to you now.' },
  'vs-rate': { doc: 'rates', text: 'What this Vault charges for your part, fixed until the pay-back date. It is the average over the part you take, because a Vault\'s rate rises as it fills.' },
  'vs-maxltv': { doc: 'liquidation', text: 'The most this Vault lends against your collateral\'s value (max LTV). A lower figure means you need to put up more.' },
  'vs-take': { doc: 'borrowing', text: 'How much of your loan comes from this Vault. Each part becomes its own loan, with its own rate and its own collateral.' },
  'fix-rate': { doc: 'borrowing', text: 'Your Project 0 loan has a rate that keeps changing. Fix my rate turns it into a fixed-rate loan until a round end, in one step, without paying it back first.' },

  // Curate
  'c-kind': { doc: 'vaults', text: 'A Private Vault lends only your money, under your own rules. A Pool Vault takes money from other lenders, and you earn a fee on its loan interest.' },
  'c-fee': { doc: 'rates', text: 'Your share of the interest borrowers pay to this Vault. It can be at most 20%, and it cannot be changed once the Vault is made.' },
  'c-waiting': { doc: 'vaults', text: 'The coin this Vault lends, and where its money waits until it is lent (idle venue). Both are fixed once set, and waiting money earns that pool\'s changing rate.' },
  'c-term': { doc: 'vaults', text: 'Every loan is due at each round end (maturity), and the length is fixed once the Vault is made. Shorter rounds let lenders leave sooner.' },
  'c-margin': { doc: 'rates', text: 'What your Vault adds on top of the P0 lending rate (spread curve). It rises as more is lent, and a higher margin pays lenders more but draws fewer borrowers.' },
  'c-ltv': { doc: 'liquidation', text: 'Choose the coins borrowers can put up and the most you lend against each (max LTV). The point where collateral is sold (liquidation LTV) sits at least 2 points higher.' },
  'c-rules': { doc: 'vaults', text: 'Change your margin or LTV here. New loans use the change at once, and loans that are already open keep the terms they were made on.' },
  'c-lenders': { doc: 'lenders', text: 'Everyone with money in this Vault and how much each holds. Each lender owns shares and can ask to leave through the queue (exit queue).' },
  'c-collect': { doc: 'rates', text: 'Moves the fee you have earned to your wallet. You earn it only on loan interest that borrowers have actually paid.' },

  // All Vaults table
  'av-lenders': { doc: 'rates', text: 'The fixed rate a new loan would pay this Vault\'s lenders now. It rises as more of the Vault is lent.' },
  'av-borrowers': { doc: 'rates', text: 'The starting rate a borrower pays this Vault now: the lenders\' rate plus a protocol fee (protocol spread).' },
  'av-lent': { doc: 'lenders', text: 'The share of the Vault lent to borrowers now (lent share). The rest waits and earns a changing rate.' },
  'av-in': { doc: 'lenders', text: 'All the money lenders have in this Vault, both lent out and waiting.' },
  'av-round': { doc: 'vaults', text: 'When the current round ends (maturity) and all its loans are due. A new round starts at once.' },

  // Dashboard
  'd-total': { doc: 'summary', text: 'The value of everything you hold here, after what you owe.' },
  'd-wallet': { doc: 'summary', text: 'Coins in your wallet that are not lent or put up. You can lend them, put them up, or use them to repay.' },
  'd-lent': { doc: 'lenders', text: 'Your money in Vaults, with interest earned so far. It earns both while lent out and while waiting.' },
  'd-owe': { doc: 'borrowing', text: 'What you still owe on your loans: the amount borrowed plus interest so far.' },
  'd-locked': { doc: 'borrowing', text: 'The coins you have put up (collateral) behind your loans. They keep earning interest and come back to you when you repay.' },
  'd-month': { doc: 'lenders', text: 'A month of interest at today\'s rates: what your lending makes and what your loans cost. Loan rates are fixed, but lending figures are estimates.' },
  'd-avg-earn': { doc: 'lenders', text: 'Your average yearly rate across all your lending. It is an estimate, because money that is not lent earns a changing rate.' },
  'd-avg-pay': { doc: 'rates', text: 'Your average yearly rate across all your loans. Each loan\'s rate is fixed until its pay-back date.' },
  'd-next': { doc: 'borrowing', text: 'Your next loan due date. After a one-day grace period, anything unpaid is repaid from what you put up.' },
  'd-coming': { doc: 'lenders', text: 'Money you asked to take out that is waiting in the queue (exit queue). It is paid oldest first as money frees up, and keeps earning until then.' },
  'pt-status': { doc: 'lenders', text: 'Earning means your money is working in the Vault, and on its way means it waits in the exit queue. Ready to move means it is paid out (withdrawable balance) and you can withdraw it.' },
  'pt-roundends': { doc: 'vaults', text: 'When this Vault\'s current round ends (maturity). Your money stays in for the next round unless you ask to take it out.' },
  'pt-due': { doc: 'borrowing', text: 'The date this loan must be repaid, which is the Vault\'s round end. After a one-day grace period, anything unpaid is repaid from what you put up.' },
  'pt-locked': { doc: 'liquidation', text: 'What you put up behind this loan. Safe means it is well clear of the point where some is sold, and Watch means it is getting close, so add more or repay some.' },
  'dr-lastday': { doc: 'borrowing', text: 'The round end plus a one-day grace period. Repay by then, or what you owe is taken from what you put up.' },
  'dr-ltv': { doc: 'liquidation', text: 'What you owe as a share of what you put up (LTV), and the share at which some of it is sold (liquidation LTV). Lower is safer.' },
  'dr-sold': { doc: 'liquidation', text: 'The SOL price at which this loan reaches its sell point. Only enough is sold to bring the loan back to its max LTV, and you keep the rest.' },
  'dr-payby': { doc: 'lenders', text: 'If you ask to take money out now, this is the latest date it would be paid. Requests are paid oldest first from free money and repayments.' },
  'dr-p0': { doc: 'borrowing', text: 'A loan on Project 0 whose rate keeps changing. You can fix its rate here in one step, without repaying it first.' },

  // Test mode
  'tm-date': { doc: 'summary', text: 'Real time, in your time zone. Move it ahead to see interest build, rounds end and loans fall due, then come back. What you did while ahead is undone.' },
  'tm-wallet': { doc: 'summary', text: 'A test wallet filled with demo coins. Nothing in it is real money.' },
  'tm-walk': { doc: 'summary', text: 'Guided tours of the app, for testing. Simple covers lending and borrowing, and Pro adds running your own Vault.' },
  'tm-prices': { doc: 'liquidation', text: 'A test tool that moves the SOL price. Use it to see loans backed by SOL get closer to, or reach, the point where some collateral is sold (liquidation).' },

  // Pro
  'pro-mode': { doc: 'vaults', text: 'Simple shows lending and borrowing. Pro adds more detail and lets you run your own Vault as its curator.' },
};
