'use client';

import { useEffect, useRef } from 'react';

/**
 * A slow, quiet "space" behind a section, after Project 0's site: wide
 * orbits centred on one element (the anchor), running past both edges of
 * the page, with small shapes drifting along them, and a couple of soft
 * curves crossing from edge to edge. Optionally a faint grid with small
 * crosshairs. It sits under the words and stays faint, so it never gets in
 * the way of reading. It follows the pointer by a few pixels. With reduced
 * motion it draws one still frame.
 */
export function SpaceBg({ anchor, grid }: { anchor: string; grid?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const host = cv?.parentElement;
    if (!cv || !host) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let dpr = 1;
    let w = 0;
    let h = 0;
    const size = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      const r = cv.getBoundingClientRect();
      w = r.width;
      h = r.height;
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      if (still) requestAnimationFrame(frame);
    };

    const look = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      look.tx = (e.clientX / window.innerWidth - 0.5) * 2;
      look.ty = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // The orbits, as shares of the width; each carries a few small shapes.
    const ORBITS = [
      { rx: 0.26, ry: 0.36, rot: -0.06, dash: [], alpha: 0.09, speed: 1 / 70000, shapes: ['coin', 'dot'] },
      { rx: 0.4, ry: 0.5, rot: 0.04, dash: [2, 6], alpha: 0.08, speed: -1 / 95000, shapes: ['square', 'dot', 'coin'] },
      { rx: 0.58, ry: 0.62, rot: -0.03, dash: [], alpha: 0.06, speed: 1 / 130000, shapes: ['dot', 'square'] },
      { rx: 0.8, ry: 0.8, rot: 0.07, dash: [1, 7], alpha: 0.06, speed: -1 / 170000, shapes: ['coin', 'dot', 'square', 'dot'] },
    ];

    const specks = Array.from({ length: 18 }, (_, i) => ({
      x: Math.sin(i * 91.7) * 0.5 + 0.5,
      y: Math.cos(i * 37.3) * 0.5 + 0.5,
      s: 0.7 + ((i * 13) % 7) / 8,
      v: 0.003 + ((i * 7) % 5) * 0.0012,
      p: i * 1.7,
    }));

    const draw = (t: number) => {
      const c = ctx;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, w, h);
      look.x += (look.tx - look.x) * 0.03;
      look.y += (look.ty - look.y) * 0.03;

      if (grid) {
        // Squares sized so a whole number fit between the page's two guide
        // lines (the edges of .landing): both lines fall on grid lines.
        let step = 72;
        let ox = (w / 2) % step;
        const page = document.querySelector('.landing');
        if (page) {
          const pr = page.getBoundingClientRect();
          const cr0 = cv.getBoundingClientRect();
          const left = pr.left - cr0.left;
          const n = Math.max(1, Math.round(pr.width / 72));
          step = pr.width / n;
          ox = ((left % step) + step) % step;
        }
        c.strokeStyle = 'rgba(241,241,245,0.028)';
        c.lineWidth = 1;
        c.beginPath();
        for (let x = ox; x < w; x += step) {
          c.moveTo(Math.round(x) + 0.5, 0);
          c.lineTo(Math.round(x) + 0.5, h);
        }
        for (let y = 24; y < h; y += step) {
          c.moveTo(0, Math.round(y) + 0.5);
          c.lineTo(w, Math.round(y) + 0.5);
        }
        c.stroke();
        c.strokeStyle = 'rgba(241,241,245,0.14)';
        c.beginPath();
        let i = 0;
        for (let x = ox; x < w; x += step) {
          for (let y = 24; y < h; y += step) {
            i++;
            if ((i * 7919) % 11 !== 0) continue;
            c.moveTo(x - 4, y + 0.5);
            c.lineTo(x + 5, y + 0.5);
            c.moveTo(x + 0.5, y - 4);
            c.lineTo(x + 0.5, y + 5);
          }
        }
        c.stroke();
      }

      // Centre the orbits on the anchor.
      const a = host.querySelector(anchor);
      const cr = cv.getBoundingClientRect();
      let cx = w / 2;
      let cy = h * 0.62;
      if (a) {
        const ar = a.getBoundingClientRect();
        cx = ar.left + ar.width / 2 - cr.left;
        cy = ar.top + ar.height / 2 - cr.top;
      }
      cx += look.x * 10;
      cy += look.y * 6;
      const W = Math.max(w, 900);

      // Two soft curves crossing the whole width.
      c.lineWidth = 1;
      for (let k = 0; k < 2; k++) {
        c.strokeStyle = `rgba(241,241,245,${k ? 0.05 : 0.07})`;
        c.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const u = x / w;
          const y = cy + (k ? -1 : 1) * (h * 0.08 + Math.sin(u * Math.PI * 2 + t * 0.00012 * (k ? -1 : 1) + k) * h * 0.06) + (u - 0.5) * (k ? 40 : -40);
          if (x === 0) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.stroke();
      }

      // The orbits, and what rides on them.
      for (const o of ORBITS) {
        const rx = o.rx * W;
        const ry = o.ry * Math.min(h, W * 0.7) * 0.5;
        c.strokeStyle = `rgba(241,241,245,${o.alpha})`;
        c.setLineDash(o.dash);
        c.beginPath();
        c.ellipse(cx, cy, rx, ry, o.rot, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        o.shapes.forEach((shape, k) => {
          const ang = t * o.speed * Math.PI * 2 + (k / o.shapes.length) * Math.PI * 2 + o.rx * 9;
          const ex = rx * Math.cos(ang);
          const ey = ry * Math.sin(ang);
          const x = cx + ex * Math.cos(o.rot) - ey * Math.sin(o.rot);
          const y = cy + ex * Math.sin(o.rot) + ey * Math.cos(o.rot);
          // Nearer (lower) on the orbit reads a little brighter.
          const near = 0.45 + 0.55 * ((Math.sin(ang) + 1) / 2);
          c.fillStyle = '#100f0f';
          if (shape === 'coin') {
            c.strokeStyle = `rgba(167,151,255,${0.75 * near})`;
            c.beginPath();
            c.ellipse(x, y, 6.5, 3.8, 0, 0, Math.PI * 2);
            c.fill();
            c.stroke();
          } else if (shape === 'square') {
            c.strokeStyle = `rgba(241,241,245,${0.5 * near})`;
            c.beginPath();
            c.rect(x - 3, y - 3, 6, 6);
            c.fill();
            c.stroke();
          } else {
            c.fillStyle = `rgba(241,241,245,${0.55 * near})`;
            c.beginPath();
            c.arc(x, y, 1.8, 0, Math.PI * 2);
            c.fill();
          }
        });
      }

      for (const s of specks) {
        const x = ((s.x + t * s.v * 0.02) % 1) * w;
        const y = s.y * h + Math.sin(t * 0.0003 + s.p) * 16;
        c.fillStyle = `rgba(241,241,245,${0.12 + 0.08 * Math.sin(t * 0.0006 + s.p)})`;
        c.fillRect(x, y, s.s, s.s);
      }
    };

    let visible = true;
    let running = false;
    let raf = 0;
    function frame(t: number) {
      draw(t);
      if (!still && visible) raf = requestAnimationFrame(frame);
      else running = false;
    }
    const start = () => {
      if (running || still) return;
      running = true;
      raf = requestAnimationFrame(frame);
    };
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) start();
    });
    io.observe(cv);
    const ro = new ResizeObserver(size);
    ro.observe(cv);
    size();
    if (still) requestAnimationFrame(frame);
    else start();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      io.disconnect();
      ro.disconnect();
    };
  }, [anchor, grid]);

  return <canvas ref={ref} className={`space-bg${grid ? ' space-grid' : ''}`} aria-hidden />;
}
