'use client';

import { useEffect, useRef } from 'react';

/**
 * The landing hero's moving picture, in two layers:
 *
 * - Behind everything, a faint grid with small crosshair marks (after Project
 *   0's site). Near the pointer the grid lights up softly, and moving the
 *   pointer sends out slow rings. A few tiny specks drift across it.
 * - Beside the headline, a large Vault drawn in thin lines: a rounded cube
 *   that turns slowly toward the pointer, the yDelta mark on its face looking
 *   where the pointer is, and small coins drifting round it on thin orbits.
 *
 * Everything moves slowly and eases, so it never pulls the eye from the words.
 * With reduced motion it draws one still frame.
 */

type V3 = [number, number, number];

const INK = 'rgba(241,241,245,0.82)';
const ACCENT = '167,151,255';

interface Face {
  c: V3;
  u: V3;
  v: V3;
  n: V3;
}

const FACES: Face[] = [
  { c: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] },
  { c: [0, 0, -1], u: [-1, 0, 0], v: [0, 1, 0], n: [0, 0, -1] },
  { c: [1, 0, 0], u: [0, 0, -1], v: [0, 1, 0], n: [1, 0, 0] },
  { c: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0], n: [-1, 0, 0] },
  { c: [0, 1, 0], u: [1, 0, 0], v: [0, 0, -1], n: [0, 1, 0] },
  { c: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1], n: [0, -1, 0] },
];

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

function rotate([x, y, z]: V3, yaw: number, pitch: number): V3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  return [x1, y * cp - z1 * sp, y * sp + z1 * cp];
}

/** A point on a face, from face coordinates (a, b) in -1..1, puffed out a little in the middle. */
function onFace(f: Face, a: number, b: number, puff: number): V3 {
  const p = add(add(f.c, f.u, a), f.v, b);
  return add(p, f.n, puff * (1 - a * a) * (1 - b * b));
}

/** The outline of a face as a rounded square, in face coordinates. */
function roundedSquare(r: number, steps = 6): [number, number][] {
  const out: [number, number][] = [];
  const corners: [number, number, number][] = [
    [1 - r, 1 - r, 0],
    [-(1 - r), 1 - r, Math.PI / 2],
    [-(1 - r), -(1 - r), Math.PI],
    [1 - r, -(1 - r), (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (i / steps) * (Math.PI / 2);
      out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return out;
}

const OUTLINE = roundedSquare(0.34);

/** Convex hull, so the cube's outline is one smooth line with no inside edges. */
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
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

/** The yDelta mark, a rounded triangle, in face coordinates. */
const MARK: [number, number][] = [
  [0, 0.5],
  [-0.46, -0.32],
  [0.46, -0.32],
];

function along(points: [number, number][], n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    for (let k = 0; k < n; k++) out.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
  }
  return out;
}

const MARK_DOTS = along(MARK, 5);

/** Hatching inside the mark: lines a - b = c, cut to the triangle. */
function hatch(): [number, number][][] {
  const lines: [number, number][][] = [];
  for (let c = -0.9; c <= 0.9; c += 0.085) {
    const hits: [number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const [ax, ay] = MARK[i];
      const [bx, by] = MARK[(i + 1) % 3];
      // a + t(b - a) on the line x - y = c
      const den = bx - ax - (by - ay);
      if (Math.abs(den) < 1e-9) continue;
      const t = (c - (ax - ay)) / den;
      if (t >= 0 && t <= 1) hits.push([ax + t * (bx - ax), ay + t * (by - ay)]);
    }
    if (hits.length >= 2) lines.push([hits[0], hits[1]]);
  }
  return lines;
}

const HATCH = hatch();

interface Ring {
  x: number;
  y: number;
  born: number;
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
    let dpr = Math.min(2, window.devicePixelRatio || 1);
    let bw = 0;
    let bh = 0;
    let ow = 0;

    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const br = bg.getBoundingClientRect();
      bw = br.width;
      bh = br.height;
      bg.width = Math.round(bw * dpr);
      bg.height = Math.round(bh * dpr);
      const or = obj.getBoundingClientRect();
      ow = or.width;
      obj.width = Math.round(ow * dpr);
      obj.height = Math.round(ow * dpr);
    };
    size();

    // The pointer, in the background's own coordinates. Starts off to the side so nothing is lit.
    const ptr = { x: -9999, y: -9999, seen: false };
    const glow = { x: bw * 0.7, y: bh * 0.45 };
    const look = { x: 0, y: 0 };
    const turn = { yaw: -0.4, pitch: 0.42 };
    const rings: Ring[] = [];
    let lastRing = { x: -9999, y: -9999 };

    // Specks drifting slowly across the grid.
    const specks = Array.from({ length: 26 }, (_, i) => ({
      x: (Math.sin(i * 91.7) * 0.5 + 0.5) * 1,
      y: (Math.cos(i * 37.3) * 0.5 + 0.5) * 1,
      s: 0.6 + ((i * 13) % 7) / 7,
      v: 0.004 + ((i * 7) % 5) * 0.0016,
      p: i * 1.7,
    }));

    const onMove = (e: PointerEvent) => {
      const r = bg.getBoundingClientRect();
      ptr.x = e.clientX - r.left;
      ptr.y = e.clientY - r.top;
      ptr.seen = ptr.y >= 0 && ptr.y <= r.height;
      if (ptr.seen && Math.hypot(ptr.x - lastRing.x, ptr.y - lastRing.y) > 150 && rings.length < 5) {
        rings.push({ x: ptr.x, y: ptr.y, born: performance.now() });
        lastRing = { x: ptr.x, y: ptr.y };
      }
    };
    const onDown = (e: PointerEvent) => {
      const r = bg.getBoundingClientRect();
      const y = e.clientY - r.top;
      if (y < 0 || y > r.height) return;
      rings.push({ x: e.clientX - r.left, y, born: performance.now() });
      if (rings.length > 6) rings.shift();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });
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

      const grid = (style: string | CanvasGradient) => {
        c.strokeStyle = style;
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
      };
      grid('rgba(241,241,245,0.03)');

      // Small crosshairs at some crossings, as on Project 0's site.
      c.strokeStyle = 'rgba(241,241,245,0.14)';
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

      // The grid lights up softly round the pointer.
      glow.x += ((ptr.seen ? ptr.x : bw * 0.72) - glow.x) * 0.06;
      glow.y += ((ptr.seen ? ptr.y : bh * 0.42) - glow.y) * 0.06;
      const g = c.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 260);
      g.addColorStop(0, `rgba(${ACCENT},0.22)`);
      g.addColorStop(1, `rgba(${ACCENT},0)`);
      grid(g);
      const wash = c.createRadialGradient(glow.x, glow.y, 0, glow.x, glow.y, 360);
      wash.addColorStop(0, `rgba(${ACCENT},0.05)`);
      wash.addColorStop(1, `rgba(${ACCENT},0)`);
      c.fillStyle = wash;
      c.fillRect(0, 0, bw, bh);

      // Slow rings where the pointer passes.
      const now = performance.now();
      for (let k = rings.length - 1; k >= 0; k--) {
        const r = rings[k];
        const p = (now - r.born) / 3200;
        if (p >= 1) {
          rings.splice(k, 1);
          continue;
        }
        const e = 1 - Math.pow(1 - p, 3);
        c.strokeStyle = `rgba(${ACCENT},${0.13 * (1 - p)})`;
        c.beginPath();
        c.arc(r.x, r.y, 10 + e * 190, 0, Math.PI * 2);
        c.stroke();
      }

      // Specks drifting.
      for (const s of specks) {
        const x = ((s.x + t * s.v * 0.02) % 1) * bw;
        const y = s.y * bh + Math.sin(t * 0.0003 + s.p) * 18;
        c.fillStyle = `rgba(241,241,245,${0.14 + 0.1 * Math.sin(t * 0.0006 + s.p)})`;
        c.fillRect(x, y, s.s, s.s);
      }
    };

    const drawObj = (t: number) => {
      const c = octx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, ow, ow);
      const S = ow * 0.235;
      const cx = ow / 2;
      const cy = ow / 2 + ow * 0.02;

      // Where the pointer is, from -1 to 1, relative to the object.
      const or = obj.getBoundingClientRect();
      const br = bg.getBoundingClientRect();
      const tx = ptr.seen ? Math.max(-1, Math.min(1, (ptr.x + br.left - (or.left + or.width / 2)) / (or.width * 0.9))) : Math.sin(t * 0.00022) * 0.35;
      const ty = ptr.seen ? Math.max(-1, Math.min(1, (ptr.y + br.top - (or.top + or.height / 2)) / (or.height * 0.9))) : Math.cos(t * 0.00017) * 0.25;
      look.x += (tx - look.x) * 0.04;
      look.y += (ty - look.y) * 0.04;
      turn.yaw += (-0.4 + look.x * 0.4 - turn.yaw) * 0.05;
      turn.pitch += (0.42 + look.y * 0.3 - turn.pitch) * 0.05;
      const breathe = Math.sin(t * 0.0005) * 0.015;

      const P = (p: V3): [number, number, number] => {
        const r = rotate(p, turn.yaw, turn.pitch);
        const k = 16 / (16 - r[2]);
        return [cx + r[0] * k * S, cy - r[1] * k * S - breathe * S, r[2]];
      };

      // Orbits, tilted, turning with the Vault a little.
      const orbits = [
        { R: 2.05, tilt: 0.32, roll: -0.18, speed: 1 / 52000, n: 3, coin: true },
        { R: 2.55, tilt: -0.22, roll: 0.26, speed: -1 / 70000, n: 4, coin: false },
      ];
      const orbitPoint = (o: (typeof orbits)[number], a: number): V3 => {
        let p: V3 = [o.R * Math.cos(a), 0, o.R * Math.sin(a)];
        p = [p[0], p[1] * Math.cos(o.tilt) - p[2] * Math.sin(o.tilt), p[1] * Math.sin(o.tilt) + p[2] * Math.cos(o.tilt)];
        p = [p[0] * Math.cos(o.roll) - p[1] * Math.sin(o.roll), p[0] * Math.sin(o.roll) + p[1] * Math.cos(o.roll), p[2]];
        return p;
      };
      const movers: { x: number; y: number; z: number; coin: boolean }[] = [];
      for (const o of orbits) {
        c.strokeStyle = 'rgba(241,241,245,0.1)';
        c.setLineDash([2, 5]);
        c.beginPath();
        for (let k = 0; k <= 96; k++) {
          const [x, y] = P(orbitPoint(o, (k / 96) * Math.PI * 2));
          if (k === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
        c.setLineDash([]);
        for (let k = 0; k < o.n; k++) {
          const a = t * o.speed * Math.PI * 2 + (k / o.n) * Math.PI * 2;
          const [x, y, z] = P(orbitPoint(o, a));
          movers.push({ x, y, z, coin: o.coin });
        }
      }
      const drawMover = (m: (typeof movers)[number]) => {
        const fade = 0.35 + 0.55 * Math.max(0, Math.min(1, (m.z + 2.5) / 5));
        c.fillStyle = '#09090c';
        if (m.coin) {
          c.strokeStyle = `rgba(${ACCENT},${fade})`;
          c.beginPath();
          c.ellipse(m.x, m.y, 7, 4, 0, 0, Math.PI * 2);
          c.fill();
          c.stroke();
          c.beginPath();
          c.ellipse(m.x, m.y, 4, 2.2, 0, 0, Math.PI * 2);
          c.stroke();
        } else {
          c.strokeStyle = `rgba(241,241,245,${fade * 0.7})`;
          c.beginPath();
          c.rect(m.x - 3, m.y - 3, 6, 6);
          c.fill();
          c.stroke();
        }
      };
      for (const m of movers) if (m.z < 0) drawMover(m);

      // The Vault: one smooth outline, filled, so nothing behind shows through.
      const pts: [number, number][] = [];
      for (const f of FACES) for (const [a, b] of OUTLINE) {
        const [x, y] = P(onFace(f, a, b, 0));
        pts.push([x, y]);
      }
      const h = hull(pts);
      c.beginPath();
      h.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.closePath();
      const fill = c.createLinearGradient(cx, cy - S * 1.6, cx, cy + S * 1.6);
      fill.addColorStop(0, '#111117');
      fill.addColorStop(1, '#09090c');
      c.fillStyle = fill;
      c.fill();
      c.strokeStyle = INK;
      c.lineWidth = 1.1;
      c.stroke();

      // Faces turned toward us: their middle lines, dashed, bowing out like the reference.
      const facing = FACES.map((f) => ({ f, z: rotate(f.n, turn.yaw, turn.pitch)[2] })).filter((x) => x.z > 0.04);
      c.lineWidth = 1;
      c.setLineDash([3, 4]);
      for (const { f, z } of facing) {
        c.strokeStyle = `rgba(241,241,245,${0.12 + 0.28 * z})`;
        for (const dir of [0, 1]) {
          c.beginPath();
          for (let k = 0; k <= 24; k++) {
            const s = -0.92 + (k / 24) * 1.84;
            const [x, y] = P(onFace(f, dir ? 0 : s, dir ? s : 0, 0.16));
            if (k === 0) c.moveTo(x, y);
            else c.lineTo(x, y);
          }
          c.stroke();
        }
      }
      c.setLineDash([]);

      // The mark on the front face, looking toward the pointer.
      const front = FACES[0];
      const fz = rotate(front.n, turn.yaw, turn.pitch)[2];
      if (fz > 0.05) {
        const dx = look.x * 0.16;
        const dy = -look.y * 0.12;
        const at = (a: number, b: number) => P(onFace(front, a * 0.62 + dx, b * 0.62 + dy, 0.16));
        c.strokeStyle = `rgba(${ACCENT},${0.35 + 0.45 * fz})`;
        c.beginPath();
        for (const [p, q] of HATCH) {
          const [x1, y1] = at(p[0], p[1]);
          const [x2, y2] = at(q[0], q[1]);
          c.moveTo(x1, y1);
          c.lineTo(x2, y2);
        }
        c.stroke();
        c.strokeStyle = `rgba(241,241,245,${0.5 + 0.4 * fz})`;
        c.beginPath();
        MARK.forEach(([a, b], k) => {
          const [x, y] = at(a, b);
          if (k) c.lineTo(x, y);
          else c.moveTo(x, y);
        });
        c.closePath();
        c.stroke();
        c.fillStyle = '#0c0c11';
        for (const [a, b] of MARK_DOTS) {
          const [x, y] = at(a, b);
          c.beginPath();
          c.arc(x, y, 2.2, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }

      for (const m of movers) if (m.z >= 0) drawMover(m);
    };

    function frame(t: number) {
      drawBg(t);
      drawObj(t);
      if (!still && visible) raf = requestAnimationFrame(frame);
      else running = false;
    }
    if (still) requestAnimationFrame(frame);
    else start();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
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
