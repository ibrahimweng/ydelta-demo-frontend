import { KnowHourglass, KnowVault } from './art';

const CARDS = [
  {
    kind: 'borrow' as const,
    title: 'If you borrow',
    text: 'Repay by maturity. If you miss the grace deadline, or your loan passes its Liquidation LTV, enough collateral is sold to repay it. Repaying early has a fee. A renewed loan gets a new rate and can add fees.',
  },
  {
    kind: 'lend' as const,
    title: 'If you lend',
    text: 'The return is an estimate. Withdrawals may queue, and you get your share’s realized value at exit. Uncollected interest stays with the remaining lenders. You can lose principal.',
  },
];

/**
 * After Inception Labs: two big cards, each with one thing drawn in fine
 * lines (an hourglass for borrowing, a Vault for lending). They rest still.
 * Point at one (or focus it) and it takes on its colour, its lines start to
 * move softly, and its rules appear. On touch screens the rules are shown.
 */
export function KnowCards() {
  return (
    <div className="kcards">
      {CARDS.map((c) => (
        <article key={c.kind} className={`kcard kcard-${c.kind}`} tabIndex={0} aria-label={`${c.title}. ${c.text}`}>
          <h3>{c.title}</h3>
          <div className="kcard-art">{c.kind === 'lend' ? <KnowVault /> : <KnowHourglass />}</div>
          <p className="kcard-text">{c.text}</p>
          <span className="kcard-plus" aria-hidden>
            +
          </span>
        </article>
      ))}
    </div>
  );
}
