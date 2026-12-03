'use client';

import { useEffect, useRef } from 'react';

const VERT = `
attribute vec2 pos;
varying vec2 uv;
void main() {
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

// The painting under a soft lens: around the pointer it swells a little and
// is drawn along the way the pointer moves, then settles back. Smooth, with
// no ripples or noise.
const FRAG = `
precision mediump float;
uniform sampler2D img;
uniform vec2 res;
uniform vec2 imgSize;
uniform vec2 mouse;
uniform vec2 vel;
uniform float hover;
varying vec2 uv;

vec2 cover(vec2 t) {
  float ra = res.x / res.y;
  float ri = imgSize.x / imgSize.y;
  vec2 s = ra > ri ? vec2(1.0, ri / ra) : vec2(ra / ri, 1.0);
  return (t - 0.5) * s * 0.94 + 0.5;
}

void main() {
  vec2 p = vec2(uv.x, 1.0 - uv.y) * res;
  vec2 m = p - mouse;
  float r = 0.28 * max(res.x, res.y);
  float g = hover * exp(-dot(m, m) / (2.0 * r * r));
  vec2 off = -m * 0.32 * g - vel * 2.6 * g;
  gl_FragColor = vec4(texture2D(img, cover((p + off) / res)).rgb, 1.0);
}`;

/**
 * A painted panel whose painting swells and drifts softly around the pointer,
 * drawn with WebGL. Without WebGL, or with reduced motion, it stays still.
 */
export function PaintPanel({ src, className, children }: { src: string; className?: string; children?: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = box.current;
    const canvas = cv.current;
    if (!el || !canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const gl = canvas.getContext('webgl', { premultipliedAlpha: false, antialias: false });
    if (!gl) return;

    const shader = (type: number, text: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
    };
    const vs = shader(gl.VERTEX_SHADER, VERT);
    const fs = shader(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram()!;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const u = (n: string) => gl.getUniformLocation(prog, n);
    const uRes = u('res');
    const uImg = u('imgSize');
    const uMouse = u('mouse');
    const uVel = u('vel');
    const uHover = u('hover');

    const mouse = { x: 0, y: 0, tx: 0, ty: 0, h: 0, th: 0, vx: 0, vy: 0 };
    let ready = false;
    let visible = true;
    let raf = 0;
    let dpr = 1;
    let w = 0;
    let h = 0;

    const size = () => {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      const r = el.getBoundingClientRect();
      w = r.width;
      h = r.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    const tex = gl.createTexture();
    const image = new Image();
    image.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
      gl.uniform2f(uImg, image.width, image.height);
      ready = true;
      el.classList.add('is-live');
      start();
    };
    image.src = src;

    const frame = () => {
      raf = 0;
      if (!ready || !visible) return;
      const px = mouse.x;
      const py = mouse.y;
      mouse.x += (mouse.tx - mouse.x) * 0.1;
      mouse.y += (mouse.ty - mouse.y) * 0.1;
      mouse.vx += (mouse.x - px - mouse.vx) * 0.15;
      mouse.vy += (mouse.y - py - mouse.vy) * 0.15;
      mouse.h += (mouse.th - mouse.h) * 0.05;
      gl.uniform2f(uRes, w, h);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform2f(uVel, mouse.vx, mouse.vy);
      gl.uniform1f(uHover, mouse.h);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      // Keep drawing only while something is still settling.
      const settling = Math.abs(mouse.tx - mouse.x) + Math.abs(mouse.ty - mouse.y) + Math.abs(mouse.vx) + Math.abs(mouse.vy) > 0.05 || Math.abs(mouse.th - mouse.h) > 0.003;
      raf = settling ? requestAnimationFrame(frame) : 0;
    };
    const start = () => {
      if (!raf) raf = requestAnimationFrame(frame);
    };

    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (mouse.th === 0) {
        mouse.x = x;
        mouse.y = y;
      }
      mouse.tx = x;
      mouse.ty = y;
      mouse.th = 1;
      start();
    };
    const leave = () => {
      mouse.th = 0;
      start();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    const ro = new ResizeObserver(size);
    ro.observe(el);
    const io = new IntersectionObserver(([en]) => {
      visible = en.isIntersecting;
      if (visible) start();
    });
    io.observe(el);
    size();

    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerleave', leave);
      ro.disconnect();
      io.disconnect();
    };
  }, [src]);

  return (
    <div ref={box} className={className}>
      <div className="paint-img" style={{ backgroundImage: `url(${src})` }} aria-hidden />
      <canvas ref={cv} className="paint-gl" aria-hidden />
      {children}
    </div>
  );
}
