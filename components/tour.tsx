'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { State } from '@/lib/sim/types.ts';
import type { Tab } from '@/lib/tabs';
import { TOURS, tourById, type Tour } from '@/lib/tours';
import { useStore } from './store';
import { Glyph } from './glyph';
import { weekday } from '@/lib/format';

const SEEN = 'ydelta-tours-seen-v1';

function readSeen(): string[] {
  try {
    return JSON.parse(window.localStorage.getItem(SEEN) ?? '[]');
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]) {
  try {
    window.localStorage.setItem(SEEN, JSON.stringify(ids));
  } catch {}
}

interface TourCtx {
  start: (id: string) => void;
  /** Mark a tour as offered and declined. */
  skip: (id: string) => void;
  seen: string[];
  active: string | null;
  /** Clears what has been seen, so every tour is offered again. */
  resetSeen: () => void;
}

const Ctx = createContext<TourCtx | null>(null);
export const useTour = () => {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTour outside TourProvider');
  return c;
};

/** The element a step points at: by its data-tour name or a selector, the one on screen first. */
function findTarget(target: string): HTMLElement | null {
  const sel = target.startsWith('.') ? target : `[data-tour="${target}"]`;
  const all = [...document.querySelectorAll<HTMLElement>(sel)].filter((el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  });
  const inView = all.find((el) => {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.top < window.innerHeight;
  });
  return inView ?? all[0] ?? null;
}

export function TourProvider({ children, setTab }: { children: React.ReactNode; setTab: (t: Tab) => void }) {
  // The real state: a step waiting for something must not move on while you only look ahead.
  const { real: state } = useStore();
  const [seen, setSeen] = useState<string[]>([]);
  const [run, setRun] = useState<{ id: string; i: number; at: State } | null>(null);
  const ref = useRef(state);
  ref.current = state;

  useEffect(() => setSeen(readSeen()), []);

  const mark = useCallback((id: string) => {
    setSeen((xs) => {
      const next = xs.includes(id) ? xs : [...xs, id];
      writeSeen(next);
      return next;
    });
  }, []);

  const start = useCallback(
    (id: string) => {
      const t = tourById(id);
      if (!t) return;
      mark(id);
      setRun({ id, i: 0, at: ref.current });
    },
    [mark],
  );

  const tour = run ? tourById(run.id)! : null;
  const step = tour && run ? tour.steps[run.i] : null;

  const go = useCallback((i: number) => setRun((r) => (r ? { ...r, i, at: ref.current } : r)), []);
  const end = useCallback(() => setRun(null), []);

  // Each step opens its tab, and brings what it points at into view.
  useEffect(() => {
    if (!step) return;
    if (step.tab) setTab(step.tab);
    if (!step.target) return;
    const t = window.setTimeout(() => findTarget(step.target!)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 120);
    return () => window.clearTimeout(t);
  }, [step, setTab]);

  // A step marked optional is skipped when what it points at isn't on the page.
  useEffect(() => {
    if (!run || !step?.optional || !step.target) return;
    const t = window.setTimeout(() => {
      if (!findTarget(step.target!)) go(run.i + 1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [run, step, go]);

  // A step that waits for something moves on once it has happened.
  useEffect(() => {
    if (!run || !step?.until) return;
    if (step.until(state, run.at)) go(run.i + 1);
  }, [state, run, step, go]);

  // A step that points at a button moves on when that button is pressed.
  useEffect(() => {
    if (!run || !step?.click || !step.target) return;
    const onClick = (e: MouseEvent) => {
      const el = findTarget(step.target!);
      if (el && el.contains(e.target as Node)) window.setTimeout(() => go(run.i + 1), 220);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [run, step, go]);

  const value = useMemo<TourCtx>(
    () => ({
      start,
      skip: mark,
      seen,
      active: run?.id ?? null,
      resetSeen: () => {
        writeSeen([]);
        setSeen([]);
      },
    }),
    [start, mark, seen, run],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {tour && step && run && (
        <Spotlight
          key={`${run.id}-${run.i}`}
          tour={tour}
          index={run.i}
          onNext={() => (run.i + 1 < tour.steps.length ? go(run.i + 1) : end())}
          onBack={run.i > 0 ? () => go(run.i - 1) : undefined}
          onEnd={end}
          onStart={(id) => start(id)}
        />
      )}
    </Ctx.Provider>
  );
}

/** The highlight round what a step points at, and the card that explains it. */
function Spotlight({
  tour,
  index,
  onNext,
  onBack,
  onEnd,
  onStart,
}: {
  tour: Tour;
  index: number;
  onNext: () => void;
  onBack?: () => void;
  onEnd: () => void;
  onStart: (id: string) => void;
}) {
  const step = tour.steps[index];
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [paused, setPaused] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(180);
  const last = index === tour.steps.length - 1;
  const next = tour.next ? tourById(tour.next) : undefined;

  // Follows what it points at as the page scrolls and changes.
  useEffect(() => {
    if (!step.target) {
      setRect(null);
      return;
    }
    let raf = 0;
    const tick = () => {
      const el = findTarget(step.target!);
      // A popup the step is not about covers the page: wait behind it rather than point through it.
      const scrim = document.querySelector('.scrim');
      setPaused(!!scrim && !(el && scrim.contains(el)));
      const r = el?.getBoundingClientRect() ?? null;
      setRect((was) => (was && r && was.top === r.top && was.left === r.left && was.width === r.width && was.height === r.height ? was : r));
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [step.target]);

  useLayoutEffect(() => {
    if (card.current) setCardH(card.current.offsetHeight);
  });

  const pad = 8;
  const phone = typeof window !== 'undefined' && window.innerWidth < 640;
  let style: React.CSSProperties = {};
  const isDialog = !!step.target && (step.target.startsWith('.dialog') || step.target === '.kit');
  if (rect && !phone && isDialog) {
    // Beside the popup, so nothing in it is covered.
    const w = 300;
    const right = rect.right + 16 + w < window.innerWidth - 12;
    style = { top: Math.max(12, rect.top), left: right ? rect.right + 16 : Math.max(12, rect.left - 16 - w), width: w };
  } else if (rect && !phone && rect.height > window.innerHeight * 0.55) {
    // Taller than most of the window: the card sits in the corner rather than over it.
    style = { bottom: 24, right: 24, width: 340 };
  } else if (rect && !phone) {
    const w = 340;
    const below = rect.bottom + pad + 14;
    const fitsBelow = below + cardH < window.innerHeight - 12;
    const top = fitsBelow ? below : Math.max(12, rect.top - pad - 14 - cardH);
    const left = Math.min(Math.max(12, rect.left), window.innerWidth - w - 12);
    style = { top, left, width: w };
  } else if (rect && phone) {
    if (isDialog) style = { top: 8, left: 12, right: 12 };
    else {
      const lower = rect.top + rect.height / 2 > window.innerHeight / 2;
      style = lower ? { top: 12, left: 12, right: 12 } : { bottom: 96, left: 12, right: 12 };
    }
  }

  const waiting = !!step.until;
  if (paused) return null;

  return (
    <div className="tour" aria-live="polite">
      {rect ? (
        <div
          className="tour-hole"
          style={{ top: rect.top - pad, left: rect.left - pad, width: rect.width + pad * 2, height: rect.height + pad * 2 }}
          aria-hidden
        />
      ) : (
        <div className="tour-dim" aria-hidden />
      )}
      <div ref={card} className={`tour-card${rect ? '' : ' tour-card-center'}`} style={style} role="dialog" aria-label={tour.name}>
        <p className="tour-count">
          {tour.name} · {index + 1} of {tour.steps.length}
        </p>
        <p className="tour-title">{step.title}</p>
        <p className="tour-body">{step.body}</p>
        <div className="tour-actions">
          {last ? (
            <>
              {next && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => onStart(next.id)}>
                  Next: {next.name.toLowerCase()}
                </button>
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={onEnd}>
                Done
              </button>
            </>
          ) : (
            <>
              <button type="button" className="link tour-skip" onClick={onEnd}>
                Skip tour
              </button>
              <span className="tour-grow" />
              {onBack && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={onBack}>
                  Back
                </button>
              )}
              {waiting ? (
                <span className="tour-wait">Your turn</span>
              ) : (
                <button type="button" className="btn btn-primary btn-sm" onClick={onNext}>
                  Next
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** The first time a tab is opened: a short welcome, and the choice of a walkthrough or not. */
export function TourOffer({ tab, pro }: { tab: Tab; pro: boolean }) {
  const { seen, start, skip, active } = useTour();
  const { real: state } = useStore();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const tour = TOURS.find((t) => t.tab === tab && (!t.pro || pro));
  if (!ready || !tour || active || seen.includes(tour.id)) return null;
  const first = seen.length === 0;
  return (
    <div className={`offer-card${first ? ' offer-first' : ''}`} role="region" aria-label="Walkthrough">
      <div className="offer-main">
        {first && <p className="offer-kicker">Welcome to the yDelta test</p>}
        <p className="offer-title">{first ? 'Before you start' : tour.name}</p>
        {first ? (
          <div className="intro">
            <div className="intro-item">
              <span className="intro-icon">
                <Glyph name="wallet" size={18} />
              </span>
              <span>
                <strong>A test wallet</strong>
                <span className="muted">$10,000 USDC, 40 SOL, 0.05 BTC and 20 JitoSOL. Not real money. Top right shows what&apos;s left.</span>
              </span>
            </div>
            <div className="intro-item">
              <span className="intro-icon">
                <Glyph name="clock" size={18} />
              </span>
              <span>
                <strong>A test clock</strong>
                <span className="muted">It starts on {weekday(state.now)}. Move it forward any time, from the date at the top, to see what happens to your money.</span>
              </span>
            </div>
          </div>
        ) : (
          <p className="muted">{tour.blurb}</p>
        )}
        {first && <p className="muted small offer-then">First up: {tour.name.toLowerCase()}. {tour.blurb}</p>}
      </div>
      <div className="offer-actions">
        <button type="button" className="btn btn-ghost" onClick={() => skip(tour.id)}>
          Skip
        </button>
        <button type="button" className="btn btn-primary" onClick={() => start(tour.id)}>
          Show me how
        </button>
      </div>
    </div>
  );
}

/** "?" in the top bar: every walkthrough, to run again. */
export function HelpMenu({ pro }: { pro: boolean }) {
  const { start } = useTour();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const list = TOURS.filter((t) => !t.pro || pro);
  return (
    <div className="wallet" ref={box}>
      <button type="button" className="help-btn" aria-label="Walkthroughs" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        ?
      </button>
      {open && (
        <div className="wallet-menu help-menu">
          <p className="muted small">Walkthroughs</p>
          {list.map((t) => (
            <button
              key={t.id}
              type="button"
              className="help-item"
              onClick={() => {
                setOpen(false);
                start(t.id);
              }}
            >
              <span>{t.name}</span>
              <span className="muted small">{t.blurb}</span>
            </button>
          ))}
          {!pro && <p className="muted small">Switch to Pro for walkthroughs of Vaults and curating.</p>}
        </div>
      )}
    </div>
  );
}
