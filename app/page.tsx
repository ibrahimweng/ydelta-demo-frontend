import Link from 'next/link';
import { Brand } from '@/components/brand';
import { Glyph } from '@/components/glyph';
import type { GlyphName } from '@/lib/glyphs';
import { CtaArt } from '@/components/art';
import { HeroScene } from '@/components/hero-scene';
import { KnowCards } from '@/components/know-cards';
import { SpaceBg } from '@/components/space';
import { WhyDemo } from '@/components/why-demo';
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

      <section className="how" id="how" aria-labelledby="how-title">
        <Tag>The basics</Tag>
        <div className="section-head">
          <h2 id="how-title" className="section-title">
            How it works
          </h2>
          <p className="muted section-sub">Two things most people come for. Both are in Simple mode.</p>
        </div>
        <div className="how-grid">
          <Flow
            title="Lend"
            line="Earn a fixed rate on a coin you hold."
            steps={[
              ['coins', 'Pick a coin and how long'],
              ['lock', 'Your rate is fixed'],
              ['arrow-down-left', 'Take it back any time'],
            ]}
          />
          <Flow
            title="Borrow"
            line="Borrow against a coin you’d rather keep."
            steps={[
              ['shield-check', 'Put something up'],
              ['calendar-clock', 'Pick your repay date'],
              ['lock-open', 'Repay and get it back'],
            ]}
          />
        </div>
      </section>

      <section className="why" aria-labelledby="why-title">
        <Tag>Why yDelta</Tag>
        <h2 id="why-title" className="section-title">
          Most fixed-rate lending makes you post an offer and wait.
          <span className="muted"> yDelta gives you a price now.</span>
        </h2>
        <WhyDemo />
      </section>

      <section className="pro" id="pro" aria-labelledby="pro-title">
        <Tag>Pro</Tag>
        <div className="section-head">
          <h2 id="pro-title" className="section-title">
            Run the market, not just use it.
          </h2>
          <p className="muted section-sub">Switch to Pro in the app to create Vaults, lend to others, and keep things running.</p>
        </div>
        <ProExplorer />
      </section>

      <section className="know" id="know" aria-labelledby="know-title">
        <Tag>Before you start</Tag>
        <div className="section-head">
          <h2 id="know-title" className="section-title">
            What to know
          </h2>
          <p className="muted section-sub">Two rules worth knowing before you start.</p>
        </div>
        <KnowCards />
      </section>

      <section className="cta">
        <SpaceBg anchor=".cta-art" />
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

/** A section's tag. On wide screens it sits outside the left guide line. */
function Tag({ children }: { children: React.ReactNode }) {
  return (
    <p className="tag-side">
      <span aria-hidden />
      {children}
    </p>
  );
}

/** One way to use yDelta as three short steps, read left to right. */
function Flow({ title, line, steps }: { title: string; line: string; steps: [GlyphName, string][] }) {
  return (
    <div className="flow">
      <h3>{title}</h3>
      <p className="muted">{line}</p>
      <ol>
        {steps.map(([icon, text]) => (
          <li key={text}>
            <span className="flow-icon">
              <Glyph name={icon} size={18} />
            </span>
            {text}
          </li>
        ))}
      </ol>
    </div>
  );
}
