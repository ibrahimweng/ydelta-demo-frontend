import { KnowHourglass, KnowVault } from './art';

const CARDS = [
  {
    kind: 'borrow' as const,
    title: 'If you borrow',
    text: 'Repay by the due date. After one extra day, what you put up is sold to repay the loan. It’s also sold if its value falls too far.',
  },
  {
    kind: 'lend' as const,
    title: 'If you lend',
    text: 'Your money is out on loans until they’re repaid. Ask for it back any time, and you’ll see the latest date you’ll get it.',
  },
];

/**
 * After Inception Labs: two big cards, each with one thing drawn in fine
 * lines (an hourglass for borrowing, a Vault for lending). They rest still.
 * Point at one (or focus it) and it takes on its colour, its lines start to
 * move softly, and its rule appears. On touch screens the rule is shown.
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
