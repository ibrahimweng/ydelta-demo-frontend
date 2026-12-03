import { KnowArt } from './art';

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
 * After Inception Labs: two tall cards, each with a drawing that keeps
 * moving. Point at one (or focus it) and it takes on its colour, and the
 * rule slides up. On touch screens the rule is always shown.
 */
export function KnowCards() {
  return (
    <div className="kcards">
      {CARDS.map((c) => (
        <article key={c.kind} className={`kcard kcard-${c.kind}`} tabIndex={0} aria-label={c.title}>
          <h3>{c.title}</h3>
          <div className="kcard-art">
            <KnowArt kind={c.kind} />
          </div>
          <p className="kcard-text">{c.text}</p>
          <span className="kcard-plus" aria-hidden>
            +
          </span>
        </article>
      ))}
    </div>
  );
}
