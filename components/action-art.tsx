import type { ArtKind } from './art';

/**
 * One small moving picture of the action itself, in the popup that confirms
 * it. Before you confirm it rests in its starting pose; once it's done it
 * plays once: the coin drops into the Vault when you lend, comes out of it
 * when you borrow, and so on. Then the check appears.
 */
export function ActionArt({ kind, done }: { kind: ArtKind; done: boolean }) {
  return (
    <svg className={`aa aa-${kind}${done ? ' aa-play' : ''}`} viewBox="0 0 160 112" width="208" height="146" aria-hidden>
      {kind === 'fix' ? <Fix /> : <Vault kind={kind} />}
      <g className="aa-check">
        <circle cx="118" cy="44" r="11" />
        <path d="M113 44.5l3.3 3.3 6.2-6.6" />
      </g>
    </svg>
  );
}

function Coin({ className }: { className: string }) {
  return (
    <g className={`aa-coin ${className}`}>
      <circle cx="80" cy="22" r="10" />
      <circle cx="80" cy="22" r="5" className="aa-coin-in" />
    </g>
  );
}

function Lock({ open }: { open?: boolean }) {
  return (
    <g className={`aa-lock${open ? ' aa-lock-open' : ''}`}>
      <path className="aa-shackle" d="M25 79v-4a5 5 0 0 1 10 0v4" />
      <rect x="21" y="79" width="18" height="13" rx="4" />
    </g>
  );
}

function Vault({ kind }: { kind: ArtKind }) {
  const draws = kind === 'vault';
  return (
    <>
      <rect className={`aa-box${draws ? ' aa-draw' : ''}`} x="50" y="52" width="60" height="46" rx="14" pathLength={1} />
      <rect className="aa-slot" x="68" y="60" width="24" height="4" rx="2" />
      <path className="aa-ground" d="M40 104h80" />
      {(kind === 'lend' || kind === 'repay') && <Coin className="aa-in" />}
      {(kind === 'borrow' || kind === 'withdraw') && <Coin className={kind === 'borrow' ? 'aa-out' : 'aa-out-wallet'} />}
      {kind === 'borrow' && <Lock />}
      {kind === 'repay' && <Lock open />}
      {kind === 'withdraw' && (
        <g className="aa-wallet">
          <rect x="120" y="68" width="30" height="22" rx="6" />
          <path d="M140 79h10" />
        </g>
      )}
    </>
  );
}

function Fix() {
  return (
    <>
      <path className="aa-wave" d="M22 66c12 0 12-20 24-20s12 28 24 28 12-24 24-24 12 16 24 16 12-10 20-10" />
      <path className="aa-flat aa-draw" d="M22 60h116" pathLength={1} />
      <path className="aa-ground" d="M22 92h116" />
    </>
  );
}
