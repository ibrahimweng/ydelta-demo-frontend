'use client';

import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { State } from '@/lib/sim/types.ts';
import { DAY, HOUR } from '@/lib/sim/rates.ts';
import { YOU, deposits, myLoans, myVaults, walletDollars } from '@/lib/views';
import { aheadText, clock, day, deadline, moment, weekday } from '@/lib/format';
import { useStore } from './store';
import { Glyph } from './glyph';
import { Roll } from './roll';
import { Confirm } from './ui';
import type { GlyphName } from '@/lib/glyphs';

interface Mark {
  t: number;
  label: string;
  icon: GlyphName;
  /** A grace deadline: the last moment to repay. It always has a mark of its own, apart from the loan's maturity. */
  deadline?: boolean;
}

/** The dates worth stopping at: yours only. A loan has two: Loan due (maturity) and Last day to repay (grace deadline). */
export function marksOf(s: State): Mark[] {
  const out: Mark[] = [];
  for (const l of myLoans(s)) {
    if (!l.overdue) out.push({ t: l.loan.due, label: 'Loan due', icon: 'calendar-clock' });
    out.push({ t: l.lastDay, label: 'Last day to repay', icon: 'hourglass', deadline: true });
  }
  for (const d of deposits(s)) {
    if (d.leavingBy) out.push({ t: d.leavingBy, label: 'Paid out', icon: 'coins' });
    out.push({ t: d.vault.maturity, label: 'Vault matures', icon: 'refresh-cw' });
  }
  for (const v of myVaults(s)) out.push({ t: v.vault.maturity, label: 'Your Vault matures', icon: 'vault' });
  // Two things on the same day share one mark, and say both. A grace deadline never shares.
  const byDay = new Map<string, Mark>();
  for (const m of out.filter((x) => x.t > s.now)) {
    const key = `${m.deadline ? 'd' : 'm'}${m.t}`;
    const had = byDay.get(key);
    if (!had) byDay.set(key, { ...m });
    else if (!had.label.includes(m.label)) had.label = `${had.label} · ${m.label}`;
  }
  return [...byDay.values()].sort((a, b) => a.t - b.t);
}

/** When a mark is, as its tip says it: a grace deadline in local time and UTC, anything else by day. */
const markWhen = (m: Mark) => (m.deadline ? deadline(m.t) : day(m.t));

/** What happened to you between now and the previewed date. */
function changes(real: State, ahead: State) {
  return ahead.events
    .filter((e) => e.id > real.seq && (e.wallets?.includes(YOU) || ahead.vaults.some((v) => v.curator === YOU && v.id === e.vaultId)))
    .slice(0, 4);
}

const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The figures that move as the clock moves, in dollars. */
function figures(s: State) {
  const deps = deposits(s);
  const loans = myLoans(s);
  return {
    lent: deps.reduce((a, d) => a + (d.value + d.ready) * s.prices[d.asset], 0),
    owe: loans.reduce((a, l) => a + l.owed * s.prices[l.asset], 0),
    wallet: walletDollars(s),
    hasLent: deps.length > 0,
    hasLoan: loans.length > 0,
  };
}

/** One live figure, and how far it has moved from today. */
function Figure({ label, now, then, good }: { label: string; now: number; then: number; good: 'up' | 'down' }) {
  const d = then - now;
  const moved = Math.abs(d) >= 0.005;
  const better = good === 'up' ? d > 0 : d < 0;
  return (
    <div className="time-fig">
      <span className="muted small">{label}</span>
      <Roll text={usd(then)} className="time-fig-n" />
      <span className={`time-fig-d small${moved ? (better ? ' up' : ' down') : ''}`}>
        {moved ? <Roll text={`${d > 0 ? '+' : '−'}${usd(Math.abs(d))}`} /> : 'No change'}
      </span>
    </div>
  );
}

/**
 * The test's own clock. Drag forward and every figure rolls to that day: what
 * your lending is worth, what you owe, what is in your wallet. Nothing
 * happens until Go.
 */
export function TimeSlider({ compact, onDone, onGo }: { compact?: boolean; onDone?: () => void; onGo?: (t: number) => void }) {
  const { real, state, previewAt, preview, commit, ahead: testAhead } = useStore();
  /** What "now" is called: today on real time, the test clock once it has moved on. */
  const nowWord = testAhead ? 'Now' : 'Today';
  const marks = useMemo(() => marksOf(real), [real]);
  const today = useMemo(() => figures(real), [real]);
  const now = real.now;
  const last = marks.length ? marks[marks.length - 1].t : now;
  const end = Math.min(now + 120 * DAY, Math.max(now + 14 * DAY, last + 2 * DAY));
  const at = previewAt ?? now;
  const pos = (t: number) => ((t - now) / (end - now)) * 100;
  const ahead = previewAt !== null;
  const happened = ahead ? changes(real, state) : [];
  const then = ahead ? figures(state) : today;
  const daysAhead = Math.round((at - now) / DAY);

  // Marks closer than a finger's width share one dot: it goes to the earlier date and names both.
  // Grace deadlines sit on their own line under the track, so a loan's two dates never merge.
  const near = compact ? 7 : 5;
  const lane = (ms: Mark[]) => {
    const out: Mark[] = [];
    for (const m of ms) {
      const prev = out[out.length - 1];
      if (prev && pos(m.t) - pos(prev.t) < near) {
        if (!prev.label.includes(m.label)) prev.label = `${prev.label} · ${m.label}`;
      } else out.push({ ...m });
    }
    return out;
  };
  const dots = [...lane(marks.filter((m) => !m.deadline)), ...lane(marks.filter((m) => m.deadline))].sort((a, b) => a.t - b.t);
  const twoLanes = dots.some((m) => m.deadline);

  const step = (n: number) => {
    const t = Math.min(end, Math.max(now, at + n * DAY));
    preview(t <= now ? null : t);
  };
  const next = dots.find((m) => m.t > at + HOUR);
  const nextIn = next ? Math.max(1, Math.round((next.t - at) / DAY)) : 0;
  const nextWhat = next ? next.label.split(' · ')[0] : '';

  return (
    <section className={`time${compact ? ' time-compact' : ''}${ahead ? ' time-ahead' : ''}`} aria-label="Test clock" data-tour="time-slider">
      <div className="time-head">
        <div className="time-step">
          <button type="button" className="step-btn" aria-label="One day back" disabled={!ahead} onClick={() => step(-1)}>
            −
          </button>
          <div className="time-days">
            <Roll text={String(daysAhead)} className="time-days-n" />
          </div>
          <button type="button" className="step-btn" aria-label="One day ahead" disabled={at >= end} onClick={() => step(1)}>
            +
          </button>
        </div>
        <div className="time-words">
          <p className="time-title">{ahead ? weekday(at) : `${testAhead ? 'Test time' : 'Today'}, ${weekday(now)}`}</p>
          <p className="muted small">{ahead ? `${daysAhead === 1 ? 'Day' : 'Days'} ahead. Nothing has changed yet.` : 'Drag to look ahead.'}</p>
        </div>
        {ahead && !compact && (
          <div className="time-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => preview(null)}>
              {testAhead ? `Back to ${day(now)}` : 'Back to today'}
            </button>
            <button type="button" className="btn btn-primary btn-sm" data-tour="time-go" onClick={() => {
              if (onGo) onGo(at);
              else if (commit()) onDone?.();
            }}>
              Go to {day(at)}
            </button>
          </div>
        )}
      </div>

      <div className="time-figs">
        {today.hasLent || then.hasLent ? <Figure label="Your lending is worth" now={today.lent} then={then.lent} good="up" /> : null}
        {today.hasLoan || then.hasLoan ? <Figure label="You owe" now={today.owe} then={then.owe} good="down" /> : null}
        <Figure label="In your wallet" now={today.wallet} then={then.wallet} good="up" />
      </div>

      <div className={`time-track${twoLanes ? ' time-track-2' : ''}`} style={{ '--at': pos(at), '--day': `${(DAY / (end - now)) * 100}%` } as React.CSSProperties}>
        <span className="time-ruler" aria-hidden />
        <input
          type="range"
          className="time-range"
          min={0}
          max={end - now}
          step={3 * HOUR}
          value={at - now}
          aria-label="Look ahead"
          aria-valuetext={weekday(at)}
          onChange={(e) => preview(now + Number(e.target.value))}
          style={{ '--fill': `${pos(at)}%` } as React.CSSProperties}
        />
        <span className="time-bubble" aria-hidden>
          {ahead ? day(at) : nowWord}
        </span>
        {dots.map((m) => (
          <button
            key={`${m.deadline ? 'd' : 'm'}${m.t}`}
            type="button"
            className={`time-mark${m.deadline ? ' time-mark-deadline' : ''}${at >= m.t ? ' time-mark-past' : ''}${pos(m.t) > 75 ? ' time-mark-end' : pos(m.t) < 25 ? ' time-mark-start' : ''}`}
            style={{ left: `${pos(m.t)}%` }}
            data-tour="time-mark"
            onClick={() => preview(m.t)}
            aria-label={`${m.label}: ${m.deadline ? deadline(m.t) : weekday(m.t)}`}
          >
            <span className="time-dot" />
            <span className="time-tip">
              <Glyph name={m.icon} size={13} /> {m.label} · {markWhen(m)}
            </span>
          </button>
        ))}
      </div>
      <div className="time-scale muted small">
        <span>{nowWord}</span>
        <span>{day(end)}</span>
      </div>

      <div className="time-hint">
        <p className="small">
          {next ? (
            <>
              <span className="muted">
                {nextIn} more {nextIn === 1 ? 'day' : 'days'}:
              </span>{' '}
              <strong>{nextWhat}</strong> <span className="muted">{next.deadline ? `by ${deadline(next.t)}` : `on ${day(next.t)}`}</span>
            </>
          ) : (
            <span className="muted">Nothing else of yours is due in this window.</span>
          )}
        </p>
        {next && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => preview(next.t)}>
            Jump {nextIn}d
          </button>
        )}
        {ahead && compact && (
          <button type="button" className="btn btn-primary btn-sm" data-tour="time-go" onClick={() => {
              if (onGo) onGo(at);
              else if (commit()) onDone?.();
            }}>
            Go to {day(at)}
          </button>
        )}
      </div>

      {ahead && happened.length > 0 && (
        <ol className="time-changes">
          {happened.map((e) => (
            <li key={e.id}>
              <span className="muted">{day(e.t)}</span>
              <span>{(e.note ?? e.title).replace(/\bP0\b/g, 'Project 0')}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/**
 * On every page while the test clock is ahead of real time: says so, and brings it back.
 * Going back undoes anything done while ahead, so it asks first.
 */
export function AheadBar() {
  const { real, ahead, rewind } = useStore();
  const [asking, setAsking] = useState(false);
  if (!ahead && !asking) return null;
  return (
    <>
      {ahead > 0 && (
        <div className="ahead-bar" role="status">
          <div className="ahead-in">
            <span className="kit-dot" aria-hidden />
            <p className="ahead-text">
              <strong>Test time</strong> <span>{moment(real.now)}</span>
              <span className="muted ahead-far">
                <span className="ahead-sep"> · </span>
                {aheadText(ahead)}
              </span>
            </p>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAsking(true)}>
              Back to real time
            </button>
          </div>
        </div>
      )}
      {/* Outside the header: its blur would hold a fixed popup inside it. */}
      {asking &&
        createPortal(
          <Confirm
            art="time"
            title="Back to real time"
            big={`Today, ${clock(Date.now())}`}
            confirm="Back to real time"
            onClose={() => setAsking(false)}
            onConfirm={() => !!rewind(Date.now())}
            done={{ title: 'Back to real time', text: `It’s ${moment(Date.now())}` }}
          >
            <p className="muted small">The clock goes back to now. Anything you did after you moved it on is undone.</p>
          </Confirm>,
          document.body,
        )}
    </>
  );
}
