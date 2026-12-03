'use client';

import { keeperActions, runKeeperAction, setKeeperAuto } from '@/lib/sim/engine.ts';
import { YOU, walletDollars } from '@/lib/views';
import { money } from '@/lib/format';
import { MoveButtons } from './moves';
import { useStore } from './store';

/** What each kind of job is, in a few plain words. */
const KIND: Record<string, string> = {
  reading: 'Routine',
  'pay-queue': 'Pay lenders who asked to leave',
  place: 'Put waiting money to work',
  renew: 'Renew a loan',
  liquidate: 'Sell what a borrower put up',
  settle: 'Close an overdue loan',
};

/**
 * Pro: the keeper. Anyone can run the protocol's routine jobs and earn a fee
 * for each. yDelta runs a service that does them as soon as they are due;
 * stop it to do them yourself.
 */
export function Keeper() {
  const { state: s, act } = useStore();
  const jobs = keeperActions(s);
  const earned = s.youKeeper ?? 0;

  const run = (key: string, reward: string) =>
    act(
      (st) => {
        const before = walletDollars(st);
        const r = runKeeperAction(st, key, YOU);
        if (!r.ok) return r;
        r.state.youKeeper = (st.youKeeper ?? 0) + Math.max(0, walletDollars(r.state) - before);
        return r;
      },
      { text: `Done. The job ran${reward ? ` and paid you ${reward}` : ''}.` },
    );

  return (
    <section className="pro-page" aria-labelledby="keeper-title">
      <div className="money-head">
        <h2 id="keeper-title" className="panel-title">
          Keeper
          <span className="panel-sub">Anyone can run the protocol&apos;s routine jobs, and earn a fee for each one.</span>
        </h2>
        <div className="stats">
          <div className="stat">
            <span className="stat-label">You&apos;ve earned</span>
            <span className="stat-value tone-pos">{money(earned, 'USDC')}</span>
          </div>
          <div className="stat">
            <span className="stat-label">Jobs waiting</span>
            <span className="stat-value">{jobs.length}</span>
          </div>
        </div>
      </div>

      <div className="keeper-grid">
        <div className="card">
          <p className="card-title">Automatic service</p>
          <p className="muted">
            {s.keeperAuto
              ? 'On. yDelta runs every job as soon as it is due, so nothing waits. Turn it off to run them yourself.'
              : 'Off. Jobs now wait for someone to run them. Whoever does earns the fee.'}
          </p>
          <div className="card-actions">
            <button
              type="button"
              className={`btn ${s.keeperAuto ? 'btn-primary' : 'btn-ghost'}`}
              data-tour="keeper-auto"
              onClick={() =>
                act((st) => setKeeperAuto(st, !st.keeperAuto), {
                  text: s.keeperAuto ? 'The automatic service is off. Jobs will wait for you.' : 'The automatic service is back on.',
                })
              }
            >
              {s.keeperAuto ? 'Turn it off' : 'Turn it back on'}
            </button>
          </div>
        </div>
        <div className="card" data-tour="keeper-work">
          <p className="card-title">Make something happen</p>
          <p className="muted">Jobs come from time passing and prices moving. Drop a price to push loans past their limit, or move time on.</p>
          <MoveButtons compact />
        </div>
      </div>

      <div className="group">
        <h3 className="group-title">Jobs you can run now</h3>
        {jobs.length ? (
          <div className="jobs" data-tour="keeper-jobs">
            {jobs.map((j) => {
              const reward = j.reward > 0 ? money(j.reward, j.asset) : '';
              return (
                <div key={j.key} className="job">
                  <div>
                    <p className="job-kind">{KIND[j.kind] ?? j.kind}</p>
                    <p>
                      {j.title} <span className="muted">· {j.target}</span>
                    </p>
                    <p className="muted small">{j.why}</p>
                  </div>
                  <div className="job-pay">
                    <span className={reward ? 'tone-pos' : 'muted'}>{reward ? `pays ${reward}` : 'no fee'}</span>
                    <button type="button" className="btn btn-primary btn-sm" data-tour="keeper-run" onClick={() => run(j.key, reward)}>
                      Run
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="empty-line">
            {s.keeperAuto ? 'Nothing waiting: the automatic service has run everything that was due.' : 'Nothing is due yet. Drop a price or move time on above.'}
          </p>
        )}
      </div>
    </section>
  );
}
