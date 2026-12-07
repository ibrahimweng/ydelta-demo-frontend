'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { AssetId, Result, State } from '@/lib/sim/types.ts';
import { initialState } from '@/lib/sim/seed.ts';
import { advanceTo } from '@/lib/sim/engine.ts';
import { DAY } from '@/lib/sim/rates.ts';

/** Bump when the saved shape changes, so an old save is not read into a new app. */
const KEY = 'ydelta-test-v3';
/** The test as it was just before each jump ahead, so the clock can come back. */
const PAST = 'ydelta-test-past-v3';
/** Saves from before the test ran on real time. */
const OLD = ['ydelta-test-v2', 'ydelta-test-past-v2'];
const KEEP = 20;
/** Away longer than this, and the test starts over. */
const STALE = 30 * DAY;
const MINUTE = 60_000;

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
  /** How far the test clock is ahead of real time, in ms. 0 on real time. */
  ahead: number;
  /** The date being previewed, if any. */
  previewAt: number | null;
  /** Shows every screen as it would be at `t`, without moving the clock. Null goes back to now. */
  preview: (t: number | null) => void;
  /** Moves the clock to the previewed date. */
  commit: () => boolean;
  /** Runs one engine action at the time it is made. On success the new state is kept and saved. */
  act: (run: (s: State) => Result, done?: Omit<Toast, 'id' | 'tone'>) => boolean;
  reset: () => void;
  /** Takes the test clock back to `t`, but never before real time. Anything done after it is undone. */
  rewind: (t: number) => State | null;
  toast: Toast | null;
  say: (t: Omit<Toast, 'id'>) => void;
  dismiss: () => void;
}

const Ctx = createContext<Store | null>(null);

interface Saved {
  /** Real time when it was saved. */
  savedAt: number;
  state: State;
}

function load(): Saved | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as Saved) : null;
    return saved && typeof saved.savedAt === 'number' && saved.state ? saved : null;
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
    window.localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), state: s } satisfies Saved));
  } catch {
    // Private mode or storage full: the test still runs, it just won't survive a reload.
  }
}

/** Moves the test on to `t`, however many steps that takes. */
function catchUp(s: State, t: number): State {
  let cur = s;
  for (let i = 0; i < 50 && cur.now < t; i++) {
    const r = advanceTo(cur, t);
    if (!r.ok || r.state.now <= cur.now) break;
    cur = r.state;
  }
  return cur;
}

/** The test moved on to where its clock should be now: real time, plus any jump ahead. */
function sync(s: State): State {
  const real = Date.now();
  const next = catchUp(s, real + (s.ahead ?? 0));
  const gap = next.now - real;
  const ahead = gap < MINUTE ? 0 : gap;
  return next === s && ahead === (s.ahead ?? 0) ? s : { ...next, ahead };
}

/** A new test, open at the real time. */
function fresh(): State {
  const t = Date.now();
  return { ...catchUp(initialState(t), t), ahead: 0 };
}

/** The first moment saved and the latest ones: the first is how the clock gets back to real time. */
const trim = (p: State[]) => (p.length > KEEP ? [p[0], ...p.slice(-(KEEP - 1))] : p);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  // A fixed sample until the browser has the real time. Nothing shows before then, so no screen
  // ever shows a date that is not the visitor's own.
  const [state, setState] = useState<State>(initialState);
  const [ready, setReady] = useState(false);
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
  const previewRef = useRef<number | null>(null);
  previewRef.current = previewAt;

  const say = useCallback((t: Omit<Toast, 'id'>) => {
    seq.current += 1;
    setToast({ ...t, id: seq.current });
  }, []);

  const keep = useCallback((s: State) => {
    ref.current = s;
    cache.current.clear();
    setState(s);
    save(s);
  }, []);

  // Opening the app: the saved test, caught up to now as a real account would be, or a fresh one.
  useEffect(() => {
    try {
      for (const k of OLD) window.localStorage.removeItem(k);
    } catch {}
    const saved = load();
    if (saved && Date.now() - saved.savedAt <= STALE) {
      // Jobs always run on their own now that there is no Keeper tab.
      keep(sync({ ...saved.state, keeperAuto: true }));
      past.current = loadPast();
    } else {
      keep(fresh());
      past.current = [];
      savePast([]);
      if (saved) say({ tone: 'ok', text: 'It’s been over 30 days, so you have a fresh test wallet.' });
    }
    setReady(true);
  }, [keep, say]);

  // The clock runs while the app is open. Each tick lands on the turn of the minute, so the time shown is never behind.
  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    const tick = () => {
      const next = sync(ref.current);
      if (next !== ref.current) keep(next);
      const t = Date.now() + (ref.current.ahead ?? 0);
      timer = window.setTimeout(tick, MINUTE - (t % MINUTE) + 50);
    };
    const onShow = () => {
      if (document.visibilityState !== 'visible') return;
      window.clearTimeout(timer);
      tick();
    };
    tick();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [ready, keep]);

  const act = useCallback<Store['act']>(
    (run, done) => {
      if (previewRef.current !== null) {
        say({ tone: 'error', text: 'You are looking ahead. Go to that date, or back to today, first.' });
        return false;
      }
      // Every action happens at the moment it is made: real time, or test time when ahead.
      const base = sync(ref.current);
      const r = run(base);
      if (!r.ok) {
        say({ tone: 'error', text: r.error });
        return false;
      }
      let next = r.state;
      if (next.now > base.now) {
        // The clock was moved on, ahead of real time. Keep where it was, so it can come back.
        next = { ...next, ahead: (base.ahead ?? 0) + (next.now - base.now) };
        past.current = trim([...past.current, base]);
        savePast(past.current);
      }
      const lines = walletDiff(base, next);
      if (lines.length) {
        seq.current += 1;
        setWalletNote({ id: seq.current, lines });
      }
      keep(next);
      if (done) say({ tone: 'ok', ...done });
      return true;
    },
    [say, keep],
  );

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

  const rewind = useCallback(
    (t: number) => {
      const real = Date.now();
      const to = Math.max(t, real);
      const cur = sync(ref.current);
      if (to >= cur.now) return null;
      const p = past.current;
      let i = -1;
      for (let k = 0; k < p.length; k++) if (p[k].now <= to) i = k;
      if (i < 0) {
        say({ tone: 'error', text: 'This jump can’t be undone. Start over from Wallet to get back to real time.' });
        return null;
      }
      const caught = catchUp(p[i], to);
      const gap = to - real;
      const next = { ...caught, ahead: gap < MINUTE ? 0 : gap };
      past.current = next.ahead ? p.slice(0, i).concat(to > p[i].now ? [p[i]] : []) : [];
      savePast(past.current);
      setPreviewAt(null);
      setPreviewState(null);
      keep(next);
      return next;
    },
    [keep, say],
  );

  const reset = useCallback(() => {
    past.current = [];
    savePast([]);
    setPreviewAt(null);
    setPreviewState(null);
    keep(fresh());
    say({ tone: 'ok', text: 'Started over with a fresh test wallet.' });
  }, [keep, say]);

  const value = useMemo(
    () => ({ state: previewState ?? state, real: state, ahead: state.ahead ?? 0, previewAt, preview, commit, act, reset, toast, say, dismiss: () => setToast(null), walletNote, rewind }),
    [state, previewState, previewAt, preview, commit, act, reset, toast, say, walletNote, rewind],
  );
  return <Ctx.Provider value={value}>{ready ? children : null}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
