import Link from 'next/link';
import { Brand } from '@/components/brand';
import { CtaArt } from '@/components/art';
import { HeroScene } from '@/components/hero-scene';
import { ProExplorer } from '@/components/pro-explorer';

export default function Landing() {
  return (
    <div className="landing">
      <header className="l-top">
        <Brand />
        <nav className="l-nav" aria-label="Site">
          <a href="#how">How it works</a>
          <a href="#pro">Pro</a>
          <a href="#know">What to know</a>
          <Link href="/app" className="btn btn-primary btn-sm">
            Try the app
          </Link>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-words">
          <p className="eyebrow">Fixed-rate loans on Solana</p>
          <h1>Borrow and lend at a fixed rate.</h1>
          <p className="hero-sub">You know the rate and the due date before you start. Neither changes.</p>
          <div className="hero-actions">
            <Link href="/app" className="btn btn-primary btn-lg">
              Try the test app
            </Link>
            <a href="#how" className="btn btn-ghost btn-lg">
              How it works
            </a>
          </div>
          <p className="muted small">A test wallet with $10,000 is ready. No sign-up, no real money.</p>
        </div>
        <HeroScene />
      </section>

      <section className="why" aria-labelledby="why-title">
        <h2 id="why-title" className="section-title">
          Most fixed-rate lending makes you post an offer and wait.
          <span className="muted"> yDelta gives you a price now.</span>
        </h2>
        <div className="why-grid">
          <article>
            <span className="why-n">01</span>
            <h3>The price is set for you</h3>
            <p>Each Vault quotes a rate. Take it straight away. No offers to post, no waiting for a match.</p>
          </article>
          <article>
            <span className="why-n">02</span>
            <h3>Waiting money still earns</h3>
            <p>Money not lent yet, and what borrowers put up, keep earning in Project 0 the whole time.</p>
          </article>
          <article>
            <span className="why-n">03</span>
            <h3>Switch to fixed in one step</h3>
            <p>Owe Project 0 at a rate that moves? Lock it at a fixed rate without paying the loan off first.</p>
          </article>
        </div>
      </section>

      <section className="how" id="how" aria-labelledby="how-title">
        <div className="section-head">
          <p className="eyebrow">The basics</p>
          <h2 id="how-title" className="section-title">
            How it works
          </h2>
          <p className="muted section-sub">Two things most people come for. Both are in Simple mode.</p>
        </div>
        <div className="how-grid">
          <div className="how-col">
            <h3>Lend</h3>
            <ol>
              <li>
                <strong>Pick a coin and how long.</strong> USDC, SOL or BTC, for 7, 30 or 60 days.
              </li>
              <li>
                <strong>Your money is lent at a fixed rate.</strong> Until a borrower takes it, it earns in Project 0.
              </li>
              <li>
                <strong>Ask for it back any time.</strong> You&apos;re paid as loans are repaid, by a date you see up front.
              </li>
            </ol>
          </div>
          <div className="how-col">
            <h3>Borrow</h3>
            <ol>
              <li>
                <strong>Put something up.</strong> SOL, BTC, JitoSOL or USDC. It stays yours and keeps earning.
              </li>
              <li>
                <strong>Pick how much and when you&apos;ll repay.</strong> The rate is fixed until then.
              </li>
              <li>
                <strong>Repay and get it back.</strong> Repaying early costs nothing.
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="pro" id="pro" aria-labelledby="pro-title">
        <div className="section-head">
          <p className="eyebrow">Pro</p>
          <h2 id="pro-title" className="section-title">
            Run the market, not just use it.
          </h2>
          <p className="muted section-sub">Switch to Pro in the app to create Vaults, lend to others, and keep things running.</p>
        </div>
        <ProExplorer />
      </section>

      <section className="know" id="know" aria-labelledby="know-title">
        <h2 id="know-title" className="section-title">
          What to know
        </h2>
        <div className="know-grid">
          <p>
            <strong>If you borrow:</strong> repay by the due date. After one extra day, what you put up is sold to repay the loan. It&apos;s also sold if
            its value falls too far.
          </p>
          <p>
            <strong>If you lend:</strong> your money is out on loans until they&apos;re repaid. You can ask for it back any time, and you&apos;ll see the
            latest date you&apos;ll get it.
          </p>
        </div>
      </section>

      <section className="cta">
        <h2>See it work in two minutes.</h2>
        <p className="muted">A test wallet with $10,000 and some SOL, BTC and JitoSOL. Lend, borrow, then skip ahead to the due date.</p>
        <Link href="/app" className="btn btn-primary btn-lg">
          Try the app
        </Link>
        <CtaArt />
      </section>

      <footer className="l-foot">
        <span>yDelta</span>
        <span className="muted">Built on Project 0 · This version runs on sample data</span>
      </footer>
    </div>
  );
}
