'use client';

import { useEffect, useRef } from 'react';

/**
 * The landing hero's picture, in two layers.
 *
 * Behind: a faint grid with small crosshair marks and a few specks drifting.
 *
 * Beside the headline, the product as an abstract drawing: three thin slabs
 * on a dotted floor are three rounds of different lengths. A straight line
 * runs over them, the fixed rate, with a post down to each round's end date.
 * Under it a dashed line keeps moving, the rate everyone else pays. Small
 * coins travel along the straight line. Point at it and a marker follows the
 * pointer along the rounds, showing the gap between the two lines there.
 *
 * Everything moves slowly. With reduced motion it draws one still frame.
 */

const INK = 'rgba(241,241,245,0.8)';
const DIM = 'rgba(241,241,245,0.3)';
const ACCENT = '167,151,255';
const PANEL = '#101015';
const BG = '#09090c';

/** The rounds: where each starts and ends along the floor, and its label. */
const ROUNDS = [
  { x0: 0, x1: 1.7, label: '7d', h: 0.3 },
  { x0: 2.1, x1: 4.9, label: '30d', h: 0.6 },
  { x0: 5.3, x1: 9.4, label: '60d', h: 0.9 },
];
const Y0 = 0.15;
const Y1 = 2.25;
const LINE_Y = 1.2;
const LINE_Z = 2.5;
const X_MIN = -0.7;
const X_MAX = 10.1;

/** Convex hull, for a slab's outline seen from above and the side. */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: [number, number][] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: [number, number][] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p[i]) <= 0) up.pop();
    up.push(p[i]);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

export function HeroScene() {
  const bgRef = useRef<HTMLCanvasElement>(null);
  const objRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bg = bgRef.current;
    const obj = objRef.current;
    if (!bg || !obj) return;
    const bctx = bg.getContext('2d');
    const octx = obj.getContext('2d');
    if (!bctx || !octx) return;

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dpr = 1;
    let bw = 0;
    let bh = 0;
    let ow = 0;
    let oh = 0;

    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const br = bg.getBoundingClientRect();
      bw = br.width;
      bh = br.height;
      bg.width = Math.round(bw * dpr);
      bg.height = Math.round(bh * dpr);
      const or = obj.getBoundingClientRect();
      ow = or.width;
      oh = or.height;
      obj.width = Math.round(ow * dpr);
      obj.height = Math.round(oh * dpr);
      if (still) requestAnimationFrame(frame);
    };

    // The pointer over the drawing, in its own pixels; null when away.
    const ptr = { x: 0, y: 0, in: false };
    const look = { x: 0, y: 0 };
    let cursorX = 4.7;
    let cursorA = 0;

    const specks = Array.from({ length: 22 }, (_, i) => ({
      x: Math.sin(i * 91.7) * 0.5 + 0.5,
      y: Math.cos(i * 37.3) * 0.5 + 0.5,
      s: 0.7 + ((i * 13) % 7) / 8,
      v: 0.003 + ((i * 7) % 5) * 0.0012,
      p: i * 1.7,
    }));

    const onMove = (e: PointerEvent) => {
      const r = obj.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.in = ptr.x > -40 && ptr.x < r.width + 40 && ptr.y > -40 && ptr.y < r.height + 40;
      look.x = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2)));
      look.y = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2)));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    const ro = new ResizeObserver(size);
    ro.observe(bg);
    ro.observe(obj);

    let visible = true;
    let running = false;
    let raf = 0;
    const start = () => {
      if (running || still) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) start();
    });
    io.observe(bg);

    const drawBg = (t: number) => {
      const c = bctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, bw, bh);
      const step = 72;
      const ox = (bw / 2) % step;
      c.strokeStyle = 'rgba(241,241,245,0.03)';
      c.lineWidth = 1;
      c.beginPath();
      for (let x = ox; x < bw; x += step) {
        c.moveTo(Math.round(x) + 0.5, 0);
        c.lineTo(Math.round(x) + 0.5, bh);
      }
      for (let y = 24; y < bh; y += step) {
        c.moveTo(0, Math.round(y) + 0.5);
        c.lineTo(bw, Math.round(y) + 0.5);
      }
      c.stroke();
      c.strokeStyle = 'rgba(241,241,245,0.16)';
      c.beginPath();
      let i = 0;
      for (let x = ox; x < bw; x += step) {
        for (let y = 24; y < bh; y += step) {
          i++;
          if ((i * 7919) % 11 !== 0) continue;
          c.moveTo(x - 4, y + 0.5);
          c.lineTo(x + 5, y + 0.5);
          c.moveTo(x + 0.5, y - 4);
          c.lineTo(x + 0.5, y + 5);
        }
      }
      c.stroke();
      for (const s of specks) {
        const x = ((s.x + t * s.v * 0.02) % 1) * bw;
        const y = s.y * bh + Math.sin(t * 0.0003 + s.p) * 16;
        c.fillStyle = `rgba(241,241,245,${0.12 + 0.08 * Math.sin(t * 0.0006 + s.p)})`;
        c.fillRect(x, y, s.s, s.s);
      }
    };

    const drawObj = (t: number) => {
      const c = octx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, ow, oh);
      const S = ow / 11;
      const cx = ow / 2;
      const cy = oh / 2 + S * 0.55;

      // A little parallax: nearer things follow the pointer a touch more.
      const lx = (still ? 0 : look.x) * S * 0.18;
      const ly = (still ? 0 : look.y) * S * 0.12;
      const iso = (X: number, Y: number, Z: number, depth = 1): [number, number] => {
        const x = X - 4.7;
        const y = Y - 1.2;
        return [cx + (x * 0.96 - y * 0.55) * S + lx * depth, cy + (x * 0.24 + y * 0.42) * S - Z * S + ly * depth];
      };
      const path = (pts: [number, number][], close = true) => {
        c.beginPath();
        pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
        if (close) c.closePath();
      };

      /** A rounded rectangle on the floor plane, as points. */
      const rr = (x0: number, x1: number, y0: number, y1: number, z: number, r: number, depth: number) => {
        const pts: [number, number][] = [];
        const corners: [number, number, number][] = [
          [x1 - r, y1 - r, 0],
          [x0 + r, y1 - r, Math.PI / 2],
          [x0 + r, y0 + r, Math.PI],
          [x1 - r, y0 + r, (3 * Math.PI) / 2],
        ];
        for (const [ccx, ccy, a0] of corners) {
          for (let k = 0; k <= 6; k++) {
            const a = a0 + (k / 6) * (Math.PI / 2);
            pts.push(iso(ccx + r * Math.cos(a), ccy + r * Math.sin(a), z, depth));
          }
        }
        return pts;
      };

      // The floor.
      c.lineWidth = 1;
      c.setLineDash([1, 5]);
      c.strokeStyle = 'rgba(241,241,245,0.28)';
      path(rr(X_MIN, X_MAX, -0.7, 3.1, 0, 0.5, 0.4));
      c.stroke();
      c.setLineDash([]);

      // The rounds, back to front.
      for (const r of ROUNDS) {
        const top = rr(r.x0, r.x1, Y0, Y1, r.h, 0.22, 0.7);
        const bottom = rr(r.x0, r.x1, Y0, Y1, 0, 0.22, 0.7);
        // The slab: its outline all round, then its top face over it.
        const outline = hull([...top, ...bottom]);
        c.fillStyle = BG;
        path(outline);
        c.fill();
        c.strokeStyle = DIM;
        c.stroke();
        c.fillStyle = PANEL;
        path(top);
        c.fill();
        c.strokeStyle = INK;
        c.stroke();
        // The round's end: a post up to the fixed line, a dot where they meet.
        const [px, py] = iso(r.x1 - 0.25, LINE_Y, r.h, 0.7);
        const [qx, qy] = iso(r.x1 - 0.25, LINE_Y, LINE_Z, 1);
        c.setLineDash([2, 4]);
        c.strokeStyle = 'rgba(241,241,245,0.35)';
        c.beginPath();
        c.moveTo(px, py);
        c.lineTo(qx, qy);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = 'rgba(241,241,245,0.4)';
        c.font = '500 11px ui-monospace, SFMono-Regular, Menlo, monospace';
        c.textAlign = 'center';
        const [lx2, ly2] = iso((r.x0 + r.x1) / 2, Y1 + 0.55, 0, 0.5);
        c.fillText(r.label, lx2, ly2 + 4);
      }

      // The rate everyone else pays: always moving.
      const moving = (X: number) => LINE_Z - 0.75 + 0.5 * Math.sin(X * 1.05 + t * 0.00055) + 0.18 * Math.sin(X * 2.4 - t * 0.0008);
      c.setLineDash([3, 4]);
      c.strokeStyle = 'rgba(241,241,245,0.45)';
      c.beginPath();
      for (let k = 0; k <= 120; k++) {
        const X = X_MIN + (k / 120) * (X_MAX - X_MIN);
        const [x, y] = iso(X, LINE_Y, moving(X), 1);
        if (k) c.lineTo(x, y);
        else c.moveTo(x, y);
      }
      c.stroke();
      c.setLineDash([]);

      // The fixed rate: one straight line.
      const [ax, ay] = iso(X_MIN, LINE_Y, LINE_Z, 1);
      const [bx, by] = iso(X_MAX, LINE_Y, LINE_Z, 1);
      c.strokeStyle = `rgba(${ACCENT},0.95)`;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(ax, ay);
      c.lineTo(bx, by);
      c.stroke();
      c.lineWidth = 1;
      for (const r of ROUNDS) {
        const [qx, qy] = iso(r.x1 - 0.25, LINE_Y, LINE_Z, 1);
        c.fillStyle = BG;
        c.strokeStyle = `rgba(${ACCENT},0.95)`;
        c.beginPath();
        c.arc(qx, qy, 3.2, 0, Math.PI * 2);
        c.fill();
        c.stroke();
      }

      // Coins riding the fixed line.
      for (let k = 0; k < 3; k++) {
        const p = ((t / 16000 + k / 3) % 1 + 1) % 1;
        const X = X_MIN + 0.3 + p * (X_MAX - X_MIN - 0.6);
        const [x, y] = iso(X, LINE_Y, LINE_Z, 1);
        const fade = Math.min(1, p * 8, (1 - p) * 8);
        c.globalAlpha = fade;
        c.fillStyle = BG;
        c.strokeStyle = INK;
        c.beginPath();
        c.ellipse(x, y - 6, 8, 4.6, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.strokeStyle = `rgba(${ACCENT},0.9)`;
        c.beginPath();
        c.ellipse(x, y - 6, 4.6, 2.5, 0, 0, Math.PI * 2);
        c.stroke();
        c.globalAlpha = 1;
      }

      // The marker that follows the pointer along the rounds.
      const want = ptr.in && !still;
      cursorA += ((want ? 1 : 0) - cursorA) * 0.08;
      if (want) {
        // Screen x back to a point along the line.
        const [x0] = iso(0, LINE_Y, LINE_Z, 1);
        const [x1] = iso(1, LINE_Y, LINE_Z, 1);
        const X = (ptr.x - x0) / (x1 - x0);
        cursorX += (Math.max(X_MIN + 0.3, Math.min(X_MAX - 0.3, X)) - cursorX) * 0.12;
      }
      if (cursorA > 0.01) {
        const [fx, fy] = iso(cursorX, LINE_Y, LINE_Z, 1);
        const [mx, my] = iso(cursorX, LINE_Y, moving(cursorX), 1);
        const [gx, gy] = iso(cursorX, LINE_Y, 0, 0.4);
        c.globalAlpha = cursorA;
        c.strokeStyle = 'rgba(241,241,245,0.22)';
        c.setLineDash([2, 3]);
        c.beginPath();
        c.moveTo(gx, gy);
        c.lineTo(fx, fy - S * 0.9);
        c.stroke();
        c.setLineDash([]);
        c.strokeStyle = `rgba(${ACCENT},0.9)`;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(fx, fy);
        c.lineTo(mx, my);
        c.stroke();
        c.lineWidth = 1;
        for (const [x, y, a] of [
          [fx, fy, true],
          [mx, my, false],
        ] as [number, number, boolean][]) {
          c.fillStyle = a ? `rgb(${ACCENT})` : BG;
          c.strokeStyle = a ? `rgb(${ACCENT})` : INK;
          c.beginPath();
          c.arc(x, y, 3.6, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
        c.globalAlpha = 1;
      }
    };

    function frame(t: number) {
      drawBg(t);
      drawObj(t);
      if (!still && visible) raf = requestAnimationFrame(frame);
      else running = false;
    }
    size();
    if (still) requestAnimationFrame(frame);
    else start();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  return (
    <>
      <canvas ref={bgRef} className="hero-bg" aria-hidden />
      <div className="hero-pic" aria-hidden>
        <canvas ref={objRef} className="hero-obj" />
      </div>
    </>
  );
}
