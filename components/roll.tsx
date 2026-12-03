'use client';

/**
 * A number that rolls: each digit is a little wheel that turns to its new
 * value, so a figure moving with the slider reads as one smooth change.
 * Digits line up from the right, so "$9.99" to "$10.01" turns the right wheels.
 */
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function Roll({ text, className }: { text: string; className?: string }) {
  const chars = [...text];
  return (
    <span className={`roll${className ? ` ${className}` : ''}`} aria-label={text} role="text">
      {chars.map((c, i) => {
        const key = chars.length - i;
        if (c < '0' || c > '9') {
          return (
            <span key={`s${key}`} className="roll-char" aria-hidden>
              {c}
            </span>
          );
        }
        return (
          <span key={`d${key}`} className="roll-digit" aria-hidden>
            <span className="roll-wheel" style={{ '--d': Number(c) } as React.CSSProperties}>
              {DIGITS.map((n) => (
                <span key={n}>{n}</span>
              ))}
            </span>
          </span>
        );
      })}
    </span>
  );
}
