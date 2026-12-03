'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Result, State } from '@/lib/sim/types.ts';
import { initialState } from '@/lib/sim/seed.ts';

/** Bump when the saved shape changes, so an old save is not read into a new app. */
const KEY = 'ydelta-test-v1';

export interface Toast {
  id: number;
  tone: 'ok' | 'error';
  text: string;
  /** An action offered with it, such as skipping to a date. */
  action?: { label: string; run: () => void };
}

interface Store {
  state: State;
  /** Runs one engine action. On success the new state is kept and saved. */
  act: (run: (s: State) => Result, done?: Omit<Toast, 'id' | 'tone'>) => boolean;
  reset: () => void;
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
  const seq = useRef(0);
  const ref = useRef(state);
  ref.current = state;

  // The saved test, if there is one, after the first paint so server and browser agree.
  useEffect(() => {
    const saved = load();
    if (saved) setState(saved);
  }, []);

  const say = useCallback((t: Omit<Toast, 'id'>) => {
    seq.current += 1;
    setToast({ ...t, id: seq.current });
  }, []);

  const act = useCallback<Store['act']>(
    (run, done) => {
      const r = run(ref.current);
      if (!r.ok) {
        say({ tone: 'error', text: r.error });
        return false;
      }
      ref.current = r.state;
      setState(r.state);
      save(r.state);
      if (done) say({ tone: 'ok', ...done });
      return true;
    },
    [say],
  );

  const reset = useCallback(() => {
    const fresh = initialState();
    ref.current = fresh;
    setState(fresh);
    save(fresh);
    say({ tone: 'ok', text: 'Started over with a fresh test wallet.' });
  }, [say]);

  const value = useMemo(() => ({ state, act, reset, toast, say, dismiss: () => setToast(null) }), [state, act, reset, toast, say]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside StoreProvider');
  return s;
}
