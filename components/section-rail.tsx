'use client';

import { useEffect, useRef, useState } from 'react';

const SECTIONS = [
  { id: 'how', label: 'Basics' },
  { id: 'why', label: 'Why' },
  { id: 'pro', label: 'Vaults' },
  { id: 'know', label: 'Know' },
  { id: 'protocols', label: 'Build' },
];

const TOP = 40;
const GAP = 10;

/**
 * The section tags, in the margin to the left of the page's left guide
 * line, reading normally. Each rides beside its section's title,
 * sticks near the top once you scroll past it, and the next one stacks under
 * it, so by the footer all of them are there to jump back to. Wide screens
 * only; on smaller ones each tag sits above its title instead.
 */
export function SectionRail() {
  const rail = useRef<HTMLDivElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const [on, setOn] = useState(-1);

  useEffect(() => {
    let raf = 0;
    const place = () => {
      raf = 0;
      const el = rail.current;
      const page = document.querySelector('.landing');
      if (!el || !page || window.innerWidth < 1300) return;
      el.style.left = `${page.getBoundingClientRect().left - 16}px`;
      let stack = TOP;
      let active = -1;
      SECTIONS.forEach((s, i) => {
        const btn = items.current[i];
        const sec = document.getElementById(s.id);
        const title = sec?.querySelector('h2');
        if (!btn || !sec || !title) return;
        const natural = title.getBoundingClientRect().top + 6;
        const y = Math.max(natural, stack);
        btn.style.transform = `translateY(${Math.round(y)}px)`;
        stack += btn.offsetHeight + GAP;
        if (sec.getBoundingClientRect().top <= window.innerHeight * 0.45) active = i;
      });
      setOn(active);
    };
    const ask = () => {
      if (!raf) raf = requestAnimationFrame(place);
    };
    place();
    window.addEventListener('scroll', ask, { passive: true });
    window.addEventListener('resize', ask);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', ask);
      window.removeEventListener('resize', ask);
    };
  }, []);

  return (
    <nav className="rail" ref={rail} aria-label="Sections">
      {SECTIONS.map((s, i) => (
        <button
          key={s.id}
          ref={(b) => {
            items.current[i] = b;
          }}
          type="button"
          className={i === on ? 'is-on' : undefined}
          aria-current={i === on ? 'true' : undefined}
          onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth' })}
        >
          <span aria-hidden />
          {s.label}
        </button>
      ))}
    </nav>
  );
}
