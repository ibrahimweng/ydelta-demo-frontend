const CARDS = [
  {
    kind: 'borrow' as const,
    title: 'If you borrow',
    text: 'Repay by the due date. After one extra day, what you put up is sold to repay the loan. It’s also sold if its value falls too far.',
  },
  {
    kind: 'lend' as const,
    title: 'If you lend',
    text: 'Your money is out on loans until they’re repaid. Ask for it back any time, and you’ll see the latest date you’ll get it.',
  },
];

/**
 * After Inception Labs: two big cards, each with one thing drawn in fine
 * lines (an hourglass for borrowing, a Vault for lending). They rest still.
 * Point at one (or focus it) and it takes on its colour, its lines start to
 * move softly, and its rule appears. On touch screens the rule is shown.
 */
export function KnowCards() {
  return (
    <div className="kcards">
      {CARDS.map((c) => (
        <article key={c.kind} className={`kcard kcard-${c.kind}`} tabIndex={0} aria-label={`${c.title}. ${c.text}`}>
          <h3>{c.title}</h3>
          <div className="kcard-art">{c.kind === 'lend' ? <VaultIcon /> : <HourglassIcon />}</div>
          <p className="kcard-text">{c.text}</p>
          <span className="kcard-plus" aria-hidden>
            +
          </span>
        </article>
      ))}
    </div>
  );
}

type P = [number, number];
const line = (a: P, b: P) => `M${a[0].toFixed(1)} ${a[1].toFixed(1)}L${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
const mix = (a: P, b: P, s: number): P => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
const poly = (pts: P[]) => `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}Z`;

/** A Vault: an upright box drawn in fine lines, with a round door on its face. */
function VaultIcon() {
  const T: P = [150, 52];
  const R: P = [246, 108];
  const B: P = [150, 164];
  const L: P = [54, 108];
  const h = 108;
  const L2: P = [L[0], L[1] + h];
  const B2: P = [B[0], B[1] + h];
  const R2: P = [R[0], R[1] + h];

  const top: string[] = [];
  for (let s = 0.12; s < 0.95; s += 0.1) top.push(line(mix(T, R, s), mix(L, B, s)));
  const left: string[] = [];
  for (let d = 12; d < h; d += 12) left.push(line([L[0], L[1] + d], [B[0], B[1] + d]));

  // The door, on the right face: B + u*(R-B) + v*(down h).
  const at = (u: number, v: number): P => [B[0] + u * (R[0] - B[0]), B[1] + u * (R[1] - B[1]) + v * h];
  const ring = (r: number) => {
    const pts: P[] = [];
    for (let k = 0; k <= 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      pts.push(at(0.5 + r * Math.cos(a), 0.5 + r * Math.sin(a)));
    }
    return `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('L')}`;
  };
  const spokes: string[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    spokes.push(line(at(0.5 + 0.1 * Math.cos(a), 0.5 + 0.1 * Math.sin(a)), at(0.5 + 0.22 * Math.cos(a), 0.5 + 0.22 * Math.sin(a))));
  }

  return (
    <svg className="kicon" viewBox="0 0 300 300" aria-hidden>
      <path d={`M${L2[0]} ${L2[1] + 10}L${B2[0]} ${B2[1] + 10}L${R2[0]} ${R2[1] + 10}`} className="k-faint" strokeDasharray="1 5" />
      <path d={poly([T, R, B, L])} className="k-face" />
      <path d={poly([L, B, B2, L2])} className="k-face" />
      <path d={poly([B, R, R2, B2])} className="k-face" />
      <path d={top.join('')} className="k-hatch" />
      <path d={left.join('')} className="k-hatch" />
      <path d={ring(0.36)} className="k-ring" />
      <path d={ring(0.29)} className="k-ring k-tone k-flow" />
      <path d={ring(0.1)} className="k-ring k-tone" />
      <path d={spokes.join('')} className="k-ring k-tone k-spin" />
    </svg>
  );
}

/** An hourglass in fine lines: the time a loan has before it's due. */
function HourglassIcon() {
  // Half-width of the glass at height y.
  const w = (y: number) => {
    const d = Math.abs(y - 156) / 98;
    return 7 + 47 * Math.pow(Math.min(1, d), 0.7);
  };
  const contour = (y: number) => {
    const r = w(y);
    return `M${150 - r} ${y}A${r} ${r * 0.22} 0 0 0 ${150 + r} ${y}`;
  };
  const rings: string[] = [];
  for (let y = 72; y <= 244; y += 12) if (Math.abs(y - 156) > 10) rings.push(contour(y));
  const sandTop: string[] = [];
  for (let y = 112; y <= 146; y += 6) sandTop.push(contour(y));
  const sandBottom: string[] = [];
  for (let y = 206; y <= 248; y += 6) sandBottom.push(contour(y));
  const side = (dir: 1 | -1) => {
    const pts: string[] = [];
    for (let y = 58; y <= 254; y += 4) pts.push(`${(150 + dir * w(y)).toFixed(1)} ${y}`);
    return `M${pts.join('L')}`;
  };

  return (
    <svg className="kicon" viewBox="0 0 300 300" aria-hidden>
      <ellipse cx={150} cy={50} rx={84} ry={17} className="k-face" />
      <ellipse cx={150} cy={42} rx={84} ry={17} className="k-face" />
      <ellipse cx={150} cy={262} rx={84} ry={17} className="k-face" />
      <ellipse cx={150} cy={270} rx={84} ry={17} className="k-face" />
      <path d="M78 50V262M222 50V262" className="k-line" />
      <path d={side(-1) + side(1)} className="k-line" />
      <path d={rings.join('')} className="k-hatch k-flow" />
      <path d={sandTop.join('')} className="k-ring k-tone" />
      <path d={sandBottom.join('')} className="k-ring k-tone" />
      <path d="M150 160V244" className="k-ring k-tone k-stream" />
    </svg>
  );
}
