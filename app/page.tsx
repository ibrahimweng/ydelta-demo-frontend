import Link from 'next/link';
import { Brand } from '@/components/brand';
import { Glyph } from '@/components/glyph';
import { CtaArt } from '@/components/art';
import { HeroScene } from '@/components/hero-scene';
import { PaintPanel } from '@/components/paint-panel';
import { KnowCards } from '@/components/know-cards';
import { SpaceBg } from '@/components/space';
import { WhyDemo } from '@/components/why-demo';
import { ProExplorer } from '@/components/pro-explorer';
import { SectionRail } from '@/components/section-rail';

export default function Landing() {
  return (
    <div className="landing">
      <header className="l-top">
        <Brand />
        <nav className="l-nav" aria-label="Site">
          <a href="#how">How it works</a>
          <a href="#why">Why yDelta</a>
          <a href="#pro">Pro</a>
          <a href="#know">What to know</a>
        </nav>
        <Link href="/app" className="btn btn-primary btn-sm l-cta">
          Try the app
        </Link>
      </header>

      <section className="hero">
        <div className="hero-words">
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
        <div className="howcs">
          <HowCard
            pic="/landing/paint-lend.jpg"
            title="Lend"
            label="How lending works"
            steps={['Pick a coin and how long: 7, 30 or 60 days', 'See your fixed rate, then lend', 'Take it back any time, by a date you see up front']}
            href="/app?tab=lend"
            cta="Try lending"
          />
          <HowCard
            flip
            pic="/landing/paint-borrow.jpg"
            title="Borrow"
            label="How borrowing works"
            steps={['Put up a coin you own, like SOL or BTC', 'Pick how much, and the date you’ll repay', 'Repay early or on time, and get it back']}
            href="/app?tab=borrow"
            cta="Try borrowing"
          />
        </div>
      </section>

      <section className="why" id="why" aria-labelledby="why-title">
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
      <SectionRail />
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

/**
 * One way to use yDelta, as a wide card: a painted panel with its name on
 * one side, the steps and a button on the other.
 * The second card is mirrored.
 */
function HowCard(props: { pic: string; title: string; label: string; steps: string[]; href: string; cta: string; flip?: boolean }) {
  return (
    <article className={`howc${props.flip ? ' howc-flip' : ''}`}>
      <PaintPanel src={props.pic} className="howc-pic">
        <span className="howc-chip">Simple mode</span>
        <h3 className="howc-title">{props.title}</h3>
      </PaintPanel>
      <div className="howc-side">
        <p className="howc-label">{props.label}</p>
        <div className="howc-bottom">
          <ul className="howc-steps">
            {props.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          <Link href={props.href} className="howc-cta">
            {props.cta} <Glyph name="arrow-right" size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}
