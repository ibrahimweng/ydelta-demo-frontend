/**
 * The line drawings in the confirmation popup and on empty screens: thin light
 * strokes on dark, isometric, with a soft glow behind, in the manner of the
 * reference and of Project 0's own site. Each one says what is about to happen
 * without words: coins going into a Vault, coins coming out, a new Vault, a
 * rate that stops moving.
 */
export type ArtKind = 'lend' | 'borrow' | 'repay' | 'withdraw' | 'vault' | 'fix' | 'time' | 'keeper';

const L = 'rgba(241,241,245,0.78)';
const F = 'rgba(241,241,245,0.28)';
const A = '#a797ff';

/** An isometric box: top face centred at (cx, cy), half-width a, height h. */
function Box({ cx, cy, a, h, faint, mark }: { cx: number; cy: number; a: number; h: number; faint?: boolean; mark?: boolean }) {
  const b = a * 0.58;
  const s = faint ? F : L;
  const top = `M${cx} ${cy - b} L${cx + a} ${cy} L${cx} ${cy + b} L${cx - a} ${cy} Z`;
  const left = `M${cx - a} ${cy} L${cx - a} ${cy + h} L${cx} ${cy + b + h} L${cx} ${cy + b}`;
  const right = `M${cx + a} ${cy} L${cx + a} ${cy + h} L${cx} ${cy + b + h}`;
  return (
    <g fill="none" stroke={s} strokeWidth={1} strokeLinejoin="round" strokeLinecap="round">
      <path d={top} fill="rgba(9,9,12,0.9)" className="art-draw" />
      <path d={left} fill="rgba(17,17,22,0.9)" className="art-draw" />
      <path d={right} fill="rgba(24,24,31,0.9)" className="art-draw" />
      {/* the dotted edge along the foot, as in the reference */}
      <path d={`M${cx - a} ${cy + h} L${cx} ${cy + b + h} L${cx + a} ${cy + h}`} stroke={s} strokeDasharray="1 3" transform="translate(0 4)" />
      {mark && <path d={`M${cx - a * 0.18} ${cy} L${cx} ${cy - b * 0.18} L${cx + a * 0.18} ${cy} L${cx} ${cy + b * 0.18} Z`} stroke={A} />}
    </g>
  );
}

/** An isometric coin, seen from above and a little to the side. */
function Coin({ cx, cy, r, t = 5, accent, cls }: { cx: number; cy: number; r: number; t?: number; accent?: boolean; cls?: string }) {
  const ry = r * 0.58;
  const s = accent ? A : L;
  return (
    <g fill="none" stroke={s} strokeWidth={1} className={cls}>
      <path d={`M${cx - r} ${cy} L${cx - r} ${cy + t} A${r} ${ry} 0 0 0 ${cx + r} ${cy + t} L${cx + r} ${cy}`} fill="rgba(17,17,22,0.95)" />
      <ellipse cx={cx} cy={cy} rx={r} ry={ry} fill="rgba(9,9,12,0.95)" />
      <ellipse cx={cx} cy={cy} rx={r * 0.62} ry={ry * 0.62} stroke={accent ? A : F} />
    </g>
  );
}

function Stack({ cx, cy, n, r, accent }: { cx: number; cy: number; n: number; r: number; accent?: boolean }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <Coin key={i} cx={cx} cy={cy - i * 7} r={r} accent={accent && i === n - 1} />
      ))}
    </g>
  );
}

/** A dashed path for money moving, drawn as it plays. */
function Flow({ d }: { d: string }) {
  return <path d={d} fill="none" stroke={A} strokeWidth={1.2} strokeDasharray="3 4" strokeLinecap="round" className="art-flow" />;
}

/** Thin orbits behind everything, as on Project 0's site. */
function Orbits() {
  return (
    <g fill="none" stroke="rgba(241,241,245,0.07)">
      <circle cx="120" cy="78" r="58" />
      <circle cx="120" cy="78" r="92" />
      <circle cx="120" cy="78" r="128" />
    </g>
  );
}

export function Art({ kind, size = 'md', flat }: { kind: ArtKind; size?: 'md' | 'sm'; flat?: boolean }) {
  return (
    <svg className={`art art-${size}`} viewBox="0 0 240 150" role="img" aria-hidden>
      <defs>
        <radialGradient id="art-glow" cx="50%" cy="55%" r="50%">
          <stop offset="0%" stopColor="#a797ff" stopOpacity="0.35" />
          <stop offset="55%" stopColor="#6cb0ff" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#6cb0ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      {!flat && <rect x="0" y="0" width="240" height="150" fill="url(#art-glow)" />}
      {!flat && <Orbits />}
      {kind === 'lend' && (
        <>
          <Stack cx={62} cy={104} n={4} r={18} accent />
          <Flow d="M78 70 C 100 40, 130 38, 150 52" />
          <Box cx={170} cy={66} a={36} h={40} mark />
          <Coin cx={128} cy={40} r={9} t={3} accent cls="art-float" />
        </>
      )}
      {kind === 'borrow' && (
        <>
          <Box cx={70} cy={60} a={36} h={40} mark />
          <Flow d="M96 64 C 120 40, 150 44, 168 70" />
          <Stack cx={178} cy={110} n={3} r={18} accent />
          <Coin cx={132} cy={44} r={9} t={3} accent cls="art-float" />
        </>
      )}
      {kind === 'repay' && (
        <>
          <Stack cx={64} cy={108} n={3} r={18} />
          <Flow d="M80 74 C 100 46, 132 42, 150 54" />
          <Box cx={172} cy={66} a={36} h={40} mark />
          <path d="M106 118 l8 8 l16 -16" fill="none" stroke={A} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" className="art-draw" />
        </>
      )}
      {kind === 'withdraw' && (
        <>
          <Box cx={68} cy={62} a={36} h={40} mark />
          <Flow d="M94 66 C 118 42, 150 46, 166 72" />
          <Stack cx={178} cy={112} n={3} r={18} accent />
        </>
      )}
      {kind === 'vault' && (
        <>
          <Box cx={90} cy={84} a={30} h={30} faint />
          <Box cx={150} cy={84} a={30} h={30} faint />
          <Box cx={120} cy={58} a={40} h={44} mark />
          <path d="M120 10 v14 M113 17 h14" stroke={A} strokeWidth={1.4} strokeLinecap="round" className="art-float" />
        </>
      )}
      {kind === 'fix' && (
        <>
          {/* a rate that moves, then a rate that doesn't */}
          <path d="M30 96 C 44 70, 56 116, 70 88 S 96 64, 110 84" fill="none" stroke={F} strokeWidth={1.2} />
          <path d="M110 84 H 210" fill="none" stroke={A} strokeWidth={1.6} strokeLinecap="round" className="art-draw" />
          <circle cx="110" cy="84" r="4" fill="rgba(9,9,12,1)" stroke={A} />
          <Box cx={178} cy={44} a={16} h={14} mark />
        </>
      )}
      {kind === 'time' && (
        <g fill="rgba(9,9,12,0.9)" stroke={L} strokeWidth={1} strokeLinejoin="round">
          {Array.from({ length: 9 }, (_, i) => {
            const x = 70 + i * 12;
            const hgt = 22 + i * 8;
            return <path key={i} d={`M${x} ${118 - hgt} l26 -10 v${hgt} l-26 10 Z`} stroke={i === 8 ? A : i > 5 ? L : F} className="art-draw" />;
          })}
        </g>
      )}
      {kind === 'keeper' && (
        <>
          <Box cx={92} cy={70} a={32} h={34} />
          <Box cx={156} cy={70} a={32} h={34} mark />
          <path d="M120 22 l-10 20 h10 l-6 18 l18 -24 h-10 l6 -14 Z" fill="none" stroke={A} strokeWidth={1.3} strokeLinejoin="round" className="art-float" />
        </>
      )}
    </svg>
  );
}

export type RoleKind = 'vaults' | 'private' | 'curator' | 'keeper';

/** Flat line drawings for the Pro roles on the landing page: no glow, no rings. */
export function RoleArt({ role }: { role: RoleKind }) {
  return (
    <svg className="role-art" viewBox="0 0 240 150" role="img" aria-hidden>
      {role === 'vaults' && (
        <>
          {/* lenders' money in on the left, borrowers take it out on the right */}
          <Stack cx={40} cy={112} n={4} r={15} accent />
          <Flow d="M54 82 C 70 58, 92 52, 104 62" />
          <Box cx={120} cy={70} a={30} h={34} mark />
          <Flow d="M138 92 C 156 108, 178 112, 190 104" />
          <Stack cx={202} cy={124} n={2} r={13} />
        </>
      )}
      {role === 'private' && (
        <>
          {/* only your money goes in */}
          <ellipse cx={136} cy={96} rx={70} ry={38} fill="none" stroke="rgba(241,241,245,0.2)" strokeDasharray="1 4" />
          <Stack cx={56} cy={110} n={5} r={15} accent />
          <Flow d="M70 72 C 90 46, 118 44, 128 56" />
          <Box cx={146} cy={70} a={32} h={36} mark />
        </>
      )}
      {role === 'curator' && (
        <>
          {/* many lenders in, a small fee back to you */}
          <Stack cx={36} cy={124} n={2} r={12} />
          <Stack cx={70} cy={132} n={3} r={12} />
          <Stack cx={48} cy={92} n={2} r={12} />
          <Flow d="M62 84 C 84 62, 112 58, 128 68" />
          <Flow d="M86 116 C 106 110, 120 104, 130 96" />
          <Box cx={150} cy={74} a={32} h={36} mark />
          <Flow d="M168 56 C 182 36, 196 30, 206 34" />
          <Coin cx={212} cy={30} r={9} t={3} accent cls="art-float" />
        </>
      )}
      {role === 'keeper' && (
        <>
          {/* the jobs that keep it running */}
          <Box cx={88} cy={78} a={30} h={32} />
          <Box cx={152} cy={78} a={30} h={32} mark />
          <path d="M122 22 l-10 20 h10 l-6 18 l18 -24 h-10 l6 -14 Z" fill="none" stroke={A} strokeWidth={1.3} strokeLinejoin="round" className="art-float" />
          <circle cx={88} cy={44} r={3} fill="none" stroke={L} />
          <circle cx={152} cy={44} r={3} fill="none" stroke={A} />
        </>
      )}
    </svg>
  );
}

/** The closing call to action's drawing: a test wallet's coins going into Vaults. */
export function CtaArt() {
  return (
    <svg className="cta-art" viewBox="0 0 480 190" role="img" aria-hidden>
      <path d="M240 60 L440 130 L240 200 L40 130 Z" fill="none" stroke="rgba(241,241,245,0.2)" strokeDasharray="1 5" transform="translate(0 -24)" />
      <Stack cx={92} cy={126} n={5} r={16} accent />
      <Stack cx={136} cy={146} n={3} r={16} />
      <Stack cx={150} cy={104} n={2} r={14} />
      <Stack cx={186} cy={130} n={4} r={14} accent />
      <Flow d="M204 98 C 236 64, 270 56, 296 70" />
      <Box cx={324} cy={86} a={40} h={40} mark />
      <Box cx={394} cy={118} a={22} h={22} faint />
      <Coin cx={262} cy={46} r={9} t={3} accent cls="art-float" />
    </svg>
  );
}

/** Drawings for the "What to know" cards: each keeps moving slowly. */
export function KnowArt({ kind }: { kind: 'borrow' | 'lend' }) {
  return (
    <svg className="know-art" viewBox="0 0 240 240" role="img" aria-hidden>
      {/* the round: a ring that turns slowly, with its end date riding on it */}
      <g className="know-spin">
        <circle cx={120} cy={112} r={92} fill="none" stroke="rgba(241,241,245,0.16)" strokeDasharray="1 6" />
        <circle cx={120} cy={20} r={4} fill="#09090c" stroke={A} />
      </g>
      <circle cx={120} cy={112} r={64} fill="none" stroke="rgba(241,241,245,0.1)" />
      {kind === 'borrow' ? (
        <>
          {/* what you put up stays locked in the Vault; the loan goes out to you */}
          <Box cx={120} cy={96} a={36} h={40} mark />
          <Flow d="M146 132 C 164 156, 176 170, 184 178" />
          <Stack cx={192} cy={206} n={3} r={15} accent />
          <path d="M110 58 v-8 a10 10 0 0 1 20 0 v8" fill="none" stroke={A} strokeWidth={1.3} className="art-float" />
        </>
      ) : (
        <>
          {/* your money goes in, and comes back as loans are repaid */}
          <Stack cx={50} cy={206} n={4} r={15} accent />
          <Flow d="M64 172 C 78 150, 92 138, 100 130" />
          <Box cx={128} cy={96} a={36} h={40} mark />
          <Flow d="M164 120 C 184 142, 192 160, 192 178" />
          <Coin cx={194} cy={190} r={10} t={3} accent cls="art-float" />
        </>
      )}
    </svg>
  );
}
