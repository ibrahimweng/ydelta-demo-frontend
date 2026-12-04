'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId, Result, State } from '@/lib/sim/types.ts';
import { initialState } from '@/lib/sim/seed.ts';
import { advanceTo } from '@/lib/sim/engine.ts';

/** Bump when the saved shape changes, so an old save is not read into a new app. */
const KEY = 'ydelta-test-v2';
/** The test as it was just before each clock move, so the clock can go back. */
const PAST = 'ydelta-test-past-v2';
const KEEP = 40;

export interface Toast {
  id: number;
  tone: 'ok' | 'error';
  text: string;
  /** An action offered with it, such as skipping to a date. */
  action?: { label: string; run: () => void };
}

/** What an action did to your wallet: each coin that moved, by how much, and what is left. */
export interface WalletNote {
  id: number;
  lines: { asset: AssetId; delta: number; left: number }[];
}

function walletDiff(before: State, after: State): WalletNote['lines'] {
  const a = before.wallets.you ?? {};
  const b = after.wallets.you ?? {};
  const coins = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<AssetId>;
  const out: WalletNote['lines'] = [];
  for (const c of coins) {
    const delta = (b[c] ?? 0) - (a[c] ?? 0);
    if (Math.abs(delta * after.prices[c]) >= 0.005) out.push({ asset: c, delta, left: b[c] ?? 0 });
  }
  return out;
}

interface Store {
  /** The last change to your wallet, shown beside it for a moment. */
  walletNote: WalletNote | null;
  /** What every screen shows: the real state, or a preview of a later date while the time slider is held there. */
  state: State;
  /** The real state, whatever is being previewed. */
  real: State;
  /** The date being previewed, if any. */
  previewAt: number | null;
  /** Shows every screen as it would be at `t`, without moving the clock. Null goes back to now. */
  preview: (t: number | null) => void;
  /** Moves the clock to the previewed date. */
  commit: () => boolean;
  /** Runs one engine action. On success the new state is kept and saved. */
  act: (run: (s: State) => Result, done?: Omit<Toast, 'id' | 'tone'>) => boolean;
  reset: () => void;
  /** The earliest moment the clock can go back to: where this test started. */
  earliest: number;
  /** Takes the test back to `t`, a moment it has already been through. Anything done after it is undone. */
  rewind: (t: number) => State | null;
  toast: Toast | null;
  say: (t: Omit<Toast, 'id'>) => void;
  dismiss: () => void;
}

const Ctx = createContext<Store | null>(null);

function load(): State | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as State) : null;
  } catch {
    return null;
  }
}

function loadPast(): State[] {
  try {
    const raw = window.localStorage.getItem(PAST);
    return raw ? (JSON.parse(raw) as State[]) : [];
  } catch {
    return [];
  }
}

function savePast(p: State[]) {
  try {
    window.localStorage.setItem(PAST, JSON.stringify(p));
  } catch {
    // Too big for storage: going back still works until a reload.
  }
}

function save(s: State) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Private mode or storage full: the test still runs, it just won't survive a reload.
  }
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initialState);
  const [toast, setToast] = useState<Toast | null>(null);
  const [previewAt, setPreviewAt] = useState<number | null>(null);
  const [walletNote, setWalletNote] = useState<WalletNote | null>(null);
  const [previewState, setPreviewState] = useState<State | null>(null);
  const seq = useRef(0);
  const ref = useRef(state);
  ref.current = state;
  /** Each previewed moment, worked out once: dragging back and forth reuses them. */
  const cache = useRef(new Map<number, State>());
  const past = useRef<State[]>([]);
  const [earliest, setEarliest] = useState(() => initialState().now);

  // The saved test, if there is one, after the first paint so server and browser agree.
  useEffect(() => {
    const saved = load();
    // Jobs always run on their own now that there is no Keeper tab.
    if (saved) setState({ ...saved, keeperAuto: true });
    past.current = loadPast();
    setEarliest(past.current[0]?.now ?? (saved ?? ref.current).now);
  }, []);

  const say = useCallback((t: Omit<Toast, 'id'>) => {
    seq.current += 1;
    setToast({ ...t, id: seq.current });
  }, []);

  const act = useCallback<Store['act']>(
    (run, done) => {
      if (previewRef.current !== null) {
        say({ tone: 'error', text: 'You are looking ahead. Go to that date, or back to today, first.' });
        return false;
      }
      const r = run(ref.current);
      if (!r.ok) {
        say({ tone: 'error', text: r.error });
        return false;
      }
      const lines = walletDiff(ref.current, r.state);
      if (lines.length) {
        seq.current += 1;
        setWalletNote({ id: seq.current, lines });
      }
      if (r.state.now > ref.current.now) {
        // Keep where the clock was, so it can come back here.
        past.current = [...past.current, ref.current].slice(-KEEP);
        savePast(past.current);
        setEarliest(past.current[0].now);
      }
      ref.current = r.state;
      cache.current.clear();
      setState(r.state);
      save(r.state);
      if (done) say({ tone: 'ok', ...done });
      return true;
    },
    [say],
  );

  const previewRef = useRef<number | null>(null);
  previewRef.current = previewAt;

  const preview = useCallback((t: number | null) => {
    if (t === null || t <= ref.current.now) {
      setPreviewAt(null);
      setPreviewState(null);
      return;
    }
    let s = cache.current.get(t);
    if (!s) {
      const r = advanceTo(ref.current, t);
      if (!r.ok) return;
      s = r.state;
      cache.current.set(t, s);
    }
    setPreviewAt(t);
    setPreviewState(s);
  }, []);

  const commit = useCallback(() => {
    const t = previewRef.current;
    if (t === null) return false;
    previewRef.current = null;
    setPreviewAt(null);
    setPreviewState(null);
    return act((st) => advanceTo(st, t));
  }, [act]);

  const rewind = useCallback((t: number) => {
    const p = past.current;
    let i = -1;
    for (let k = 0; k < p.length; k++) if (p[k].now <= t) i = k;
    if (i < 0 || t >= ref.current.now) return null;
    let next = p[i];
    if (t > next.now) {
      const r = advanceTo(next, t);
      if (!r.ok) return null;
      next = r.state;
    }
    past.current = p.slice(0, i).concat(t > p[i].now ? [p[i]] : []);
    savePast(past.current);
    setEarliest(past.current[0]?.now ?? next.now);
    cache.current.clear();
    setPreviewAt(null);
    setPreviewState(null);
    ref.current = next;
    setState(next);
    save(next);
    return next;
  }, []);

  const reset = useCallback(() => {
    const fresh = initialState();
    past.current = [];
    savePast([]);
    setEarliest(fresh.now);
    cache.current.clear();
    setPreviewAt(null);
    setPreviewState(null);
    ref.current = fresh;
    setState(fresh);
    save(fresh);
    say({ tone: 'ok', text: 'Started over with a fresh test wallet.' });
  }, [say]);

  const value = useMemo(
    () => ({ state: previewState ?? state, real: state, previewAt, preview, commit, act, reset, toast, say, dismiss: () => setToast(null), walletNote, earliest, rewind }),
    [state, previewState, previewAt, preview, commit, act, reset, toast, say, walletNote, earliest, rewind],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
