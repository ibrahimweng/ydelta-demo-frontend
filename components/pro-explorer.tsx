'use client';

import Link from 'next/link';
import { useState } from 'react';
import { RoleArt, type RoleKind } from './art';
import { Glyph } from './glyph';

interface Role {
  id: RoleKind;
  name: string;
  line: string;
  what: string;
  facts: [string, string][];
  href: string;
  cta: string;
}

const ROLES: Role[] = [
  {
    id: 'vaults',
    name: 'Vaults',
    line: 'Where every rate comes from.',
    what: 'A Vault holds lenders’ money for one coin and one length of time, and quotes a rate anyone can take straight away. Money not lent yet keeps earning in Project 0.',
    facts: [
      ['Rate', 'Project 0 + a margin'],
      ['Every loan due', 'At the round’s end'],
    ],
    href: '/app?tab=vaults',
    cta: 'See all Vaults',
  },
  {
    id: 'private',
    name: 'Private lenders',
    line: 'Lend your own money, on your own rules.',
    what: 'Create a Vault only you put money into. Pick the coin, how long, your margin and what borrowers can put up, and decide who can borrow.',
    facts: [
      ['Who lends', 'Only you'],
      ['Pause', 'Any time'],
    ],
    href: '/app?tab=mine',
    cta: 'Create a Vault',
  },
  {
    id: 'curator',
    name: 'Curators',
    line: 'Run a Vault for other lenders and earn a fee.',
    what: 'Open your Vault to anyone. Lenders bring the money, you set the rules, and a share of the interest comes back to you.',
    facts: [
      ['Your fee', '10% of the interest'],
      ['Rule changes', 'Start next round'],
    ],
    href: '/app?tab=mine',
    cta: 'Start a Pool Vault',
  },
  {
    id: 'keeper',
    name: 'Keepers',
    line: 'Keep the market running and get paid for it.',
    what: 'Some jobs need doing on time: ending a round, paying lenders back, and selling what was put up when a loan isn’t repaid. Anyone can do them.',
    facts: [
      ['You earn', '2% of what a sale repays'],
      ['Run', 'Yourself, or on auto'],
    ],
    href: '/app?tab=keeper',
    cta: 'Open Keeper',
  },
];

/**
 * The Pro roles, after Loopscale's "For Curators / For Builders": the names
 * stacked large on the left, the chosen one bright and the rest faded. On the
 * right, one line and a button to try it, then a picture and a short
 * explanation. Every role's detail sits in the same space, so switching never
 * moves anything else on the page.
 */
export function ProExplorer() {
  const [active, setActive] = useState(0);

  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (active + d + ROLES.length) % ROLES.length;
    setActive(next);
    document.getElementById(`role-${ROLES[next].id}`)?.focus();
  };

  return (
    <div className="roles">
      <div className="roles-names" role="tablist" aria-label="Pro roles" aria-orientation="vertical" onKeyDown={onKey}>
        {ROLES.map((r, i) => (
          <button
            key={r.id}
            id={`role-${r.id}`}
            type="button"
            role="tab"
            aria-selected={i === active}
            aria-controls={`role-panel-${r.id}`}
            tabIndex={i === active ? 0 : -1}
            className="roles-name"
            onClick={() => setActive(i)}
            onMouseEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
          >
            {r.name}
          </button>
        ))}
      </div>

      <div className="roles-stage">
        {ROLES.map((r, i) => (
          <div
            key={r.id}
            id={`role-panel-${r.id}`}
            role="tabpanel"
            aria-labelledby={`role-${r.id}`}
            aria-hidden={i !== active}
            className={`roles-panel${i === active ? ' is-on' : ''}`}
          >
            <div className="roles-lead">
              <p>{r.line}</p>
              <Link href={r.href} className="btn btn-primary" tabIndex={i === active ? 0 : -1}>
                {r.cta} <Glyph name="arrow-right" size={15} />
              </Link>
            </div>
            <div className="roles-card">
              <div className="roles-pic">
                <RoleArt role={r.id} />
              </div>
              <div className="roles-words">
                <p className="roles-what">{r.what}</p>
                <dl className="roles-facts">
                  {r.facts.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
