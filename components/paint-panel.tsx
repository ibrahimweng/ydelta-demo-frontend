'use client';

import { useEffect, useId, useRef } from 'react';

/**
 * A painted panel whose brush strokes bend softly around the pointer, and
 * settle back when it leaves. The painting is an image; an SVG ripple filter
 * moves with the pointer and grows a little while it is over the panel.
 * With reduced motion the painting stays still.
 */
export function PaintPanel({ src, className, children }: { src: string; className?: string; children?: React.ReactNode }) {
  const id = useId().replace(/:/g, '');
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<SVGFEDisplacementMapElement>(null);
  const off = useRef<SVGFEOffsetElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const want = { x: 0, y: 0, k: 0 };
    const now = { x: 0, y: 0, k: 0 };
    let raf = 0;
    const tick = () => {
      now.x += (want.x - now.x) * 0.06;
      now.y += (want.y - now.y) * 0.06;
      now.k += (want.k - now.k) * 0.05;
      off.current?.setAttribute('dx', now.x.toFixed(2));
      off.current?.setAttribute('dy', now.y.toFixed(2));
      map.current?.setAttribute('scale', now.k.toFixed(2));
      const still = Math.abs(want.x - now.x) < 0.05 && Math.abs(want.y - now.y) < 0.05 && Math.abs(want.k - now.k) < 0.05;
      raf = still ? 0 : requestAnimationFrame(tick);
    };
    const go = () => {
      if (!raf) raf = requestAnimationFrame(tick);
    };
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      want.x = ((e.clientX - r.left) / r.width - 0.5) * 60;
      want.y = ((e.clientY - r.top) / r.height - 0.5) * 40;
      want.k = 26;
      go();
    };
    const leave = () => {
      want.k = 0;
      go();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
    };
  }, []);

  return (
    <div ref={box} className={className}>
      <svg className="paint-defs" aria-hidden width="0" height="0">
        <filter id={`paint-${id}`} x="-5%" y="-5%" width="110%" height="110%">
          <feTurbulence type="fractalNoise" baseFrequency="0.006 0.012" numOctaves="2" seed="4" result="noise" />
          <feOffset ref={off} in="noise" dx="0" dy="0" result="moved" />
          <feDisplacementMap ref={map} in="SourceGraphic" in2="moved" scale="0" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className="paint-img" style={{ backgroundImage: `url(${src})`, filter: `url(#paint-${id})` }} aria-hidden />
      {children}
    </div>
  );
}
