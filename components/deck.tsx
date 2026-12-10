'use client';

import { useEffect, useRef } from 'react';
import { Glyph } from './glyph';

export interface DeckStep {
  id: string;
  title: string;
  hint?: React.ReactNode;
  /** What you chose, shown on the card once it is behind you. */
  answer: string;
  /** Continue is allowed. */
  ok: boolean;
  /** Why Continue is not allowed yet. */
  why?: string | null;
  body: React.ReactNode;
}

/**
 * One step at a time, as a deck of cards. The step you are on is the open
 * card. The ones you have done are tucked behind it, their top edges showing
 * what you chose; tap one to go back to it. Back and Continue move through.
 */
export function Deck({ steps, at, onAt, tour }: { steps: DeckStep[]; at: number; onAt: (i: number) => void; tour?: string }) {
  const n = steps.length;
  const i = Math.min(at, n - 1);
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(i);
  const dir = i >= was.current ? 'fwd' : 'back';

  // A step that went away (the rest of a loan no longer needed) brings you back in range.
  useEffect(() => {
    if (at > n - 1) onAt(n - 1);
  }, [at, n, onAt]);

  // A new step: bring the top of the deck into view, without a jump when it already is.
  useEffect(() => {
    if (was.current !== i) {
      const r = box.current?.getBoundingClientRect();
      if (r && (r.top < 70 || r.top > window.innerHeight * 0.6)) window.scrollBy({ top: r.top - 90, behavior: 'smooth' });
    }
    was.current = i;
  }, [i]);

  const step = steps[i];
  const done = steps.slice(0, i);
  return (
    <div className="deck" ref={box}>
      {done.length > 0 && (
        <div className="deck-behind">
          {done.map((d, k) => (
            <button
              key={d.id}
              type="button"
              className="deck-peek"
              style={{ '--d': done.length - k } as React.CSSProperties}
              onClick={() => onAt(k)}
              aria-label={`Change: ${d.title}`}
            >
              <span className="deck-peek-check">
                <Glyph name="check" size={14} />
              </span>
              <span className="deck-peek-title">{d.title}</span>
              <span className="deck-peek-answer">{d.answer}</span>
              <span className="deck-peek-edit">Change</span>
            </button>
          ))}
        </div>
      )}

      <div className={`deck-card panel-main deck-${dir}`} key={step.id}>
        <div className="deck-head">
          <span className="deck-count">
            Step {i + 1} of {n}
          </span>
          <h3 className="deck-step-title">
            {step.title}
            {step.hint}
          </h3>
        </div>
        <div className="deck-body">{step.body}</div>
        {(i > 0 || i < n - 1) && (
          <div className="deck-foot">
            {i > 0 ? (
              <button type="button" className="btn btn-ghost deck-back" onClick={() => onAt(i - 1)}>
                <span className="deck-back-icon"><Glyph name="chevron-down" size={16} /></span> Back
              </button>
            ) : (
              <span />
            )}
            {i < n - 1 && (
              <span className="deck-go">
                <span className="deck-why">{!step.ok && step.why ? step.why : `Next: ${steps[i + 1].title}`}</span>
                <button type="button" className="btn btn-primary" data-tour={tour} disabled={!step.ok} onClick={() => onAt(i + 1)}>
                  Continue
                </button>
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
