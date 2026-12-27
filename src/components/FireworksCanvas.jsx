import React, { useEffect, useRef } from 'react';

const listeners = new Set();

export function triggerBurst(px, py, n = 90, cols = ['#ff6a13', '#ffd23f', '#fff', '#2fd6c8']) {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion:reduce)').matches) {
    return;
  }
  listeners.forEach((fn) => fn(px, py, n, cols));
}

export function FireworksCanvas({ elevated = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    const still = window.matchMedia?.('(prefers-reduced-motion:reduce)').matches;
    let particles = [];
    let rafId = 0;

    const resize = () => {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onBurst = (px, py, n, cols) => {
      if (still) return;
      for (let i = 0; i < n; i++) {
        particles.push({
          x: px,
          y: py,
          a: Math.random() * 14 - 7,
          b: -Math.random() * 13,
          g: 0.3,
          c: cols[i % cols.length],
          s: 4 + Math.random() * 7,
        });
      }
    };
    listeners.add(onBurst);

    let lastTime = performance.now();
    const loop = (now) => {
      const k = Math.min(3, (now - lastTime) / 16.7) || 1;
      lastTime = now;
      ctx.clearRect(0, 0, cv.width, cv.height);
      if (!still && Math.random() < 0.1 * k) {
        particles.push({
          x: Math.random() * cv.width,
          y: cv.height,
          a: 0,
          b: -1 - Math.random() * 2,
          g: 0,
          c: '#ffb02e88',
          s: 3 + Math.random() * 4,
        });
      }
      particles = particles.filter((p) => p.y > -20 && p.y < cv.height + 20);
      for (const p of particles) {
        p.x += p.a * k;
        p.y += p.b * k;
        p.b += p.g * k;
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.s, p.s);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      listeners.delete(onBurst);
    };
  }, []);

  return <canvas id="fx" ref={canvasRef} style={elevated ? { zIndex: 13 } : undefined} />;
}
