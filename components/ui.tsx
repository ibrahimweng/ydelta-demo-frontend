'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HINTS } from '@/lib/hints';
import { docLink } from '@/lib/docs';
import type { AssetId } from '@/lib/sim/types.ts';
import { UNIT } from '@/lib/sim/engine.ts';
import { useStore } from './store';
import type { ArtKind } from './art';
import { ActionArt } from './action-art';
import { Glyph } from './glyph';

const COIN: Record<AssetId, { mark: string; bg: string; fg: string }> = {
  USDC: { mark: '$', bg: '#2775ca', fg: '#fff' },
  SOL: { mark: '≡', bg: 'linear-gradient(135deg,#9945ff,#14f195)', fg: '#fff' },
  BTC: { mark: '₿', bg: '#f7931a', fg: '#fff' },
  JITOSOL: { mark: 'J', bg: '#1f9b74', fg: '#fff' },
};

export function Coin({ asset, size = 20 }: { asset: AssetId; size?: number }) {
  const c = COIN[asset];
  return (
    <span className="coin" aria-hidden style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * 0.55 }}>
      {c.mark}
    </span>
  );
}

export const unit = (a: AssetId) => UNIT[a];

/** A row of choices where one is on. */
export function Choices<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: React.ReactNode; hint?: React.ReactNode; disabled?: boolean }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          disabled={o.disabled}
          className="choice"
          onClick={() => onChange(o.value)}
        >
          <span className="choice-label">{o.label}</span>
          {o.hint && <span className="choice-hint">{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

/** A money box: the number, the unit, a Max button, and a line under it. */
export function AmountField({
  value,
  onChange,
  asset,
  max,
  note,
  label,
  id,
}: {
  value: string;
  onChange: (v: string) => void;
  asset: AssetId;
  max?: number;
  note?: React.ReactNode;
  label: string;
  id: string;
}) {
  return (
    <div className="field">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      <div className="amount">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          placeholder="0"
        />
        {max !== undefined && (
          <button type="button" className="max" onClick={() => onChange(trim(max))}>
            Max
          </button>
        )}
        <span className="amount-unit">
          <Coin asset={asset} size={18} />
          {unit(asset)}
        </span>
      </div>
      {note && <p className="field-note">{note}</p>}
    </div>
  );
}

/** A number as typed: no trailing zeros, at most 6 decimals. */
export function trim(n: number): string {
  return String(Math.floor(n * 1e6) / 1e6);
}

/** A small fold: a quiet button that opens the extra lines below it, softly. */
export function Fold({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mini-fold">
      <button type="button" className="mini-fold-head" aria-expanded={open} onClick={() => setOpen((x) => !x)}>
        {label}
        <Glyph name="chevron-down" size={16} />
      </button>
      <div className={`fold${open ? ' is-open' : ''}`}>
        <div className="fold-in">
          <div className="mini-fold-body">{children}</div>
        </div>
      </div>
    </div>
  );
}

/** A label and its value, lined up. A changed value counts to its new figure and the row glows briefly. */
export function Line({ label, value, strong, tone }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; tone?: 'pos' | 'warn' }) {
  const text = typeof value === 'string' ? value : null;
  const flash = useFlash(text);
  return (
    <div className={`line${strong ? ' line-strong' : ''}${flash ? ` line-flash-${flash % 2}` : ''}`}>
      <span>{label}</span>
      <span className={tone ? `tone-${tone}` : undefined}>{text !== null ? <Roll text={text} /> : value}</span>
    </div>
  );
}

/** Counts up each time `key` changes after the first render; 0 until then. */
export function useFlash(key: string | null) {
  const [n, setN] = useState(0);
  const first = useRef(key);
  useEffect(() => {
    if (key === first.current) return;
    first.current = key;
    setN((x) => x + 1);
  }, [key]);
  return n;
}

const NUM = /\d[\d,]*(?:\.\d+)?/g;
const skeleton = (t: string) => t.replace(NUM, '#');
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Text whose numbers count to their new values when it changes. Only when the
 * words around the numbers stay the same; otherwise it simply swaps.
 */
export function Roll({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  const now = useRef(text);
  useEffect(() => {
    const from = now.current;
    if (from === text) return;
    const a = from.match(NUM) ?? [];
    const b = text.match(NUM) ?? [];
    if (skeleton(from) !== skeleton(text) || a.length !== b.length || !b.length || reducedMotion()) {
      now.current = text;
      setShown(text);
      return;
    }
    const parts = text.split(NUM);
    const num = (t: string) => Number(t.replace(/,/g, ''));
    const fmt = b.map((t, i) => ({ dec: (t.split('.')[1] ?? '').length, group: t.includes(',') || a[i].includes(',') }));
    const t0 = performance.now();
    let raf = 0;
    const tick = (at: number) => {
      const k = Math.min(1, (at - t0) / 420);
      const e = 1 - Math.pow(1 - k, 3);
      let out = parts[0];
      b.forEach((t, i) => {
        const v = num(a[i]) + (num(t) - num(a[i])) * e;
        out += v.toLocaleString('en-US', { minimumFractionDigits: fmt[i].dec, maximumFractionDigits: fmt[i].dec, useGrouping: fmt[i].group }) + parts[i + 1];
      });
      const next = k < 1 ? out : text;
      now.current = next;
      setShown(next);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [text]);
  return <>{shown}</>;
}

/** A step that rounds a slider to a tidy figure for its range. */
const tidyStep = (max: number) => (max > 0 ? Math.pow(10, Math.floor(Math.log10(max)) - 2) : 1);

/**
 * The amount in the summary card: typed, or picked with the slider. The slider
 * runs from 0 to `max`, the most this action can take right now.
 */
export function AmountSlider({
  id,
  label,
  value,
  onChange,
  asset,
  max,
  note,
  tour,
}: {
  id: string;
  label: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  asset: AssetId;
  max: number;
  note?: React.ReactNode;
  tour?: string;
}) {
  const n = Number(value.replace(/,/g, '')) || 0;
  const step = tidyStep(max);
  const fill = max > 0 ? Math.min(100, (n / max) * 100) : 0;
  return (
    <div className="amt" data-tour={tour}>
      <label htmlFor={id} className="summary-kicker">
        {label}
      </label>
      <div className="amt-row">
        <input
          id={id}
          className="amt-input"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, ''))}
          placeholder="0"
        />
        <span className="amount-unit">
          <Coin asset={asset} size={18} />
          {unit(asset)}
        </span>
      </div>
      <div className="amt-track">
        <input
          type="range"
          className="amt-range"
          min={0}
          max={max > 0 ? max : 1}
          step="any"
          value={Math.min(n, max)}
          disabled={max <= 0}
          aria-label={typeof label === 'string' ? label : 'Amount'}
          style={{ '--fill': `${fill}%` } as React.CSSProperties}
          onChange={(e) => {
            const v = Number(e.target.value);
            const dec = Math.max(0, -Math.round(Math.log10(step)));
            onChange(trim(v >= max - step / 2 ? max : Number((Math.round(v / step) * step).toFixed(dec))));
          }}
        />
        <button type="button" className="max" disabled={max <= 0} onClick={() => onChange(trim(max))}>
          Max
        </button>
      </div>
      {note && <p className="field-note">{note}</p>}
    </div>
  );
}

/** What the done view shows: what you did, the figure that matters, and the facts behind it. */
export interface Done {
  title: string;
  /** The one figure, shown largest. */
  amount?: React.ReactNode;
  /** One short line under the figure. */
  text?: React.ReactNode;
  /** The facts, as label and value. */
  rows?: { label: React.ReactNode; value: React.ReactNode }[];
}

/** The one popup: shows what is about to happen, asks, and then says it is done. */
export function Confirm({
  title,
  children,
  confirm,
  onConfirm,
  onClose,
  art,
  big,
  done,
  doneAction,
}: {
  title: string;
  children?: React.ReactNode;
  confirm: string;
  /** Does it. Returns whether it worked; when it did, the popup turns into its done view. */
  onConfirm: () => boolean | void;
  onClose: () => void;
  art?: ArtKind;
  /** The one figure that matters, shown large under the title. */
  big?: React.ReactNode;
  done?: Done;
  doneAction?: { label: string; run: () => void };
}) {
  const ok = useRef<HTMLButtonElement>(null);
  const [phase, setPhase] = useState<'ask' | 'done'>('ask');
  useEffect(() => {
    ok.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, phase]);
  // The done view stays until it is closed: nothing disappears on its own.
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dialog${phase === 'done' ? ' dialog-done' : ''}`} role="dialog" aria-modal="true" aria-labelledby="confirm-title">
        {art && (
          <div className="dialog-art">
            <ActionArt kind={art} done={phase === 'done'} />
          </div>
        )}
        {phase === 'ask' ? (
          <>
            <div className="dialog-head">
              <h2 id="confirm-title">{title}</h2>
              {big && <p className="dialog-big">{big}</p>}
            </div>
            {children && <div className="dialog-body">{children}</div>}
            <div className="dialog-actions">
              <button type="button" className="btn btn-ghost" onClick={onClose}>
                Cancel
              </button>
              <button
                ref={ok}
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  const r = onConfirm();
                  if (r !== false && done) setPhase('done');
                  else onClose();
                }}
              >
                {confirm}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="dialog-head dialog-head-done">
              <h2 id="confirm-title">{done!.title}</h2>
              {done!.amount && <p className="dialog-amount">{done!.amount}</p>}
              {done!.text && <p className="dialog-done-text">{done!.text}</p>}
            </div>
            {done!.rows && done!.rows.length > 0 && (
              <dl className="dialog-facts">
                {done!.rows.map((r, i) => (
                  <div key={i}>
                    <dt>{r.label}</dt>
                    <dd>{r.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="dialog-done-actions">
              <button ref={ok} type="button" className="btn btn-primary" onClick={onClose}>
                Done
              </button>
              {doneAction && (
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    onClose();
                    doneAction.run();
                  }}
                >
                  {doneAction.label} <Glyph name="arrow-right" size={14} />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The message after an action, with an optional next step. Goes on its own. */
export function ToastView() {
  const { toast, dismiss } = useStore();
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(dismiss, toast.action ? 9000 : 5000);
    return () => window.clearTimeout(t);
  }, [toast, dismiss]);
  if (!toast) return null;
  return (
    <div className={`toast toast-${toast.tone}`} role="status" key={toast.id}>
      <span className="toast-mark" aria-hidden>
        {toast.tone === 'ok' ? <Glyph name="check" size={14} /> : <Glyph name="info" size={14} />}
      </span>
      <span className="toast-text">{toast.text}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action!.run();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast-close" aria-label="Close" onClick={dismiss}>
        ×
      </button>
    </div>
  );
}

/**
 * A ? beside a heading, label or column. Hover to read; click (or tap) to
 * keep it open. The text comes from lib/hints.ts by key, or from children.
 * "Read more" opens the matching docs section once DOCS_URL is set.
 * It is read out as "About {label}": the `label` prop, else the tip's own label.
 */
export function Hint({ tip, label, children }: { tip?: string; label?: string; children?: React.ReactNode }) {
  const h = tip ? HINTS[tip] : undefined;
  const text = h?.text ?? children;
  const name = label ?? h?.label;
  const more = h ? docLink(h.doc) : null;
  const btn = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const [hover, setHover] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState<{ x: number; y: number; below: boolean } | null>(null);
  const leave = useRef<number>(0);
  const open = (hover || pinned) && !!text;

  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect();
    const below = r.top < 160;
    const x = Math.min(Math.max(r.left + r.width / 2, 140), window.innerWidth - 140);
    setPos({ x, y: below ? r.bottom + 8 : r.top - 8, below });
  }, [open]);

  useEffect(() => {
    if (!pinned) return;
    const away = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btn.current?.contains(t) || card.current?.contains(t)) return;
      setPinned(false);
      setHover(false);
    };
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (setPinned(false), setHover(false));
    const scroll = () => (setPinned(false), setHover(false));
    document.addEventListener('mousedown', away);
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', scroll, true);
    return () => {
      document.removeEventListener('mousedown', away);
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [pinned]);

  const enter = () => {
    window.clearTimeout(leave.current);
    setHover(true);
  };
  const out = () => {
    leave.current = window.setTimeout(() => setHover(false), 120);
  };

  return (
    <>
      <span
        ref={btn}
        className={`hint${open ? ' is-open' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={name ? `About ${name}` : 'About this figure'}
        aria-expanded={open}
        onMouseEnter={enter}
        onMouseLeave={out}
        onFocus={enter}
        onBlur={out}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setPinned((p) => !p);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setPinned((p) => !p);
          }
        }}
      >
        ?
      </span>
      {open &&
        pos &&
        createPortal(
          <span
            ref={card}
            className={`hint-card${pos.below ? ' below' : ''}`}
            role="tooltip"
            style={{ left: pos.x, top: pos.y }}
            onMouseEnter={enter}
            onMouseLeave={out}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
          >
            <span className="hint-card-text">{text}</span>
            {more && (
              <a className="hint-more" href={more} target="_blank" rel="noreferrer">
                Read more <Glyph name="arrow-right" size={13} />
              </a>
            )}
          </span>,
          document.body,
        )}
    </>
  );
}

// ─── Table or cards ─────────────────────────────────────────────────────

export type Layout = 'grid' | 'list';

/** A list's layout, remembered per list in this browser. */
export function useLayout(key: string, start: Layout = 'list'): [Layout, (l: Layout) => void] {
  const [l, setL] = useState<Layout>(start);
  useEffect(() => {
    try {
      const v = window.localStorage.getItem(key);
      setL(v === 'grid' || v === 'list' ? v : start);
    } catch {}
  }, [key, start]);
  return [
    l,
    (x) => {
      setL(x);
      try {
        window.localStorage.setItem(key, x);
      } catch {}
    },
  ];
}

/** The switch between Cards and Table, after Aave's. */
export function LayoutToggle({ value, onChange }: { value: Layout; onChange: (l: Layout) => void }) {
  return (
    <div className="layout-toggle" role="radiogroup" aria-label="Show as">
      <button type="button" role="radio" aria-checked={value === 'grid'} aria-label="Cards" title="Cards" onClick={() => onChange('grid')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
        </svg>
      </button>
      <button type="button" role="radio" aria-checked={value === 'list'} aria-label="Table" title="Table" onClick={() => onChange('list')}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="3.5" y="4" width="5" height="5" rx="1.5" />
          <rect x="3.5" y="15" width="5" height="5" rx="1.5" />
          <path d="M12 6.5h8.5M12 17.5h8.5" />
        </svg>
      </button>
    </div>
  );
}

/**
 * One item as a box: what it is, the one figure, a few facts, and its actions.
 * The box opens the item; buttons inside it act on their own.
 */
export function Box({
  asset,
  title,
  sub,
  label,
  figure,
  tone,
  facts,
  onOpen,
  tour,
  flag,
  children,
}: {
  asset: AssetId;
  title: React.ReactNode;
  sub: React.ReactNode;
  label: React.ReactNode;
  figure: React.ReactNode;
  tone?: 'pos' | 'neg' | 'warn';
  facts: [React.ReactNode, React.ReactNode, ('pos' | 'neg' | 'warn')?][];
  onOpen?: () => void;
  tour?: string;
  /** A short tag at the top right, such as Due now. */
  flag?: { text: string; tone: 'pos' | 'neg' | 'warn' };
  children?: React.ReactNode;
}) {
  const open = onOpen
    ? {
        role: 'button',
        tabIndex: 0,
        onClick: (e: React.MouseEvent) => {
          if ((e.target as HTMLElement).closest('button, input, a, .box-more')) return;
          onOpen();
        },
        onKeyDown: (e: React.KeyboardEvent) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) onOpen();
        },
      }
    : {};
  return (
    <div className={`vbox box${onOpen ? ' box-open' : ''}`} data-tour={tour} {...open}>
      <span className="vbox-top">
        <Coin asset={asset} size={24} />
        <span className="vbox-name">
          <strong>{title}</strong>
          <span>{sub}</span>
        </span>
        {flag && <span className={`box-flag tone-${flag.tone}`}>{flag.text}</span>}
      </span>
      <span className="vbox-main">
        <span className="vbox-label">{label}</span>
        <span className={`vbox-figure${tone ? ` tone-${tone}` : ''}`}>{figure}</span>
      </span>
      <span className="vbox-facts">
        {facts.map(([k, v, t], i) => (
          <span key={i}>
            <span>{k}</span>
            <strong className={t ? `tone-${t}` : undefined}>{v}</strong>
          </span>
        ))}
      </span>
      {children && <div className="box-actions">{children}</div>}
    </div>
  );
}
