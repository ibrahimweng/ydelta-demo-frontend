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

type Pt = [number, number];

/** A path through the points with every corner rounded off by up to r. */
export function roundPath(pts: Pt[], r: number, closed = true) {
  const n = pts.length;
  const f = (v: number) => v.toFixed(2);
  const cut = (a: Pt, b: Pt, d: number): Pt => {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const k = Math.min(d, len / 2) / len;
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const isEnd = !closed && (i === 0 || i === n - 1);
    if (isEnd) {
      d += i === 0 ? `M${f(p[0])} ${f(p[1])}` : `L${f(p[0])} ${f(p[1])}`;
      continue;
    }
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const a = cut(p, prev, r);
    const b = cut(p, next, r);
    d += `${d ? 'L' : 'M'}${f(a[0])} ${f(a[1])}Q${f(p[0])} ${f(p[1])} ${f(b[0])} ${f(b[1])}`;
  }
  return closed ? `${d}Z` : d;
}

/** An isometric box with soft corners: top face centred at (cx, cy), half-width a, height h. */
function Box({ cx, cy, a, h, faint, mark }: { cx: number; cy: number; a: number; h: number; faint?: boolean; mark?: boolean }) {
  const b = a * 0.58;
  const s = faint ? F : L;
  const r = Math.max(3, a * 0.14);
  const T: Pt = [cx, cy - b];
  const R: Pt = [cx + a, cy];
  const B: Pt = [cx, cy + b];
  const Lp: Pt = [cx - a, cy];
  const down = (p: Pt): Pt => [p[0], p[1] + h];
  const m = a * 0.18;
  return (
    <g fill="none" stroke={s} strokeWidth={1} strokeLinejoin="round" strokeLinecap="round">
      <path d={roundPath([Lp, B, down(B), down(Lp)], r)} fill="rgba(17,17,22,0.9)" className="art-draw" />
      <path d={roundPath([B, R, down(R), down(B)], r)} fill="rgba(24,24,31,0.9)" className="art-draw" />
      <path d={roundPath([T, R, B, Lp], r)} fill="rgba(9,9,12,0.9)" className="art-draw" />
      {/* the dotted edge along the foot, as in the reference */}
      <path d={roundPath([down(Lp), down(B), down(R)], r, false)} stroke={s} strokeDasharray="1 3" transform="translate(0 4)" />
      {mark && <path d={roundPath([[cx - m, cy], [cx, cy - m * 0.58], [cx + m, cy], [cx, cy + m * 0.58]], m * 0.3)} stroke={A} />}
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
          <path d={roundPath([[120, 22], [110, 42], [120, 42], [114, 60], [132, 36], [122, 36], [128, 22]], 2)} fill="none" stroke={A} strokeWidth={1.3} strokeLinejoin="round" className="art-float" />
        </>
      )}
    </svg>
  );
}

export type RoleKind = 'vaults' | 'private' | 'curator' | 'keeper';

/** Flat drawings lying on the floor, in the same isometric view as the boxes. */
const FLOOR = (cx: number, cy: number) => `matrix(0.866 0.5 -0.866 0.5 ${cx} ${cy})`;

/** A shape lying flat with a little thickness: its outline twice, one under the other. */
function Slab({ cx, cy, t = 7, children }: { cx: number; cy: number; t?: number; children: React.ReactNode }) {
  return (
    <g fill="#0b0b10" stroke={L} strokeWidth={1} strokeLinejoin="round" className="slab">
      <g transform={FLOOR(cx, cy + t)} stroke={F}>
        {children}
      </g>
      <g transform={FLOOR(cx, cy)}>{children}</g>
    </g>
  );
}

function gearPath(teeth: number, outer: number, inner: number) {
  const pts: Pt[] = [];
  for (let i = 0; i < teeth; i++) {
    const a0 = (i / teeth) * Math.PI * 2;
    const step = (Math.PI * 2) / teeth;
    const at = (r: number, a: number): Pt => [r * Math.cos(a), r * Math.sin(a)];
    pts.push(at(inner, a0), at(outer, a0 + step * 0.15), at(outer, a0 + step * 0.45), at(inner, a0 + step * 0.6));
  }
  return roundPath(pts, 2.5);
}

/** One object per Pro role, drawn in the same thin isometric lines. */
export function RoleArt({ role }: { role: RoleKind }) {
  return (
    <svg className="role-art" viewBox="45 10 150 124" role="img" aria-hidden>
      {role === 'vaults' && <Box cx={120} cy={56} a={44} h={50} mark />}
      {role === 'private' && (
        // a key, lying flat
        <Slab cx={120} cy={74}>
          <circle cx={-40} cy={0} r={22} />
          <path d={roundPath([[-18, -5], [52, -5], [52, 5], [46, 5], [46, 15], [39, 15], [39, 5], [33, 5], [33, 15], [26, 15], [26, 5], [-18, 5]], 2)} />
          <circle cx={-40} cy={0} r={7} stroke={A} />
        </Slab>
      )}
      {role === 'curator' && <Stack cx={120} cy={104} n={6} r={30} accent />}
      {role === 'keeper' && (
        // a gear, lying flat
        <Slab cx={120} cy={72} t={9}>
          <path d={gearPath(10, 40, 32)} />
          <circle cx={0} cy={0} r={11} stroke={A} />
        </Slab>
      )}
    </svg>
  );
}

/** "If you lend": a Vault with a round door. */
export function KnowVault() {
  // The door sits on the right face, which leans at the box's angle.
  return (
    <svg className="kicon" viewBox="0 0 240 240" aria-hidden>
      <Box cx={120} cy={84} a={66} h={74} />
      <g transform="translate(153 140) skewY(-30.1)" fill="none" stroke={L} strokeWidth={1}>
        <circle r={22} />
        <circle r={6} stroke={A} className="k-door" />
        <path d="M0 -6 V-14 M0 6 V14 M-6 0 H-14 M6 0 H14" className="k-door" stroke={A} />
      </g>
    </svg>
  );
}

/** "If you borrow": an hourglass, the time a loan has before it is due. */
export function KnowHourglass() {
  return (
    <svg className="kicon" viewBox="0 0 240 240" aria-hidden>
      <Coin cx={120} cy={200} r={54} t={9} />
      <g fill="none" stroke={L} strokeWidth={1} strokeLinejoin="round">
        <path d="M84 58 C 84 100, 116 108, 116 128 C 116 148, 84 156, 84 198 M156 58 C 156 100, 124 108, 124 128 C 124 148, 156 156, 156 198" />
        <path d="M76 52 V196 M164 52 V196" />
        <path d="M120 22 V44" stroke={F} />
      </g>
      <path d="M120 132 V188" fill="none" stroke={A} strokeWidth={1} strokeDasharray="2 5" className="k-sand" />
      <ellipse cx={120} cy={190} rx={22} ry={8} fill="none" stroke={A} strokeWidth={1} />
      <Coin cx={120} cy={44} r={54} t={9} />
    </svg>
  );
}

/** The closing call to action's drawing: a test wallet's coins going into a Vault. Kept quiet. */
export function CtaArt() {
  return (
    <svg className="cta-art" viewBox="0 0 480 190" role="img" aria-hidden>
      <path d={roundPath([[240, 36], [440, 106], [240, 176], [40, 106]], 24)} fill="none" stroke="rgba(241,241,245,0.16)" strokeDasharray="1 5" />
      <Stack cx={92} cy={126} n={5} r={16} />
      <Stack cx={136} cy={146} n={3} r={16} />
      <Stack cx={150} cy={104} n={2} r={14} />
      <Stack cx={186} cy={130} n={4} r={14} />
      <path d="M204 98 C 236 64, 270 56, 296 70" fill="none" stroke={F} strokeWidth={1} strokeDasharray="3 4" strokeLinecap="round" />
      <Box cx={324} cy={86} a={40} h={40} mark />
      <Box cx={394} cy={118} a={22} h={22} faint />
    </svg>
  );
}
