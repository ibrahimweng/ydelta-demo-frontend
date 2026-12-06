'use client';

import { useEffect, useRef, useState } from 'react';
import { Glyph } from './glyph';

const STEPS = [
  { title: 'The price is set for you', text: 'Each Vault quotes a rate. Take it straight away. No offers to post, no waiting for a match.' },
  { title: 'Waiting money still earns', text: 'Money not lent yet, and what borrowers put up, keep earning in the lending market underneath the whole time.' },
  { title: 'Switch to fixed in one step', text: 'Have a loan at a rate that moves? Lock it at a fixed rate without paying it off first.' },
];

/**
 * After Intercom: a large frame with the app's screens layered inside, and
 * the three points under it. The frame moves through them on its own, with a
 * line filling over the point being shown; click a point to jump to it.
 * Every screen sits in the same space, so nothing on the page moves.
 * Sample figures only.
 */
export function WhyDemo() {
  const [on, setOn] = useState(0);
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const [still, setStill] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const paused = held || !seen;

  return (
    <div className="demo" ref={box} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
      <div className="demo-stage" aria-hidden>
        <Window on={on === 0}>
          <SceneQuote />
        </Window>
        <Window on={on === 1}>
          <SceneWaiting />
        </Window>
        <Window on={on === 2}>
          <SceneFix />
        </Window>
      </div>

      <div className="demo-steps" role="tablist" aria-label="Why yDelta">
        {STEPS.map((s, i) => (
          <button key={s.title} type="button" role="tab" aria-selected={i === on} className="demo-step" onClick={() => setOn(i)}>
            <span className="demo-bar" aria-hidden>
              {i === on && (
                <span
                  key={`${on}`}
                  className={`demo-fill${still ? ' demo-fill-still' : ''}`}
                  style={{ animationPlayState: paused ? 'paused' : 'running' }}
                  onAnimationEnd={() => setOn((x) => (x + 1) % STEPS.length)}
                />
              )}
            </span>
            <span className="demo-title">
              <span className="demo-dot" aria-hidden />
              {s.title}
            </span>
            <span className="demo-text">{s.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** A plain line drawing of a browser window, with the app inside it. */
function Window({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <div className={`demo-scene${on ? ' is-on' : ''}`}>
      <div className="demo-win">
        <div className="demo-chrome" aria-hidden>
          <i />
          <i />
          <i />
        </div>
        <div className="demo-top">
          <span className="demo-brand">
            <span className="demo-logo">
              <svg viewBox="0 0 24 24" width="12" height="12">
                <path d="M12 5 L19 18 H5 Z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
              </svg>
            </span>
            yDelta
          </span>
          <span className="demo-tabs">
            <span className="is-on">Lend</span>
            <span>Borrow</span>
            <span>Dashboard</span>
          </span>
          <span className="demo-wallet">
            <Glyph name="wallet" size={13} /> $10,000
          </span>
        </div>
        <div className="demo-body">{children}</div>
      </div>
    </div>
  );
}

function SceneQuote() {
  return (
    <>
      <div className="demo-base">
        <p className="demo-h">Lend</p>
        <div className="demo-row">
          <span className="demo-chip is-on">USDC</span>
          <span className="demo-chip">SOL</span>
          <span className="demo-chip">BTC</span>
        </div>
        <div className="demo-row">
          <span className="demo-chip">7 days</span>
          <span className="demo-chip is-on">30 days</span>
          <span className="demo-chip">60 days</span>
        </div>
        <div className="demo-field">
          <span>1,000</span>
          <span className="muted">USDC</span>
        </div>
      </div>
      <div className="demo-float">
        <span className="demo-pop">
          <Glyph name="check" size={12} /> No offer to post
        </span>
        <p className="demo-label">You earn</p>
        <p className="demo-big">
          4.00% <span>a year, fixed</span>
        </p>
        <div className="demo-line">
          <span className="muted">By 12 Dec</span>
          <strong className="pos">+$1.98</strong>
        </div>
        <span className="demo-btn">Lend now</span>
      </div>
    </>
  );
}

function SceneWaiting() {
  return (
    <>
      <div className="demo-base">
        <p className="demo-h">USDC Native 30D</p>
        <div className="demo-split">
          <span style={{ width: '62%' }} />
          <span />
        </div>
        <div className="demo-line">
          <span>
            <i className="demo-key" /> Lent out · 62%
          </span>
          <span>
            <i className="demo-key demo-key-wait" /> Waiting · 38%
          </span>
        </div>
        <div className="demo-rows">
          <div>
            <span className="muted">Lenders earn</span>
            <strong>4.00%</strong>
          </div>
          <div>
            <span className="muted">Round ends</span>
            <strong>12 Dec</strong>
          </div>
        </div>
      </div>
      <div className="demo-float">
        <span className="demo-pop">
          <Glyph name="trending-up" size={12} /> +$3.22 today
        </span>
        <p className="demo-label">Waiting money</p>
        <p className="demo-big">
          $38,000 <span>earning while it waits</span>
        </p>
        <svg className="demo-spark" viewBox="0 0 200 48" aria-hidden>
          <path d="M2 40 C 30 38, 44 30, 70 30 S 110 22, 130 18 S 170 10, 198 6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      </div>
    </>
  );
}

function SceneFix() {
  return (
    <>
      <div className="demo-base">
        <p className="demo-h">Dashboard</p>
        <div className="demo-card">
          <div className="demo-line">
            <span>Variable-rate loan</span>
            <strong>$2,500</strong>
          </div>
          <div className="demo-line">
            <span className="muted">Rate</span>
            <span className="demo-moving">
              6.8%, moving
              <svg viewBox="0 0 60 16" aria-hidden>
                <path d="M1 9 C 8 2, 12 14, 20 8 S 32 2, 40 9 S 52 14, 59 6" fill="none" stroke="currentColor" strokeWidth="1.4" />
              </svg>
            </span>
          </div>
        </div>
      </div>
      <div className="demo-float">
        <span className="demo-pop">
          <Glyph name="lock" size={12} /> No need to repay first
        </span>
        <p className="demo-label">Fix my rate</p>
        <p className="demo-big">
          5.40% <span>fixed until 9 Dec</span>
        </p>
        <div className="demo-line">
          <span className="muted">Was</span>
          <span className="demo-strike">6.8%, moving</span>
        </div>
        <span className="demo-btn">Fix it</span>
      </div>
    </>
  );
}
