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
    name: 'Lend in a pool',
    line: 'Where every rate comes from.',
    what: 'A Vault holds lenders’ capital in one asset for one term. New quotes rise with utilization. Once accepted, a loan’s rate is fixed for its current term.',
    facts: [
      ['Quoted rate', 'Reference rate + pricing spread'],
      ['Every loan matures', 'At the term’s end'],
    ],
    href: '/app?tab=vaults',
    cta: 'See all Vaults',
  },
  {
    id: 'private',
    name: 'Manage private capital',
    line: 'Lend your own capital, with rules you set.',
    what: 'Create a Vault that only you supply. Pick the asset, the term, your pricing spread and the collateral borrowers can use.',
    facts: [
      ['Who lends', 'Only you'],
      ['Rules', 'Changes take effect from a new term with 72 hours’ notice'],
    ],
    href: '/app?tab=mine',
    cta: 'Create a Vault',
  },
  {
    id: 'curator',
    name: 'Curate a Vault',
    line: 'Run a Vault for other lenders and earn a fee.',
    what: 'Open your Vault to anyone. Lenders bring the money, you set the rules, and a share of the interest comes back to you.',
    facts: [
      ['Your fee', 'Up to 20%, set once'],
      ['Rule changes', 'Changes take effect from a new term with 72 hours’ notice'],
    ],
    href: '/app?tab=mine',
    cta: 'Start a Pool Vault',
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
      <div className="roles-names" role="tablist" aria-label="Lending Vaults" aria-orientation="vertical" onKeyDown={onKey}>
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
