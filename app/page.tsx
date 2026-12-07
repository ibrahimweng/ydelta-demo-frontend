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
          Explore the demo
        </Link>
      </header>

      <section className="hero">
        <div className="hero-words">
          <h1>
            <span className="hero-line">Borrow at a fixed rate.</span> <span className="hero-line">Lend on your own terms.</span>
          </h1>
          <p className="hero-sub">
            Borrow against supported assets at a rate fixed for the loan term, or choose a lending Vault that fits your strategy. Unused capital can keep earning between loans.
          </p>
          <div className="hero-actions">
            <Link href="/app" className="btn btn-primary btn-lg">
              Explore the demo
            </Link>
            <a href="#how" className="btn btn-ghost btn-lg">
              How it works
            </a>
          </div>
          <p className="hero-note">Sample balances and rates · No real funds.</p>
        </div>
        <HeroScene />
      </section>

      <section className="how" id="how" aria-labelledby="how-title">
        <Tag>The basics</Tag>
        <div className="section-head">
          <h2 id="how-title" className="section-title">
            How it works
          </h2>
          <p className="muted section-sub">Choose how to use your capital.</p>
        </div>
        <div className="howcs">
          <HowCard
            pic="/landing/paint-lend.jpg"
            title="Lend"
            label="How lending works"
            steps={[
              'Choose an asset and a Vault. Review its maturity date and remaining days.',
              'Review the estimated return, then lend.',
              'Request a withdrawal at any time. Requests queue until funds are available.',
            ]}
            note="Returns vary. Deposits stay invested across terms until you exit."
            href="/app?tab=lend"
            cta="Try lending"
          />
          <HowCard
            flip
            pic="/landing/paint-borrow.jpg"
            title="Borrow"
            label="How borrowing works"
            steps={['Use an asset you own as collateral, like SOL or BTC.', 'Pick how much, and the date you’ll repay.', 'Repay early for a fee, or on time, and get your collateral back.']}
            href="/app?tab=borrow"
            cta="Try borrowing"
          />
        </div>
      </section>

      <section className="why" id="why" aria-labelledby="why-title">
        <Tag>Why yDelta</Tag>
        <h2 id="why-title" className="section-title">
          Clear loan terms.
          <span className="muted"> More ways to put capital to work.</span>
        </h2>
        <WhyDemo />
      </section>

      <section className="pro" id="pro" aria-labelledby="pro-title">
        <Tag>Lending Vaults</Tag>
        <div className="section-head">
          <h2 id="pro-title" className="section-title">
            Pick a lending strategy. Or manage your own.
          </h2>
          <p className="muted section-sub">Switch to Pro in the app to create Vaults, lend to others, and keep things running.</p>
        </div>
        <ProExplorer />
      </section>

      <section className="know" id="know" aria-labelledby="know-title">
        <Tag>The rules</Tag>
        <div className="section-head">
          <h2 id="know-title" className="section-title">
            Before you lend or borrow.
          </h2>
          <p className="muted section-sub">The fees and risks that come with each.</p>
        </div>
        <KnowCards />
      </section>

      <section className="protocols" id="protocols" aria-labelledby="protocols-title">
        <Tag>For protocols</Tag>
        <div className="section-head">
          <h2 id="protocols-title" className="section-title">
            Add fixed rates to your lending market.
          </h2>
          <p className="muted section-sub">Project 0 is the current integration. Here&apos;s what&apos;s live today.</p>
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
        <h2>Explore a loan from deposit to repayment.</h2>
        <p className="muted">A sample wallet holds $10,000 and some SOL, BTC and JitoSOL. Lend, borrow, then move the demo clock to maturity.</p>
        <Link href="/app" className="btn btn-primary btn-lg">
          Explore the demo
        </Link>
        <CtaArt />
      </section>

      <footer className="l-foot">
        <div className="foot-top">
          <div className="foot-brand">
            <Brand />
            <p className="muted">
              Fixed-rate credit on Solana.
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
    title: 'Your rate becomes the base',
    text: 'New quotes follow your rate as the reference rate. Rates on existing loans stay fixed.',
  },
  {
    icon: 'landmark',
    title: 'Liquidity stays in your pools',
    text: 'Deposits sit in your market and can earn until they’re lent.',
  },
  {
    icon: 'lock',
    title: 'Keep your borrowers',
    text: 'Borrowers can fix a variable-rate loan and stay with you.',
  },
  {
    icon: 'users',
    title: 'Curators bring new lenders',
    text: 'Anyone can start a Vault and bring their own lenders.',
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
