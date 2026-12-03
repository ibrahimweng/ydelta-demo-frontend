'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * The footer's huge yDelta: its true letter shapes stretched to the full
 * width of the screen (never squashed), drawn as one thin clean outline,
 * fading out downward and running off the bottom of the page.
 * The view box is fitted to the word once the font has loaded.
 */
export function FootMark() {
  const text = useRef<SVGTextElement>(null);
  const [box, setBox] = useState('0 20 1000 190');

  useEffect(() => {
    let gone = false;
    const fit = () => {
      const t = text.current;
      if (!t || gone) return;
      const b = t.getBBox();
      // Show the letters from just above their tops down to about three quarters
      // of their height; the rest runs off the page.
      const top = b.y + b.height * 0.12;
      setBox(`${b.x.toFixed(1)} ${top.toFixed(1)} ${b.width.toFixed(1)} ${(b.height * 0.66).toFixed(1)}`);
    };
    document.fonts?.ready.then(fit) ?? fit();
    return () => {
      gone = true;
    };
  }, []);

  return (
    <svg className="foot-mark" viewBox={box} preserveAspectRatio="xMidYMin meet" aria-hidden>
      {/* A clean outline: the filled letters grown by a hair, minus the letters themselves. */}
      <filter id="foot-outline" x="-2%" y="-2%" width="104%" height="104%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="0.9" result="grown" />
        <feComposite in="grown" in2="SourceAlpha" operator="out" result="ring" />
        <feFlood floodColor="rgb(241,241,245)" floodOpacity="0.32" />
        <feComposite in2="ring" operator="in" />
      </filter>
      <text ref={text} x="0" y="200" filter="url(#foot-outline)">
        yDelta
      </text>
    </svg>
  );
}
