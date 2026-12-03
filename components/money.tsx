"use client";

import { useState } from "react";
import type { State } from "@/lib/sim/types.ts";
import { repay, requestWithdraw, withdrawBalance } from "@/lib/sim/engine.ts";
import { DAY } from "@/lib/sim/rates.ts";
import {
  YOU,
  deposits,
  myHistory,
  myLoans,
  paidByIfAskedNow,
  walletDollars,
  type Deposit,
  type MyLoan,
} from "@/lib/views";
import type { GlyphName } from "@/lib/glyphs";
import { TimeSlider } from "./time";
import {
  day,
  inDays,
  money,
  moment,
  parseAmount,
  pct,
  weekday,
} from "@/lib/format";
import { useStore } from "./store";
import { Glyph } from "./glyph";
import { AmountField, Coin, Confirm, Hint, Line, trim } from "./ui";

type View = "all" | "borrowing" | "lending" | "activity";

/** The same figure, said two ways: plain words in Simple, market terms in Pro. */
const WORDS = {
  total: ["Yours in total", "Net equity"],
  totalHint: [
    "Your wallet, plus what you lent, minus what you owe.",
    "Wallet + lending positions − debt, at today’s prices.",
  ],
  lent: ["Lent out", "Lending positions"],
  owe: ["You owe", "Debt"],
  putUp: ["Locked for loans", "Collateral value"],
  wallet: ["In your wallet", "Wallet"],
  collateral: ["What you put up", "Collateral"],
  lentList: ["What you lent", "Lending positions"],
  coming: ["On its way to you", "Escrow and withdrawals"],
  avgRate: ["You pay a year", "Avg. borrow APR"],
  avgEarn: ["You earn a year", "Avg. supply APY"],
  next: ["Next due", "Next maturity"],
} as const;

type Word = keyof typeof WORDS;

function sums(s: State) {
  const deps = deposits(s);
  const loans = myLoans(s);
  const lent = deps.reduce(
    (a, d) => a + (d.value + d.ready) * s.prices[d.asset],
    0,
  );
  const owed = loans.reduce((a, l) => a + l.owed * s.prices[l.asset], 0);
  const putUp = loans.reduce(
    (a, l) => a + l.loan.collateral * s.prices[l.loan.market],
    0,
  );
  const wallet = walletDollars(s);
  const earnYear = deps.reduce(
    (a, d) => a + d.value * s.prices[d.asset] * d.apr,
    0,
  );
  const payYear = loans.reduce(
    (a, l) => a + l.owed * s.prices[l.asset] * l.loan.borrowerRate,
    0,
  );
  const total = wallet + lent - owed;
  return {
    deps,
    loans,
    lent,
    owed,
    putUp,
    wallet,
    total,
    earnMonth: (earnYear - payYear) / 12,
    netApy:
      lent > 0 || owed > 0 ? (earnYear - payYear) / Math.max(1, total) : 0,
    avgEarn:
      lent > 0
        ? earnYear / deps.reduce((a, d) => a + d.value * s.prices[d.asset], 0)
        : 0,
    avgPay: owed > 0 ? payYear / owed : 0,
  };
}

const usd = (n: number) => money(n, "USDC", { cents: false });

/** How close a loan is to having what was put up sold, in words. */
function health(l: MyLoan): { word: string; tone: "ok" | "watch" | "hot" } {
  const room = l.ltv / l.loan.liqLtv;
  if (room >= 0.85) return { word: "Close to being sold", tone: "hot" };
  if (room >= 0.75) return { word: "Keep an eye on it", tone: "watch" };
  return { word: "Safe", tone: "ok" };
}

interface Need {
  key: string;
  tone: "hot" | "watch" | "good";
  icon: GlyphName;
  text: React.ReactNode;
  action?: React.ReactNode;
}

/** What needs you, most urgent first. */
function needs(
  s: State,
  data: ReturnType<typeof sums>,
  act: ReturnType<typeof useStore>["act"],
): Need[] {
  const out: Need[] = [];
  data.loans.forEach((l, i) => {
    const have = s.wallets[YOU]?.[l.asset] ?? 0;
    const repayBtn = <RepayButton l={l} small tour={i === 0} />;
    if (l.overdue) {
      out.push({
        key: `due-${l.loan.id}`,
        tone: "hot",
        icon: "hourglass",
        text: (
          <>
            <strong>{money(l.owed, l.asset)}</strong> is past due. Repay by{" "}
            {moment(l.lastDay)} or what you put up is sold.
          </>
        ),
        action: repayBtn,
      });
    } else if (l.loan.due - s.now <= 3 * DAY) {
      out.push({
        key: `soon-${l.loan.id}`,
        tone: "watch",
        icon: "calendar-clock",
        text: (
          <>
            <strong>{money(l.owed, l.asset)}</strong> is due{" "}
            {inDays(l.loan.due, s.now)}, {weekday(l.loan.due)}.
          </>
        ),
        action: repayBtn,
      });
    }
    if (health(l).tone === "hot") {
      out.push({
        key: `risk-${l.loan.id}`,
        tone: "hot",
        icon: "gauge",
        text: (
          <>
            The {money(l.loan.collateral, l.loan.market)} you put up is close to
            being sold. Repay to keep it.
          </>
        ),
        action: l.overdue ? undefined : repayBtn,
      });
    }
    if (have < l.owed - 1e-6 && l.loan.due - s.now <= 7 * DAY) {
      out.push({
        key: `short-${l.loan.id}`,
        tone: "watch",
        icon: "wallet",
        text: (
          <>
            Your wallet has {money(have, l.asset)}. This loan needs{" "}
            {money(l.owed, l.asset)}.
          </>
        ),
      });
    }
  });
  for (const d of data.deps) {
    if (d.ready > 1e-6) {
      out.push({
        key: `ready-${d.vault.id}`,
        tone: "good",
        icon: "coins",
        text: (
          <>
            <strong>{money(d.ready, d.asset)}</strong> is ready to move to your
            wallet.
          </>
        ),
        action: (
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              act((st) => withdrawBalance(st, d.vault.id, YOU), {
                text: `Done. ${money(d.ready, d.asset)} is in your wallet.`,
              })
            }
          >
            Move to wallet
          </button>
        ),
      });
    }
  }
  const rank = { hot: 0, watch: 1, good: 2 };
  return out.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

export function Money({
  go,
  pro,
}: {
  go: (tab: "lend" | "borrow") => void;
  pro: boolean;
}) {
  const { state: s, act } = useStore();
  const [view, setView] = useState<View>("all");
  const w = (k: Word) => WORDS[k][pro ? 1 : 0];
  const data = sums(s);
  const history = myHistory(s);
  const list = needs(s, data, act);
  const any = data.deps.length > 0 || data.loans.length > 0;
  const nextLoan = data.loans.find((l) => !l.overdue);

  const VIEWS: { id: View; label: string; n?: number }[] = [
    { id: "all", label: "All" },
    { id: "borrowing", label: "Borrowing", n: data.loans.length },
    { id: "lending", label: "Lending", n: data.deps.length },
    { id: "activity", label: "Activity" },
  ];

  return (
    <section className="money dash" aria-labelledby="money-title">
      <div className="dash-head">
        <div>
          <h2 id="money-title" className="panel-title">
            Dashboard
          </h2>
          <p className="muted">{status(list, any)}</p>
        </div>
        <div className="dash-total">
          <span className="stat-label">
            {w("total")} <Hint>{w("totalHint")}</Hint>
          </span>
          <span className="dash-total-n">{money(data.total, "USDC")}</span>
          {any && (
            <span className={`small ${data.earnMonth > 0 ? "pos" : "muted"}`}>
              {pro
                ? `${(data.netApy * 100).toFixed(2)}% net APY`
                : data.earnMonth >= 0
                  ? `Making ${money(data.earnMonth, "USDC")} a month`
                  : `Paying ${money(-data.earnMonth, "USDC")} a month in interest`}
            </span>
          )}
        </div>
      </div>

      <div className="seg" role="tablist" aria-label="Show">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            aria-selected={view === v.id}
            onClick={() => setView(v.id)}
          >
            {v.label}
            {v.n ? <span className="seg-n">{v.n}</span> : null}
          </button>
        ))}
      </div>

      {view === "all" && (
        <>
          <div className="tiles">
            <Tile label={w("wallet")} value={usd(data.wallet)} icon="wallet" />
            <Tile
              label={w("lent")}
              value={usd(data.lent)}
              icon="arrow-up-right"
            />
            <Tile
              label={w("owe")}
              value={usd(data.owed)}
              icon="arrow-down-left"
            />
            <Tile label={w("putUp")} value={usd(data.putUp)} icon="lock" />
            {any && (
              <Tile
                label={
                  pro
                    ? "Net APY"
                    : data.earnMonth < 0
                      ? "Interest you pay a month"
                      : "Interest you make a month"
                }
                value={
                  pro
                    ? `${(data.netApy * 100).toFixed(2)}%`
                    : money(Math.abs(data.earnMonth), "USDC")
                }
                icon={data.earnMonth < 0 ? "trending-down" : "trending-up"}
                tone={
                  pro
                    ? data.netApy > 0
                      ? "pos"
                      : data.netApy < 0
                        ? "neg"
                        : undefined
                    : data.earnMonth > 0
                      ? "pos"
                      : undefined
                }
                sub={
                  pro
                    ? undefined
                    : data.earnMonth < 0
                      ? "Your loan costs more than your lending earns"
                      : undefined
                }
              />
            )}
          </div>

          {any && (
            <div className="needs" aria-label="Needs you">
              <h3 className="group-title">
                Needs you{" "}
                {list.length > 0 && (
                  <span className="seg-n">{list.length}</span>
                )}
              </h3>
              {list.length ? (
                <ul>
                  {list.map((n) => (
                    <li key={n.key} className={`need need-${n.tone}`}>
                      <span className="need-icon">
                        <Glyph name={n.icon} size={16} />
                      </span>
                      <p>{n.text}</p>
                      {n.action}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="need need-none">
                  <span className="need-icon">
                    <Glyph name="check" size={16} />
                  </span>
                  All good. Nothing needs you right now.
                </p>
              )}
            </div>
          )}

          {any && <TimeSlider />}

          {!any && (
            <div className="empty">
              <p>
                Your loans, what you lent and what&apos;s coming back to you
                will show here.
              </p>
              <div className="empty-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => go("lend")}
                >
                  Lend
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => go("borrow")}
                >
                  Borrow
                </button>
              </div>
            </div>
          )}

          {any && (
            <div className="dash-grid">
              <Panel
                title={w("collateral")}
                more={
                  data.loans.length ? () => setView("borrowing") : undefined
                }
              >
                {data.loans.length ? (
                  data.loans.map((l) => {
                    const h = health(l);
                    return (
                      <div key={l.loan.id} className="row">
                        <Coin asset={l.loan.market} size={24} />
                        <div className="row-main">
                          <strong>
                            {money(l.loan.collateral, l.loan.market)}
                          </strong>
                          <span className="muted small">
                            {usd(l.loan.collateral * s.prices[l.loan.market])} ·
                            for {money(l.owed, l.asset)} {pro ? "debt" : "owed"}
                          </span>
                        </div>
                        <div className="row-end">
                          <span className={`pill pill-${h.tone}`}>
                            {pro
                              ? `LTV ${Math.round(l.ltv * 100)}% / ${Math.round(l.loan.liqLtv * 100)}%`
                              : h.word}
                          </span>
                          <div className="bar bar-mini" aria-hidden>
                            <span
                              style={{
                                width: `${Math.min(100, (l.ltv / l.loan.liqLtv) * 100)}%`,
                              }}
                              className={
                                h.tone === "hot" ? "bar-hot" : undefined
                              }
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <p className="muted small panel-empty">
                    Nothing locked. You haven&apos;t borrowed.
                  </p>
                )}
              </Panel>

              <Panel
                title={w("lentList")}
                more={data.deps.length ? () => setView("lending") : undefined}
              >
                {data.deps.length ? (
                  data.deps.map((d) => (
                    <div key={d.vault.id} className="row">
                      <Coin asset={d.asset} size={24} />
                      <div className="row-main">
                        <strong>{money(d.value, d.asset)}</strong>
                        <span className="muted small">{d.vault.name}</span>
                      </div>
                      <div className="row-end">
                        <span className="pos small">
                          {pro ? `${pct(d.apr)} APY` : `${pct(d.apr)} a year`}
                        </span>
                        <span className="muted small">
                          Round ends {day(d.vault.maturity)}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="muted small panel-empty">Nothing lent yet.</p>
                )}
              </Panel>

              <Panel title={w("coming")}>
                {coming(data.deps).length ? (
                  coming(data.deps).map((c) => (
                    <div key={c.key} className="row">
                      <Coin asset={c.asset} size={24} />
                      <div className="row-main">
                        <strong>{money(c.amount, c.asset)}</strong>
                        <span className="muted small">{c.note}</span>
                      </div>
                      <div className="row-end">
                        <span
                          className={`pill ${c.ready ? "pill-ok" : "pill-watch"}`}
                        >
                          {c.ready ? "Ready" : pro ? "Queued" : "On its way"}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="muted small panel-empty">
                    {pro
                      ? "No queued withdrawals or balances in escrow."
                      : "Nothing on its way. When you take money out, it waits here until it’s paid."}
                  </p>
                )}
              </Panel>

              <Panel
                title="Recent activity"
                more={
                  history.length > 4 ? () => setView("activity") : undefined
                }
              >
                {history.length ? (
                  <ol className="mini-history">
                    {history.slice(0, 4).map((e) => (
                      <li key={e.id}>
                        <span className="muted small">{day(e.t)}</span>
                        <span className="small">
                          {plain(e.note ?? e.title)}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="muted small panel-empty">
                    Nothing has happened yet.
                  </p>
                )}
              </Panel>
            </div>
          )}
        </>
      )}

      {view === "borrowing" && (
        <>
          <div className="tiles">
            <Tile
              label={w("owe")}
              value={usd(data.owed)}
              icon="arrow-down-left"
            />
            <Tile label={w("putUp")} value={usd(data.putUp)} icon="lock" />
            <Tile
              label={w("avgRate")}
              value={data.owed ? pct(data.avgPay) : "—"}
              icon="percent"
            />
            <Tile
              label={w("next")}
              value={nextLoan ? day(nextLoan.loan.due) : "—"}
              icon="calendar-clock"
              sub={nextLoan ? inDays(nextLoan.loan.due, s.now) : undefined}
            />
          </div>
          {data.loans.length ? (
            <div className="group">
              {data.loans.map((l, i) => (
                <LoanCard
                  key={l.loan.id}
                  l={l}
                  first={i === 0}
                  tourRepay={false}
                  pro={pro}
                />
              ))}
            </div>
          ) : (
            <Empty
              title="Nothing borrowed yet"
              text="Borrow against a coin you’d rather keep. Your rate is fixed until the date you pick."
              cta="Borrow"
              onCta={() => go("borrow")}
            />
          )}
        </>
      )}

      {view === "lending" && (
        <>
          <div className="tiles">
            <Tile
              label={w("lent")}
              value={usd(data.lent)}
              icon="arrow-up-right"
            />
            <Tile
              label={w("avgEarn")}
              value={data.lent ? pct(data.avgEarn) : "—"}
              icon="percent"
              tone={data.lent ? "pos" : undefined}
            />
            <Tile
              label={pro ? "Projected monthly yield" : "Earning a month"}
              value={money(
                Math.max(
                  0,
                  (data.avgEarn *
                    (data.lent -
                      data.deps.reduce(
                        (a, d) => a + d.ready * s.prices[d.asset],
                        0,
                      ))) /
                    12,
                ),
                "USDC",
              )}
              icon="trending-up"
            />
            <Tile
              label={w("coming")}
              value={usd(
                coming(data.deps).reduce(
                  (a, c) => a + c.amount * s.prices[c.asset],
                  0,
                ),
              )}
              icon="hourglass"
            />
          </div>
          {data.deps.length ? (
            <div className="group">
              {data.deps.map((d) => (
                <DepositCard key={d.vault.id} d={d} />
              ))}
            </div>
          ) : (
            <Empty
              title="Nothing lent yet"
              text="Lend a coin for a round and it earns until the round ends, then keeps going until you take it out."
              cta="Lend"
              onCta={() => go("lend")}
            />
          )}
        </>
      )}

      {view === "activity" &&
        (history.length ? (
          <ol className="history">
            {history.slice(0, 60).map((e) => (
              <li key={e.id}>
                <span className="muted">{day(e.t)}</span>
                <span>{plain(e.note ?? e.title)}</span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty
            title="No activity yet"
            text="Everything you do, and everything that happens to your money, is listed here."
            cta="Lend"
            onCta={() => go("lend")}
          />
        ))}

      <p className="muted small reset-note">
        This is a test. <ResetLink />
      </p>
    </section>
  );
}

/** One line at the top that says how things are. */
function status(list: Need[], any: boolean): string {
  if (!any) return "Nothing here yet. Lend or borrow to start.";
  const hot = list.filter((n) => n.tone === "hot").length;
  const watch = list.filter((n) => n.tone === "watch").length;
  if (hot)
    return `${hot} ${hot === 1 ? "thing needs" : "things need"} you now.`;
  if (watch)
    return `${watch} ${watch === 1 ? "thing is" : "things are"} coming up soon.`;
  return "All good. Here’s everything you lent and borrowed.";
}

/** Money taken out of a Vault: ready now, or waiting on loans to be repaid. */
function coming(deps: Deposit[]) {
  const out: {
    key: string;
    asset: Deposit["asset"];
    amount: number;
    note: string;
    ready: boolean;
  }[] = [];
  for (const d of deps) {
    if (d.ready > 1e-6)
      out.push({
        key: `r${d.vault.id}`,
        asset: d.asset,
        amount: d.ready,
        note: `From ${d.vault.name}, ready now`,
        ready: true,
      });
    if (d.leaving > 1e-6)
      out.push({
        key: `l${d.vault.id}`,
        asset: d.asset,
        amount: d.leaving,
        note: `From ${d.vault.name}, paid by ${d.leavingBy ? day(d.leavingBy) : "round end"}`,
        ready: false,
      });
  }
  return out;
}

function Tile({
  label,
  value,
  icon,
  tone,
  sub,
}: {
  label: string;
  value: string;
  icon: GlyphName;
  tone?: "pos" | "neg";
  sub?: string;
}) {
  return (
    <div className="tile">
      <span className="tile-label">
        <Glyph name={icon} size={14} /> {label}
      </span>
      <span className={`tile-value${tone ? ` ${tone}` : ""}`}>{value}</span>
      {sub && <span className="muted small">{sub}</span>}
    </div>
  );
}

function Panel({
  title,
  more,
  children,
}: {
  title: string;
  more?: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="dpanel">
      <div className="dpanel-head">
        <h3 className="group-title">{title}</h3>
        {more && (
          <button type="button" className="link small" onClick={more}>
            See all
          </button>
        )}
      </div>
      <div className="dpanel-body">{children}</div>
    </div>
  );
}

function Empty({
  title,
  text,
  cta,
  onCta,
}: {
  title: string;
  text: string;
  cta: string;
  onCta: () => void;
}) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      <p className="muted small empty-text">{text}</p>
      <button type="button" className="btn btn-primary" onClick={onCta}>
        {cta}
      </button>
    </div>
  );
}

function ResetLink() {
  const { reset } = useStore();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="link" onClick={() => setAsking(true)}>
        Start over
      </button>
      {asking && (
        <Confirm
          title="Start over?"
          confirm="Start over"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            setAsking(false);
            reset();
          }}
        >
          <p>
            Your test wallet goes back to the start, and everything you lent and
            borrowed is cleared.
          </p>
        </Confirm>
      )}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

function LoanCard({
  l,
  first,
  tourRepay,
  pro,
}: {
  l: MyLoan;
  first: boolean;
  tourRepay: boolean;
  pro: boolean;
}) {
  const { state: s } = useStore();
  const { loan, asset } = l;
  const have = s.wallets[YOU]?.[asset] ?? 0;
  const short = have < l.owed - 1e-6;
  const room = Math.min(1, l.ltv / loan.liqLtv);
  return (
    <article className={`card${l.overdue ? " card-due" : ""}`}>
      <div className="card-top">
        <div className="card-name">
          <Coin asset={asset} size={28} />
          <div>
            <p className="card-title">{money(l.owed, asset)} owed</p>
            <p className="muted small">
              {pct(loan.borrowerRate)} fixed · from {l.vault.name}
            </p>
          </div>
        </div>
        <div className="card-date">
          <span className="muted small">{l.overdue ? "Was due" : "Due"}</span>
          <strong>{weekday(loan.due)}</strong>
          <span className="muted small">{inDays(loan.due, s.now)}</span>
        </div>
      </div>
      {l.overdue && (
        <p className="card-alert">
          Due now. Repay by {moment(l.lastDay)}, or what you put up is sold to
          repay it.
        </p>
      )}
      <div className="card-ltv">
        <div className="bar" aria-hidden>
          <span
            style={{ width: `${room * 100}%` }}
            className={room > 0.85 ? "bar-hot" : undefined}
          />
        </div>
        <p className="muted small">
          {pro ? (
            <>
              {money(loan.collateral, loan.market)} collateral · LTV{" "}
              {Math.round(l.ltv * 100)}% · liquidation at{" "}
              {Math.round(loan.liqLtv * 100)}%{" "}
            </>
          ) : (
            <>
              {money(loan.collateral, loan.market)} locked · borrowing{" "}
              {Math.round(l.ltv * 100)}% of its value · sold at{" "}
              {Math.round(loan.liqLtv * 100)}%{" "}
            </>
          )}
          <Hint>
            If what you put up falls in value until the loan is this share of
            it, some of it is sold to repay the loan.
          </Hint>
        </p>
      </div>
      <div className="card-actions">
        <RepayButton l={l} tour={first && tourRepay} />
      </div>
      {short && (
        <p className="muted small">
          Your wallet has {money(have, asset)}. Skip ahead on a deposit, or
          start over, to top it up.
        </p>
      )}
    </article>
  );
}

function DepositCard({ d }: { d: Deposit }) {
  const { state: s, act } = useStore();
  const [taking, setTaking] = useState(false);
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const free = Math.max(0, d.value - d.leaving);
  const payBy = paidByIfAskedNow(s, d.vault);
  return (
    <article className="card">
      <div className="card-top">
        <div className="card-name">
          <Coin asset={d.asset} size={28} />
          <div>
            <p className="card-title">{money(d.value, d.asset)}</p>
            <p className="muted small">
              in {d.vault.name} · about {pct(d.apr)} a year
            </p>
          </div>
        </div>
        <div className="card-date">
          <span className="muted small">Round ends</span>
          <strong>{weekday(d.vault.maturity)}</strong>
          <span className="muted small">{inDays(d.vault.maturity, s.now)}</span>
        </div>
      </div>

      {d.leaving > 1e-6 && (
        <p className="card-info">
          Taking out {money(d.leaving, d.asset)}. Paid by{" "}
          {d.leavingBy ? moment(d.leavingBy) : "the end of the round"}, as loans
          are repaid.
        </p>
      )}
      {d.ready > 1e-6 && (
        <div className="card-ready">
          <span>
            <strong>{money(d.ready, d.asset)}</strong> is ready to move to your
            wallet.
          </span>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() =>
              act((st) => withdrawBalance(st, d.vault.id, YOU), {
                text: `Done. ${money(d.ready, d.asset)} is in your wallet.`,
              })
            }
          >
            Move to wallet
          </button>
        </div>
      )}

      {taking ? (
        <div className="take">
          <AmountField
            id={`take-${d.vault.id}`}
            label="Amount to take out"
            value={text}
            onChange={setText}
            asset={d.asset}
            max={free}
          />
          <div className="card-actions">
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setTaking(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!(amount > 0) || amount > free + 1e-6}
              onClick={() => setAsking(true)}
            >
              Ask to take out {amount > 0 ? money(amount, d.asset) : ""}
            </button>
          </div>
        </div>
      ) : (
        <div className="card-actions">
          {free > 1e-6 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setText(trim(free));
                setTaking(true);
              }}
            >
              Take out
            </button>
          )}
        </div>
      )}
      {asking && (
        <Confirm
          art="withdraw"
          title="Take out"
          big={money(amount, d.asset)}
          confirm="Ask to take it out"
          onClose={() => setAsking(false)}
          onConfirm={() => {
            const ok = act((st) =>
              requestWithdraw(st, d.vault.id, YOU, Math.min(amount, free)),
            );
            if (ok) setTaking(false);
            return ok;
          }}
          done={{
            title: "Asked",
            text: (
              <>
                You&apos;re paid as loans are repaid, by {moment(payBy)} at the
                latest.
              </>
            ),
          }}
        >
          <Line
            label={
              <>
                <Glyph name="vault" size={15} /> From
              </>
            }
            value={d.vault.name}
          />
          <Line
            label={
              <>
                <Glyph name="calendar-clock" size={15} /> Paid by
              </>
            }
            value={moment(payBy)}
          />
          <p className="dialog-note">
            Most of it is out on loans, so it comes back as they&apos;re repaid.
            This can&apos;t be undone.
          </p>
        </Confirm>
      )}
    </article>
  );
}

/** The engine's own words, with its shorthand spelled out. */
function plain(text: string): string {
  return text
    .replace(/ of P0 debt to a fixed rate/, " Project 0 loan to a fixed rate")
    .replace(/\bP0\b/g, "Project 0");
}

/** Repay a loan in full: the button and its confirm. Used on the loan card and in "Needs you". */
function RepayButton({
  l,
  tour,
  small,
}: {
  l: MyLoan;
  tour?: boolean;
  small?: boolean;
}) {
  const { state: s, act } = useStore();
  const [asking, setAsking] = useState(false);
  const { loan, asset } = l;
  const have = s.wallets[YOU]?.[asset] ?? 0;
  const short = have < l.owed - 1e-6;
  return (
    <>
      <button
        type="button"
        className={`btn btn-primary${small ? " btn-sm" : ""}`}
        data-tour={tour ? "loan-repay" : undefined}
        disabled={short}
        onClick={() => setAsking(true)}
        title={short ? `Your wallet has ${money(have, asset)}` : undefined}
      >
        Repay {money(l.owed, asset)}
      </button>
      {asking && (
        <Confirm
          art="repay"
          title="Repay"
          big={money(l.owed, asset)}
          confirm={`Repay ${money(l.owed, asset)}`}
          onClose={() => setAsking(false)}
          onConfirm={() => act((st) => repay(st, YOU, loan.id, l.owed + 1e-6))}
          done={{
            title: "Repaid",
            text: (
              <>{money(loan.collateral, loan.market)} is back in your wallet.</>
            ),
          }}
        >
          <Line
            label={
              <>
                <Glyph name="lock-open" size={15} /> You get back
              </>
            }
            value={money(loan.collateral, loan.market)}
          />
          <p className="dialog-note">No charge for repaying early.</p>
        </Confirm>
      )}
    </>
  );
}
