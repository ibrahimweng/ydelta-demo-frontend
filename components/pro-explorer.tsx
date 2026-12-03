'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Glyph } from './glyph';

interface Role {
  id: string;
  name: string;
  line: string;
  points: string[];
  href: string;
  cta: string;
}

const ROLES: Role[] = [
  {
    id: 'vaults',
    name: 'Vaults',
    line: 'Where every rate comes from.',
    points: [
      'One coin, one round, one end date for every loan in it',
      'The rate is Project 0’s rate plus a margin',
      'The margin rises as more of the Vault is lent',
      'Money not lent yet keeps earning in Project 0',
    ],
    href: '/app?tab=vaults',
    cta: 'See all Vaults',
  },
  {
    id: 'private',
    name: 'Private lenders',
    line: 'Lend your own money, on your own rules.',
    points: ['Only your money goes in', 'You pick the coin, the length and your margin', 'You decide who can borrow', 'Pause new loans any time'],
    href: '/app?tab=mine',
    cta: 'Create a Vault',
  },
  {
    id: 'curator',
    name: 'Curators',
    line: 'Run a Vault for other lenders and earn a fee.',
    points: ['Anyone can bring money to your Vault', 'Earn 10% of the interest it makes', 'Rule changes wait for the next round', 'Collect your fee whenever you like'],
    href: '/app?tab=mine',
    cta: 'Start a Pool Vault',
  },
  {
    id: 'keeper',
    name: 'Keepers',
    line: 'Keep the market running and get paid for it.',
    points: ['End rounds and pay lenders back on time', 'Sell what was put up when a loan isn’t repaid', 'Earn 2% of what a sale repays', 'Run jobs yourself, or switch on auto'],
    href: '/app?tab=keeper',
    cta: 'Open Keeper',
  },
];

/**
 * The Pro roles, after Loopscale's "For Curators / For Builders": the names
 * stacked large on the left, the chosen one bright and the rest faded, and
 * on the right one line, a button to try it, and four points.
 */
export function ProExplorer() {
  const [active, setActive] = useState(0);
  const role = ROLES[active];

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
            aria-controls="role-panel"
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

      <div id="role-panel" role="tabpanel" aria-labelledby={`role-${role.id}`} className="roles-panel" key={role.id}>
        <div className="roles-lead">
          <p>{role.line}</p>
          <Link href={role.href} className="btn btn-primary">
            {role.cta} <Glyph name="arrow-right" size={15} />
          </Link>
        </div>
        <ul className="roles-points">
          {role.points.map((p, i) => (
            <li key={p} style={{ animationDelay: `${60 + i * 50}ms` }}>
              <span className="roles-check">
                <Glyph name="check" size={13} />
              </span>
              {p}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
