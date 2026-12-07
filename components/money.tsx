"use client";

import { useEffect, useState } from "react";
import type { AssetId, Offer, State } from "@/lib/sim/types.ts";
import { cancelOffer, repay, requestWithdraw, updateOffer, withdrawBalance } from "@/lib/sim/engine.ts";
import { DAY } from "@/lib/sim/rates.ts";
import {
  YOU,
  deposits,
  myHistory,
  myLoans,
  myOffers,
  offerOdds,
  p0Loan,
  paidByIfAskedNow,
  walletDollars,
  type Deposit,
  type MyLoan,
} from "@/lib/views";
import type { GlyphName } from "@/lib/glyphs";
import {
  day,
  dayTime,
  inDays,
  money,
  moment,
  parseAmount,
  pct,
  weekday,
} from "@/lib/format";
import { useStore } from "./store";
import { Glyph } from "./glyph";
import { AmountField, Box, Coin, Confirm, Hint, LayoutToggle, Line, trim, unit, useLayout } from "./ui";
import { FixRate } from "./borrow";
import { VaultDetails } from "./vault-details";
import { useTips } from "./tips";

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
  const [sel, setSel] = useState<Sel | null>(null);
  const w = (k: Word) => WORDS[k][pro ? 1 : 0];
  const data = sums(s);
  const history = myHistory(s);
  const list = needs(s, data, act);
  const any = data.deps.length > 0 || data.loans.length > 0;
  const nextLoan = data.loans.find((l) => !l.overdue);
  const offers = myOffers(s);
  const [layout, setLayout] = useLayout(`ydelta-dash-${view}`);

  const VIEWS: { id: View; label: string; n?: number }[] = [
    { id: "all", label: "All" },
    { id: "borrowing", label: "Borrowing", n: data.loans.length + (p0Loan(s) ? 1 : 0) + offers.length },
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
            {w("total")} <Hint tip="d-total" />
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

      <div className="dash-bar">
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
        {view !== "all" && <LayoutToggle value={layout} onChange={setLayout} />}
      </div>

      {view === "all" && (
        <>
          <div className="tiles">
            <Tile tip="d-wallet" label={w("wallet")} value={usd(data.wallet)} icon="wallet" />
            <Tile
              tip="d-lent" label={w("lent")}
              value={usd(data.lent)}
              icon="arrow-up-right"
            />
            <Tile
              tip="d-owe" label={w("owe")}
              value={usd(data.owed)}
              icon="arrow-down-left"
            />
            <Tile tip="d-locked" label={w("putUp")} value={usd(data.putUp)} icon="lock" />
            {any && (
              <Tile
                tip="d-month"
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
                        <span className="muted small">{dayTime(e.t)}</span>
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
              tip="d-owe" label={w("owe")}
              value={usd(data.owed)}
              icon="arrow-down-left"
            />
            <Tile tip="d-locked" label={w("putUp")} value={usd(data.putUp)} icon="lock" />
            <Tile
              tip="d-avg-pay" label={w("avgRate")}
              value={data.owed ? pct(data.avgPay) : "–"}
              icon="percent"
            />
            <Tile
              tip="d-next" label={w("next")}
              value={nextLoan ? day(nextLoan.loan.due) : "–"}
              icon="calendar-clock"
              sub={nextLoan ? inDays(nextLoan.loan.due, s.now) : undefined}
            />
          </div>
          {data.loans.length || p0Loan(s) || offers.length ? (
            layout === "grid" ? (
              <div className="vgrid">
                <P0Box onOpen={() => setSel({ kind: "p0" })} />
                {offers.map((o) => (
                  <OfferBox key={o.id} o={o} onOpen={() => setSel({ kind: "offer", id: o.id })} />
                ))}
                {data.loans.map((l) => (
                  <LoanBox key={l.loan.id} l={l} pro={pro} onOpen={() => setSel({ kind: "loan", id: l.loan.id })} />
                ))}
              </div>
            ) : (
            <PosTable kind="borrow" heads={[pro ? "Debt" : "You owe", <>{pro ? "Fixed APR" : "Fixed rate"} <Hint tip="b-rate" /></>, <>Due <Hint tip="pt-due" /></>, <>{pro ? "Collateral" : "Locked"} <Hint tip="pt-locked" /></>, ""]}>
              <P0Row onOpen={() => setSel({ kind: "p0" })} />
              {offers.map((o) => (
                <OfferRow key={o.id} o={o} onOpen={() => setSel({ kind: "offer", id: o.id })} />
              ))}
              {data.loans.map((l) => (
                <LoanRow key={l.loan.id} l={l} pro={pro} onOpen={() => setSel({ kind: "loan", id: l.loan.id })} />
              ))}
            </PosTable>
            )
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
              tip="d-lent" label={w("lent")}
              value={usd(data.lent)}
              icon="arrow-up-right"
            />
            <Tile
              tip="d-avg-earn" label={w("avgEarn")}
              value={data.lent ? pct(data.avgEarn) : "–"}
              icon="percent"
              tone={data.lent ? "pos" : undefined}
            />
            <Tile
              tip="d-month" label={pro ? "Projected monthly yield" : "Earning a month"}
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
              tip="d-coming" label={w("coming")}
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
            layout === "grid" ? (
              <div className="vgrid">
                {data.deps.map((d) => (
                  <DepositBox key={d.vault.id} d={d} onOpen={() => setSel({ kind: "dep", vaultId: d.vault.id })} />
                ))}
              </div>
            ) : (
            <PosTable kind="lend" heads={["Lent", <>{pro ? "APY" : "Rate"} <Hint tip="lend-rate" /></>, <>Round ends <Hint tip="pt-roundends" /></>, <>Status <Hint tip="pt-status" /></>, ""]}>
              {data.deps.map((d) => (
                <DepositRow key={d.vault.id} d={d} onOpen={() => setSel({ kind: "dep", vaultId: d.vault.id })} />
              ))}
            </PosTable>
            )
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
          layout === "grid" ? (
            <div className="agrid">
              {history.slice(0, 60).map((e) => (
                <button key={e.id} type="button" className="abox" onClick={() => setSel({ kind: "event", id: e.id })}>
                  <span className="muted small">{moment(e.t)}</span>
                  <span>{plain(e.note ?? e.title)}</span>
                </button>
              ))}
            </div>
          ) : (
          <ol className="history">
            {history.slice(0, 60).map((e) => (
              <li key={e.id} className="history-open" {...rowOpen(() => setSel({ kind: "event", id: e.id }))}>
                <span className="muted">{dayTime(e.t)}</span>
                <span>{plain(e.note ?? e.title)}</span>
                <Glyph name="arrow-right" size={14} />
              </li>
            ))}
          </ol>
          )
        ) : (
          <Empty
            title="No activity yet"
            text="Everything you do, and everything that happens to your money, is listed here."
            cta="Lend"
            onCta={() => go("lend")}
          />
        ))}

      {sel && <Drawer sel={sel} onClose={() => setSel(null)} />}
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
  tip,
}: {
  tip?: string;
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
        {tip && <Hint tip={tip} />}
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
    </div>
  );
}

/** Positions as a table, after Aave's markets: column heads, one row each. */
function PosTable({ kind, heads, children }: { kind: "lend" | "borrow"; heads: React.ReactNode[]; children: React.ReactNode }) {
  return (
    <div className={`ptable ptable-${kind}`} role="table">
      <div className="ptable-head" role="row">
        {heads.map((h, i) => (
          <span key={i} role="columnheader">
            {h}
          </span>
        ))}
      </div>
      {children}
    </div>
  );
}

/** One cell: the value in white, its detail in grey under it. */
function Cell({ label, top, sub, tone }: { label: string; top: React.ReactNode; sub?: React.ReactNode; tone?: "pos" | "neg" }) {
  return (
    <div className="pcell" role="cell" data-label={label}>
      <span className={`pcell-top${tone ? ` ${tone}` : ""}`}>{top}</span>
      {sub !== undefined && <span className="pcell-sub">{sub}</span>}
    </div>
  );
}

function LoanRow({ l, pro, onOpen }: { l: MyLoan; pro: boolean; onOpen: () => void }) {
  const { state: s } = useStore();
  const { loan, asset } = l;
  const have = s.wallets[YOU]?.[asset] ?? 0;
  const short = have < l.owed - 1e-6;
  const room = Math.min(1, l.ltv / loan.liqLtv);
  const h = health(l);
  return (
    <div className={`prow prow-open${l.overdue ? " prow-due" : ""}`} role="row" {...rowOpen(onOpen)}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={asset} size={32} />
        <span>
          <span className="pcell-top">{money(l.owed, asset)}</span>
          <span className="pcell-sub">{l.vault.name}</span>
        </span>
      </div>
      <Cell label={pro ? "Fixed APR" : "Fixed rate"} top={pct(loan.borrowerRate)} sub="a year" />
      <Cell label="Due" top={weekday(loan.due)} sub={l.overdue ? "due now" : inDays(loan.due, s.now)} />
      <div className="pcell" role="cell" data-label={pro ? "Collateral" : "Locked"}>
        <span className="pcell-top">{money(loan.collateral, loan.market)}</span>
        <span className="pcell-sub pcell-health">
          <span className="bar bar-mini" aria-hidden>
            <span style={{ width: `${room * 100}%` }} className={room > 0.85 ? "bar-hot" : undefined} />
          </span>
          {pro ? `LTV ${Math.round(l.ltv * 100)}% / ${Math.round(loan.liqLtv * 100)}%` : h.word}
        </span>
      </div>
      <div className="pcell pcell-act" role="cell">
        <RepayButton l={l} row />
      </div>
      {(l.overdue || short) && (
        <p className={`prow-note${l.overdue ? " neg" : ""}`}>
          {l.overdue
            ? `Due now. Repay by ${moment(l.lastDay)}, or what you put up is sold.`
            : `Your wallet has ${money(have, asset)}. Add funds from Test mode to repay.`}
        </p>
      )}
    </div>
  );
}

function DepositRow({ d, onOpen }: { d: Deposit; onOpen: () => void }) {
  const { state: s, act } = useStore();
  const [taking, setTaking] = useState(false);
  const [text, setText] = useState("");
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const free = Math.max(0, d.value - d.leaving);
  const payBy = paidByIfAskedNow(s, d.vault);
  const status =
    d.ready > 1e-6
      ? { top: money(d.ready, d.asset), sub: "ready to move", tone: "pos" as const }
      : d.leaving > 1e-6
        ? { top: money(d.leaving, d.asset), sub: `on its way, by ${d.leavingBy ? day(d.leavingBy) : "round end"}` }
        : { top: "Earning", sub: "renews each round" };
  return (
    <div className="prow prow-open" role="row" {...rowOpen(onOpen)}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={d.asset} size={32} />
        <span>
          <span className="pcell-top">{money(d.value, d.asset)}</span>
          <span className="pcell-sub">{d.vault.name}</span>
        </span>
      </div>
      <Cell label="Rate" top={pct(d.apr)} sub="a year" tone="pos" />
      <Cell label="Round ends" top={weekday(d.vault.maturity)} sub={inDays(d.vault.maturity, s.now)} />
      <Cell label="Status" top={status.top} sub={status.sub} tone={status.tone} />
      <div className="pcell pcell-act" role="cell">
        {d.ready > 1e-6 ? (
          <button
            type="button"
            className="btn btn-ghost btn-row"
            onClick={() =>
              act((st) => withdrawBalance(st, d.vault.id, YOU), {
                text: `Done. ${money(d.ready, d.asset)} is in your wallet.`,
              })
            }
          >
            <Glyph name="wallet" size={16} /> Move to wallet
          </button>
        ) : free > 1e-6 && !taking ? (
          <button
            type="button"
            className="btn btn-ghost btn-row"
            onClick={() => {
              // Round down to cents (or 4 places for other coins), so no interest dust shows.
              const step = d.asset === "USDC" ? 100 : 10_000;
              setText(trim(Math.floor(free * step) / step));
              setTaking(true);
            }}
          >
            <Glyph name="arrow-down-left" size={16} /> Take out
          </button>
        ) : null}
      </div>

      {taking && (
        <div className="prow-more">
          <AmountField id={`take-${d.vault.id}`} label="Amount to take out" value={text} onChange={setText} asset={d.asset} max={free} />
          <div className="prow-more-btns">
            <button type="button" className="btn btn-ghost" onClick={() => setTaking(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled={!(amount > 0) || amount > free + 1e-6} onClick={() => setAsking(true)}>
              Take out {amount > 0 ? money(amount, d.asset) : ""}
            </button>
          </div>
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
            const ok = act((st) => requestWithdraw(st, d.vault.id, YOU, Math.min(amount, free)));
            if (ok) setTaking(false);
            return ok;
          }}
          done={{
            title: "Asked to take out",
            amount: money(Math.min(amount, free), d.asset),
            text: "Paid as loans are repaid",
            rows: [{ label: "Paid by", value: moment(payBy) }],
          }}
        >
          <Line label={<><Glyph name="vault" size={15} /> From</>} value={d.vault.name} />
          <Line label={<><Glyph name="calendar-clock" size={15} /> Paid by</>} value={moment(payBy)} />
          <p className="dialog-note">Most of it is out on loans, so it comes back as they&apos;re repaid. This can&apos;t be undone.</p>
        </Confirm>
      )}
    </div>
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
  row,
}: {
  l: MyLoan;
  tour?: boolean;
  small?: boolean;
  /** In a table row: a grey pill, as Aave's row actions. */
  row?: boolean;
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
        className={`btn ${row ? "btn-ghost btn-row" : "btn-primary"}${small ? " btn-sm" : ""}`}
        data-tour={tour || row ? "loan-repay" : undefined}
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
            amount: money(l.owed, asset),
            text: "Loan closed",
            rows: [{ label: "Back in your wallet", value: money(loan.collateral, loan.market) }],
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

/** What the drawer is showing: a loan, a lending position, the Project 0 loan, or one activity. */
type Sel = { kind: "loan"; id: string } | { kind: "dep"; vaultId: string } | { kind: "p0" } | { kind: "offer"; id: string } | { kind: "event"; id: number };

/** Opens a row's breakdown when the row itself is clicked, not one of its buttons. */
const rowOpen = (open: () => void) => ({
  tabIndex: 0,
  onClick: (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, input, a, .prow-more")) return;
    open();
  },
  onKeyDown: (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && e.target === e.currentTarget) open();
  },
});

/** The variable-rate Project 0 loan, as a row in the Borrowing table. */
function P0Row({ onOpen }: { onOpen: () => void }) {
  const { state: s } = useStore();
  const p = p0Loan(s);
  if (!p) return null;
  return (
    <div className="prow prow-open" role="row" {...rowOpen(onOpen)}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={p.asset} size={32} />
        <span>
          <span className="pcell-top">{money(p.debt, p.asset)}</span>
          <span className="pcell-sub">Project 0 · variable</span>
        </span>
      </div>
      <Cell label="Rate" top={pct(p.rate)} sub="moves every hour" />
      <Cell label="Due" top="No date" sub="open-ended" />
      <Cell label="Locked" top={money(p.collateral, p.market)} sub="on Project 0" />
      <div className="pcell pcell-act" role="cell">
        <button type="button" className="btn btn-ghost btn-row" data-tour="p0-row" onClick={onOpen}>
          <Glyph name="lock" size={16} /> Fix my rate
        </button>
      </div>
    </div>
  );
}

/** A position's or an activity's breakdown, in a drawer from the right. */
function Drawer({ sel, onClose }: { sel: Sel; onClose: () => void }) {
  const { state: s } = useStore();
  const history = myHistory(s);
  // An activity opens the loan or the lending position it belongs to, when there is one.
  let view = sel;
  if (sel.kind === "event") {
    const e = history.find((x) => x.id === sel.id);
    if (e?.loanId && myLoans(s).some((l) => l.loan.id === e.loanId)) view = { kind: "loan", id: e.loanId };
    else if (e?.vaultId && deposits(s).some((d) => d.vault.id === e.vaultId)) view = { kind: "dep", vaultId: e.vaultId };
  }
  // Opening a position brings its test tip back.
  const tips = useTips();
  const viewKey = JSON.stringify(view);
  useEffect(() => {
    if (view.kind === "dep") tips.show({ kind: "speed", vaultId: view.vaultId });
    else if (view.kind === "offer") tips.show({ kind: "offer", offerId: view.id });
    else if (view.kind === "loan") {
      const l = myLoans(s).find((x) => x.loan.id === view.id);
      if (l) tips.show(l.overdue || l.loan.due - s.now <= 3 * DAY ? { kind: "loan", loanId: view.id } : { kind: "price", loanId: view.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  let body: React.ReactNode = null;
  let title = "";
  if (view.kind === "loan") {
    const l = myLoans(s).find((x) => x.loan.id === view.id);
    if (l) {
      title = "Loan";
      const { loan, asset } = l;
      const sell = loan.collateral > 0 ? (l.owed * s.prices[asset]) / (loan.collateral * loan.liqLtv) : 0;
      body = (
        <>
          <DrawerHead asset={asset} figure={money(l.owed, asset)} line={`owed · ${pct(loan.borrowerRate)} fixed`} tone={l.overdue ? "neg" : undefined} />
          <Facts
            rows={[
              ["Borrowed", money(loan.principal, asset)],
              ["Fixed rate", `${pct(loan.borrowerRate)} a year`],
              ["Opened", moment(loan.fundedAt)],
              ["Due", `${weekday(loan.due)} · ${inDays(loan.due, s.now)}`],
              ["Last day to repay", moment(l.lastDay), "dr-lastday"],
              ["Locked", money(loan.collateral, loan.market)],
              ["LTV now", `${Math.round(l.ltv * 100)}% · sold at ${Math.round(loan.liqLtv * 100)}%`, "dr-ltv"],
              [`Sold if ${unit(loan.market)} falls to`, money(sell, "USDC"), "dr-sold"],
              ["From", l.vault.name],
            ]}
          />
          <div className="drawer-actions">
            <RepayButton l={l} />
          </div>
          <History items={history.filter((e) => e.loanId === loan.id)} />
        </>
      );
    }
  } else if (view.kind === "dep") {
    const d = deposits(s).find((x) => x.vault.id === view.vaultId);
    if (d) {
      title = "Lending";
      body = (
        <>
          <DrawerHead asset={d.asset} figure={money(d.value, d.asset)} line={`lent · about ${pct(d.apr)} a year`} />
          <Facts
            rows={[
              ["Rate", `about ${pct(d.apr)} a year`],
              ["Round ends", `${weekday(d.vault.maturity)} · ${inDays(d.vault.maturity, s.now)}`],
              ["On its way to you", d.leaving > 1e-6 ? `${money(d.leaving, d.asset)} by ${d.leavingBy ? day(d.leavingBy) : "round end"}` : "–"],
              ["Ready to move", d.ready > 1e-6 ? money(d.ready, d.asset) : "–"],
              ["If you ask now, paid by", day(paidByIfAskedNow(s, d.vault)), "dr-payby"],
            ]}
          />
          <TakeOut d={d} />
          <p className="group-title drawer-sub">The Credit Vault</p>
          <VaultDetails vault={d.vault} />
          <History items={history.filter((e) => e.vaultId === d.vault.id)} />
        </>
      );
    }
  } else if (view.kind === "offer") {
    const o = myOffers(s).find((x) => x.id === view.id);
    title = "Offer";
    body = o ? (
      <>
        <DrawerHead asset={o.asset} figure={money(o.amount, o.asset)} line={`still to borrow · up to ${pct(o.rateCap)}`} />
        <Facts
          rows={[
            ["Most you'll pay", `${pct(o.rateCap)} a year`, "b-offer-rate"],
            ["Due", `${weekday(o.due)} · ${inDays(o.due, s.now)}`],
            ["Ends", o.expires ? moment(o.expires) : "On the due date", "b-offer-ends"],
            ["Locked while it waits", money(o.collateral, o.market)],
            ["Borrowed through it", o.filled > 0 ? money(o.filled, o.asset) : "Nothing yet"],
            ["Posted", moment(o.postedAt)],
          ]}
        />
        <OfferEdit o={o} />
        <History items={history.filter((e) => /offer/i.test(e.note ?? e.title))} />
      </>
    ) : (
      <p className="muted">This offer is no longer waiting. It filled, ended or was cancelled.</p>
    );
  } else if (view.kind === "p0") {
    const p = p0Loan(s);
    title = "Project 0 loan";
    // The Fix my rate button and its popup stay in the same place, so its done view survives the loan becoming fixed.
    body = (
      <>
        {p ? (
          <>
            <DrawerHead asset={p.asset} figure={money(p.debt, p.asset)} line={`owed · ${pct(p.rate)} and moving`} />
            <Facts
              rows={[
                ["Rate now", `${pct(p.rate)} a year, changes every hour`, "dr-p0"],
                ["Interest a month at this rate", `about ${money((p.debt * p.rate) / 12, p.asset)}`],
                ["Locked", money(p.collateral, p.market)],
                ["Due", "No date"],
              ]}
            />
            <p className="drawer-note">Fix it: Credit Vaults repay this loan and lend you the same amount at a fixed rate until a date you pick. Your {unit(p.market)} moves with it. All or nothing.</p>
          </>
        ) : (
          <p className="muted">This loan is now fixed. Find it under Borrowing.</p>
        )}
        <div className="drawer-actions">
          <FixRate onDone={onClose} button />
        </div>
      </>
    );
  } else {
    const e = history.find((x) => x.id === (view as { id: number }).id);
    title = "Activity";
    body = e ? (
      <>
        <p className="drawer-event">{plain(e.note ?? e.title)}</p>
        <Facts rows={[["When", moment(e.t)]]} />
      </>
    ) : null;
  }

  return (
    <div className="drawer-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-top">
          <p className="drawer-title">{title}</p>
          <button type="button" className="kit-x" aria-label="Close" onClick={onClose}>
            <Glyph name="x" size={18} />
          </button>
        </div>
        <div className="drawer-body">{body}</div>
      </aside>
    </div>
  );
}

function DrawerHead({ asset, figure, line, tone }: { asset: AssetId; figure: string; line: string; tone?: "neg" }) {
  return (
    <div className="drawer-head">
      <Coin asset={asset} size={36} />
      <div>
        <p className={`drawer-figure${tone ? ` ${tone}` : ""}`}>{figure}</p>
        <p className="muted">{line}</p>
      </div>
    </div>
  );
}

function Facts({ rows }: { rows: ([string, React.ReactNode] | [string, React.ReactNode, string])[] }) {
  return (
    <dl className="dialog-facts drawer-facts">
      {rows.map(([k, v, tip]) => (
        <div key={k}>
          <dt>
            {k} {tip && <Hint tip={tip} />}
          </dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function History({ items }: { items: { id: number; t: number; title: string; note?: string }[] }) {
  if (!items.length) return null;
  return (
    <div className="drawer-history">
      <p className="group-title">History</p>
      <ol>
        {items.slice(0, 12).map((e) => (
          <li key={e.id}>
            <span className="muted">{dayTime(e.t)}</span>
            <span>{plain(e.note ?? e.title)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ─── Offers and boxes ───────────────────────────────────────────────────

/** Change an offer's rate cap or end, or cancel it. */
function OfferEdit({ o }: { o: Offer }) {
  const { state: s, act } = useStore();
  const [cap, setCap] = useState(o.rateCap);
  const [ends, setEnds] = useState<"keep" | "1d" | "7d" | "due">("keep");
  const odds = offerOdds(s, o.asset, o.market, o.due, cap);
  const expires = ends === "keep" ? o.expires : ends === "1d" ? s.now + DAY : ends === "7d" ? s.now + 7 * DAY : null;
  const changed = Math.abs(cap - o.rateCap) > 1e-9 || ends !== "keep";
  return (
    <div className="offer-form drawer-block">
      <div className="offer-rate-row">
        <span>Most you&apos;ll pay</span>
        <span className="stepper">
          <button type="button" aria-label="Lower" onClick={() => setCap((c) => Math.max(0.001, Math.round((c - 0.001) * 1000) / 1000))}>
            −
          </button>
          <strong className={`tone-${odds.tone}`}>{pct(cap)}</strong>
          <button type="button" aria-label="Higher" onClick={() => setCap((c) => Math.min(0.6, Math.round((c + 0.001) * 1000) / 1000))}>
            +
          </button>
        </span>
      </div>
      <p className={`offer-odds tone-${odds.tone}`}>
        <span className="dot" aria-hidden /> {odds.word}
        {odds.now !== null && <span className="muted"> · Vaults quote {pct(odds.now)} now</span>}
      </p>
      <div className="offer-ends">
        <span>Ends</span>
        <span className="chips" role="radiogroup" aria-label="Offer ends">
          {(
            [
              ["keep", o.expires ? `As set, ${day(o.expires)}` : "As set"],
              ["1d", "In 1 day"],
              ["7d", "In 7 days"],
              ["due", "On the due date"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" role="radio" className="chip" aria-checked={ends === k} onClick={() => setEnds(k)}>
              {label}
            </button>
          ))}
        </span>
      </div>
      <div className="drawer-actions offer-actions-row">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => act((st) => cancelOffer(st, YOU, o.id), { text: `Offer cancelled. ${money(o.collateral, o.market)} is back in your wallet.` })}
        >
          Cancel offer
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!changed}
          onClick={() => {
            if (act((st) => updateOffer(st, YOU, o.id, cap, expires), { text: "Offer updated." })) setEnds("keep");
          }}
        >
          Save changes
        </button>
      </div>
    </div>
  );
}

function OfferRow({ o, onOpen }: { o: Offer; onOpen: () => void }) {
  const { state: s, act } = useStore();
  const odds = offerOdds(s, o.asset, o.market, o.due, o.rateCap);
  return (
    <div className="prow prow-open" role="row" {...rowOpen(onOpen)}>
      <div className="pcell pcell-asset" role="cell">
        <Coin asset={o.asset} size={32} />
        <span>
          <span className="pcell-top">{money(o.amount, o.asset)}</span>
          <span className="pcell-sub">Offer · waiting</span>
        </span>
      </div>
      <Cell label="Rate" top={`up to ${pct(o.rateCap)}`} sub={<span className={`tone-${odds.tone}`}>{odds.word}</span>} />
      <Cell label="Due" top={weekday(o.due)} sub={inDays(o.due, s.now)} />
      <Cell label="Locked" top={money(o.collateral, o.market)} sub="until it fills" />
      <div className="pcell pcell-act" role="cell">
        <button type="button" className="btn btn-ghost btn-row" onClick={onOpen}>
          Edit
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-row"
          onClick={() => act((st) => cancelOffer(st, YOU, o.id), { text: `Offer cancelled. ${money(o.collateral, o.market)} is back in your wallet.` })}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

function OfferBox({ o, onOpen }: { o: Offer; onOpen: () => void }) {
  const { state: s, act } = useStore();
  const odds = offerOdds(s, o.asset, o.market, o.due, o.rateCap);
  return (
    <Box
      asset={o.asset}
      title="Offer to borrow"
      sub={`posted ${day(o.postedAt)}`}
      label="Still to borrow"
      figure={money(o.amount, o.asset)}
      flag={{ text: "Waiting", tone: odds.tone }}
      facts={[
        ["Most you'll pay", pct(o.rateCap)],
        ["Due", `${day(o.due)} · ${inDays(o.due, s.now)}`],
        ["Locked", money(o.collateral, o.market)],
        ["Odds", odds.word, odds.tone],
      ]}
      onOpen={onOpen}
    >
      <button type="button" className="btn btn-ghost btn-row" onClick={onOpen}>
        Edit
      </button>
      <button
        type="button"
        className="btn btn-ghost btn-row"
        onClick={() => act((st) => cancelOffer(st, YOU, o.id), { text: `Offer cancelled. ${money(o.collateral, o.market)} is back in your wallet.` })}
      >
        Cancel
      </button>
    </Box>
  );
}

function LoanBox({ l, pro, onOpen }: { l: MyLoan; pro: boolean; onOpen: () => void }) {
  const { state: s } = useStore();
  const { loan, asset } = l;
  const h = health(l);
  return (
    <Box
      asset={asset}
      title={l.vault.name}
      sub={pro ? "Fixed-rate loan" : "Fixed rate"}
      label={pro ? "Debt" : "You owe"}
      figure={money(l.owed, asset)}
      tone={l.overdue ? "neg" : undefined}
      flag={l.overdue ? { text: "Due now", tone: "neg" } : undefined}
      facts={[
        [pro ? "Fixed APR" : "Fixed rate", pct(loan.borrowerRate), "pos"],
        ["Due", `${day(loan.due)} · ${l.overdue ? "now" : inDays(loan.due, s.now)}`],
        [pro ? "Collateral" : "Locked", money(loan.collateral, loan.market)],
        [pro ? "LTV" : "Safety", pro ? `${Math.round(l.ltv * 100)}% / ${Math.round(loan.liqLtv * 100)}%` : h.word, h.tone === "hot" ? "neg" : h.tone === "watch" ? "warn" : undefined],
      ]}
      onOpen={onOpen}
    >
      <RepayButton l={l} row />
    </Box>
  );
}

function P0Box({ onOpen }: { onOpen: () => void }) {
  const { state: s } = useStore();
  const p = p0Loan(s);
  if (!p) return null;
  return (
    <Box
      asset={p.asset}
      title="Project 0"
      sub="variable rate"
      label="You owe"
      figure={money(p.debt, p.asset)}
      facts={[
        ["Rate", `${pct(p.rate)}, moving`],
        ["Due", "No date"],
        ["Locked", money(p.collateral, p.market)],
      ]}
      onOpen={onOpen}
    >
      <button type="button" className="btn btn-ghost btn-row" onClick={onOpen}>
        <Glyph name="lock" size={16} /> Fix my rate
      </button>
    </Box>
  );
}

function DepositBox({ d, onOpen }: { d: Deposit; onOpen: () => void }) {
  const { state: s, act } = useStore();
  return (
    <Box
      asset={d.asset}
      title={d.vault.name}
      sub="Lending"
      label="Worth now"
      figure={money(d.value, d.asset)}
      flag={d.ready > 1e-6 ? { text: "Ready to move", tone: "pos" } : undefined}
      facts={[
        ["Rate", pct(d.apr), "pos"],
        ["Round ends", `${day(d.vault.maturity)} · ${inDays(d.vault.maturity, s.now)}`],
        ["On its way", d.leaving > 1e-6 ? money(d.leaving, d.asset) : "–"],
      ]}
      onOpen={onOpen}
    >
      {d.ready > 1e-6 ? (
        <button
          type="button"
          className="btn btn-ghost btn-row"
          onClick={() => act((st) => withdrawBalance(st, d.vault.id, YOU), { text: `Done. ${money(d.ready, d.asset)} is in your wallet.` })}
        >
          <Glyph name="wallet" size={16} /> Move to wallet
        </button>
      ) : (
        <button type="button" className="btn btn-ghost btn-row" onClick={onOpen}>
          {d.value - d.leaving > 1e-6 ? "Take out" : "Details"}
        </button>
      )}
    </Box>
  );
}

/** Take some or all of a lending position out: in its breakdown. */
function TakeOut({ d }: { d: Deposit }) {
  const { state: s, act } = useStore();
  const free = Math.max(0, d.value - d.leaving);
  const step = d.asset === "USDC" ? 100 : 10_000;
  const [text, setText] = useState(trim(Math.floor(free * step) / step));
  const [asking, setAsking] = useState(false);
  const amount = parseAmount(text);
  const payBy = paidByIfAskedNow(s, d.vault);
  if (free <= 1e-6) return null;
  return (
    <div className="drawer-block">
      <AmountField id={`dr-take-${d.vault.id}`} label="Take out" value={text} onChange={setText} asset={d.asset} max={free} note={`Paid by ${day(payBy)} at the latest.`} />
      <button type="button" className="btn btn-primary btn-block" disabled={!(amount > 0) || amount > free + 1e-6} onClick={() => setAsking(true)}>
        Take out {amount > 0 ? money(amount, d.asset) : ""}
      </button>
      {asking && (
        <Confirm
          art="withdraw"
          title="Take out"
          big={money(amount, d.asset)}
          confirm="Ask to take it out"
          onClose={() => setAsking(false)}
          onConfirm={() => act((st) => requestWithdraw(st, d.vault.id, YOU, Math.min(amount, free)))}
          done={{ title: "Asked to take out", amount: money(Math.min(amount, free), d.asset), text: "Paid as loans are repaid", rows: [{ label: "Paid by", value: moment(payBy) }] }}
        >
          <Line label={<><Glyph name="vault" size={15} /> From</>} value={d.vault.name} />
          <Line label={<><Glyph name="calendar-clock" size={15} /> Paid by</>} value={moment(payBy)} />
          <p className="dialog-note">Most of it is out on loans, so it comes back as they&apos;re repaid. This can&apos;t be undone.</p>
        </Confirm>
      )}
    </div>
  );
}
