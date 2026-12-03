'use client';

import { useEffect, useRef } from 'react';

const DROPS = 24;

const VERT = `
attribute vec2 pos;
varying vec2 uv;
void main() {
  uv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}`;

// The painting, seen through water. Moving the pointer drops ripples that
// spread and fade; right around the pointer the paint swirls like liquid;
// and the whole surface drifts very slowly even at rest. The wave slopes
// catch a little light.
const FRAG = `
precision mediump float;
uniform sampler2D img;
uniform vec2 res;
uniform vec2 imgSize;
uniform float time;
uniform vec2 mouse;
uniform float hover;
uniform vec3 drops[${DROPS}];
varying vec2 uv;

vec2 cover(vec2 t) {
  float ra = res.x / res.y;
  float ri = imgSize.x / imgSize.y;
  vec2 s = ra > ri ? vec2(1.0, ri / ra) : vec2(ra / ri, 1.0);
  return (t - 0.5) * s * 0.94 + 0.5;
}

void main() {
  vec2 p = vec2(uv.x, 1.0 - uv.y) * res;
  vec2 off = vec2(0.0);
  float light = 0.0;
  for (int i = 0; i < ${DROPS}; i++) {
    vec3 d = drops[i];
    if (d.z < 0.0) continue;
    float age = time - d.z;
    if (age < 0.0 || age > 3.2) continue;
    vec2 v = p - d.xy;
    float dist = length(v);
    float r = age * 190.0;
    float band = exp(-pow((dist - r) / 46.0, 2.0)) * exp(-age * 1.25);
    float wave = sin((dist - r) * 0.11) * band;
    vec2 dir = dist > 0.001 ? v / dist : vec2(0.0);
    off += dir * wave * 22.0;
    light += wave;
  }
  vec2 m = p - mouse;
  float near = hover * exp(-dot(m, m) / (2.0 * 150.0 * 150.0));
  off += vec2(sin(p.y * 0.022 + time * 2.2), cos(p.x * 0.02 + time * 1.8)) * 26.0 * near;
  off += vec2(sin(p.y * 0.006 + time * 0.35), cos(p.x * 0.005 + time * 0.3)) * 3.0;
  vec2 q = cover((p + off) / res);
  vec3 col = texture2D(img, q).rgb;
  col += light * 0.09 + near * 0.025;
  gl_FragColor = vec4(col, 1.0);
}`;

/**
 * A painted panel that moves like water under the pointer, drawn with WebGL.
 * Without WebGL, or with reduced motion, it shows the painting still.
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
    const uTime = u('time');
    const uMouse = u('mouse');
    const uHover = u('hover');
    const uDrops = u('drops');

    const drops = new Float32Array(DROPS * 3).fill(-1);
    let next = 0;
    const t0 = performance.now();
    const now = () => (performance.now() - t0) / 1000;
    const mouse = { x: -999, y: -999, tx: -999, ty: -999, h: 0, th: 0, lx: -999, ly: -999 };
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
      mouse.x += (mouse.tx - mouse.x) * 0.18;
      mouse.y += (mouse.ty - mouse.y) * 0.18;
      mouse.h += (mouse.th - mouse.h) * 0.06;
      gl.uniform2f(uRes, w, h);
      gl.uniform1f(uTime, now());
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uHover, mouse.h);
      gl.uniform3fv(uDrops, drops);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      raf = requestAnimationFrame(frame);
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
      if (Math.hypot(x - mouse.lx, y - mouse.ly) > 26) {
        drops[next * 3] = x;
        drops[next * 3 + 1] = y;
        drops[next * 3 + 2] = now();
        next = (next + 1) % DROPS;
        mouse.lx = x;
        mouse.ly = y;
      }
    };
    const leave = () => {
      mouse.th = 0;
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
