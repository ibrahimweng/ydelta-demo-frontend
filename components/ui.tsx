'use client';

import { useEffect, useRef, useState } from 'react';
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

/** A label and its value, lined up. */
export function Line({ label, value, strong, tone }: { label: React.ReactNode; value: React.ReactNode; strong?: boolean; tone?: 'pos' | 'warn' }) {
  return (
    <div className={`line${strong ? ' line-strong' : ''}`}>
      <span>{label}</span>
      <span className={tone ? `tone-${tone}` : undefined}>{value}</span>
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

/** A small "?" that shows one plain sentence. */
export function Hint({ children }: { children: React.ReactNode }) {
  return (
    <span className="hint" tabIndex={0}>
      ?<span className="hint-text" role="tooltip">{children}</span>
    </span>
  );
}
