import Link from 'next/link';
import { Brand } from '@/components/brand';
import { Glyph } from '@/components/glyph';
import type { GlyphName } from '@/lib/glyphs';
import { CtaArt } from '@/components/art';
import { FootMark } from '@/components/foot-mark';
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
          <a href="#pro">Lending Vaults</a>
          <a href="#know">What to know</a>
          <a href="#protocols">For protocols</a>
        </nav>
        <Link href="/app" className="btn btn-primary btn-sm l-cta">
          Try the demo
        </Link>
      </header>

      <section className="hero">
        <div className="hero-words">
          <h1>
            <span className="hero-line">Fixed credit</span> <span className="hero-line">on Solana.</span>
          </h1>
          <p className="hero-sub">
            Borrowers get a rate that stays the same until the loan ends. Lenders earn the interest. Lending markets can offer both to the people they already serve.
          </p>
          <div className="hero-actions">
            <Link href="/app" className="btn btn-primary btn-lg">
              Try the demo
            </Link>
            <a href="#how" className="btn btn-ghost btn-lg">
              How it works
            </a>
          </div>
          <p className="hero-note">The demo uses sample balances. No real money.</p>
        </div>
        <HeroScene />
      </section>

      <section className="how" id="how" aria-labelledby="how-title">
        <Tag>The basics</Tag>
        <div className="section-head">
          <h2 id="how-title" className="section-title">
            How it works
          </h2>
          <p className="muted section-sub">Two ways to use yDelta.</p>
        </div>
        <div className="howcs">
          <HowCard
            pic="/landing/paint-lend.jpg"
            title="Lend"
            label="How lending works"
            steps={[
              'Choose an asset and a Vault. Each Vault shows its maturity date.',
              'Check the Estimated lending APR, then lend.',
              'Request a withdrawal when you want out. It is paid as capital becomes free.',
            ]}
            note="The return is an estimate and can change. Your deposit carries into the next term until you leave."
            href="/app?tab=lend"
            cta="Try lending"
          />
          <HowCard
            flip
            pic="/landing/paint-borrow.jpg"
            title="Borrow"
            label="How borrowing works"
            steps={[
              'Put up an asset you hold, like SOL or BTC, as collateral. Every loan is backed this way.',
              'Choose an amount and a maturity date. Your Fixed APR is set now.',
              'Repay by maturity to get your collateral back. Repaying early has a fee.',
            ]}
            href="/app?tab=borrow"
            cta="Try borrowing"
          />
        </div>
      </section>

      <section className="why" id="why" aria-labelledby="why-title">
        <Tag>Why yDelta</Tag>
        <h2 id="why-title" className="section-title">
          A rate you can plan around.
          <span className="muted"> And capital that keeps earning.</span>
        </h2>
        <WhyDemo />
      </section>

      <section className="pro" id="pro" aria-labelledby="pro-title">
        <Tag>Lending Vaults</Tag>
        <div className="section-head">
          <h2 id="pro-title" className="section-title">
            Lending Vaults.
          </h2>
          <p className="muted section-sub">Lend into a shared Vault, run your own, or run one for others and keep a share of the interest.</p>
        </div>
        <ProExplorer />
      </section>

      <section className="know" id="know" aria-labelledby="know-title">
        <Tag>The rules</Tag>
        <div className="section-head">
          <h2 id="know-title" className="section-title">
            Before you start.
          </h2>
          <p className="muted section-sub">Every rule is shown before you sign. Here is what each side pays and risks.</p>
        </div>
        <KnowCards />
      </section>

      <section className="protocols" id="protocols" aria-labelledby="protocols-title">
        <Tag>For protocols</Tag>
        <div className="section-head">
          <h2 id="protocols-title" className="section-title">
            For lending markets.
          </h2>
          <p className="muted section-sub">yDelta adds fixed-rate loans to a market that already exists. Project 0 is the first. Each market that adds it gives every borrower and lender more choice.</p>
        </div>
        <div className="ppoints">
          {POINTS.map((pt) => (
            <article key={pt.title} className="ppoint">
              <Glyph name={pt.icon} size={20} className="ppoint-icon" />
              <h3>{pt.title}</h3>
              <p>{pt.text}</p>
            </article>
          ))}
        </div>
        <dl className="pfacts">
          {FACTS.map(([k, items]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>
                {items.map((x) => (
                  <span key={x.name} className="pfacts-item">
                    {x.name}
                    {x.live && <span className="pfacts-live">Live</span>}
                  </span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="cta">
        <SpaceBg anchor=".cta-art" />
        <h2>See it work, start to finish.</h2>
        <p className="muted">The demo gives you a sample wallet with $10,000 and some SOL, BTC and JitoSOL. Lend, borrow, then move the clock to maturity to see how a loan ends.</p>
        <Link href="/app" className="btn btn-primary btn-lg">
          Try the demo
        </Link>
        <CtaArt />
      </section>

      <footer className="l-foot">
        <div className="foot-top">
          <div className="foot-brand">
            <Brand />
            <p className="muted">
              Fixed credit on Solana.
              <br />
              Built on Project 0.
            </p>
          </div>
          <nav className="foot-cols" aria-label="Footer">
            <FootCol
              title="Page"
              links={[
                ['How it works', '#how'],
                ['Why yDelta', '#why'],
                ['Lending Vaults', '#pro'],
                ['What to know', '#know'],
                ['For protocols', '#protocols'],
              ]}
            />
            <FootCol
              title="App"
              links={[
                ['Lend', '/app?tab=lend'],
                ['Borrow', '/app?tab=borrow'],
                ['Dashboard', '/app?tab=money'],
                ['All Vaults', '/app?tab=vaults'],
                ['Curate', '/app?tab=mine'],
              ]}
            />
            <FootCol
              title="Elsewhere"
              links={[
                ['Project 0', 'https://www.0.xyz'],
                ['GitHub', 'https://github.com/ibrahimweng/ydelta-demo-frontend'],
              ]}
            />
          </nav>
        </div>
        <div className="foot-base">
          <FootMark />
          <div className="foot-fine">
            <span>© {new Date().getFullYear()} yDelta</span>
            <span>This version runs on sample data. No real money.</span>
          </div>
        </div>
      </footer>
      <SectionRail />
    </div>
  );
}

/** For protocols: what a lending market gets by adding yDelta. */
const POINTS: { icon: GlyphName; title: string; text: string }[] = [
  {
    icon: 'percent',
    title: 'Your rate is the base',
    text: 'Quotes start from your market’s rate. Loans already taken keep their rate.',
  },
  {
    icon: 'landmark',
    title: 'Deposits stay with you',
    text: 'Capital waiting to be lent sits in your market and earns there.',
  },
  {
    icon: 'lock',
    title: 'Borrowers stay with you',
    text: 'A borrower who wants a Fixed APR can move to one without leaving your market.',
  },
  {
    icon: 'users',
    title: 'Curators bring new lenders',
    text: 'Anyone can start a Vault and invite lenders to it. That is new capital for your market.',
  },
];

/** The facts under the points: each integration and whether it is live. */
const FACTS: [string, { name: string; live?: boolean }[]][] = [
  ['Built on', [{ name: 'Project 0', live: true }]],
  [
    'Unused capital also earns in',
    [
      { name: 'Kamino', live: true },
      { name: 'JupLend', live: true },
    ],
  ],
  ['Network', [{ name: 'Solana' }]],
];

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
 * One way to use yDelta, as a wide card: a painted panel with its title on
 * one side, the steps, an optional note and a text link on the other.
 * The second card is mirrored.
 */
function HowCard(props: { pic: string; title: string; label: string; steps: string[]; note?: string; href: string; cta: string; flip?: boolean }) {
  return (
    <article className={`howc${props.flip ? ' howc-flip' : ''}`}>
      <PaintPanel src={props.pic} className="howc-pic">
        <h3 className="howc-title">{props.label}</h3>
      </PaintPanel>
      <div className="howc-side">
        <div className="howc-bottom">
          <ul className="howc-steps">
            {props.steps.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {props.note && <p className="howc-note">{props.note}</p>}
          <Link href={props.href} className="howc-cta">
            {props.cta} <Glyph name="arrow-right" size={14} />
          </Link>
        </div>
      </div>
    </article>
  );
}

/** One column of footer links. Outside links open in a new tab. */
function FootCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div className="foot-col">
      <p className="foot-h">{title}</p>
      <ul>
        {links.map(([label, href]) => (
          <li key={label}>
            {href.startsWith('http') ? (
              <a href={href} target="_blank" rel="noreferrer">
                {label}
              </a>
            ) : (
              <Link href={href}>{label}</Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
