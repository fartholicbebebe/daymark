import React, { useEffect, useRef } from 'react';

interface AuroraShaderCanvasProps {
  theme: 'dark' | 'light' | 'paper';
  className?: string;
}

/**
 * Lightweight 60fps procedural optical aurora ribbon canvas (inspired by Apple Pro shaders).
 * Smoothly adapts palette across Dark Obsidian, Light Gallery, and Warm Paper themes,
 * tracks cursor subtly, and pauses automatically when hidden or prefers-reduced-motion is set.
 */
export const AuroraShaderCanvas: React.FC<AuroraShaderCanvasProps> = ({ theme, className = '' }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let width = 0;
    let height = 0;
    let pointerX = 0.5;
    let pointerY = 0.42;
    let targetX = 0.5;
    let targetY = 0.42;

    const palettes = {
      dark: [
        { r: 125, g: 245, b: 212, a: 0.22 }, // emerald-mint
        { r: 104, g: 184, b: 255, a: 0.24 }, // ice-cyan
        { r: 41, g: 121, b: 255, a: 0.22 },  // electric sapphire
        { r: 18, g: 118, b: 108, a: 0.26 },  // deep teal
      ],
      light: [
        { r: 14, g: 165, b: 164, a: 0.14 },
        { r: 0, g: 113, b: 227, a: 0.13 },
        { r: 96, g: 165, b: 250, a: 0.14 },
        { r: 125, g: 245, b: 212, a: 0.15 },
      ],
      paper: [
        { r: 15, g: 118, b: 110, a: 0.12 },
        { r: 217, g: 119, b: 6, a: 0.10 },
        { r: 59, g: 130, b: 246, a: 0.10 },
        { r: 16, g: 185, b: 129, a: 0.11 },
      ],
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(300, Math.round(rect.width));
      height = Math.max(200, Math.round(rect.height));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      targetX = Math.max(0.1, Math.min(0.9, (e.clientX - rect.left) / rect.width));
      targetY = Math.max(0.1, Math.min(0.9, (e.clientY - rect.top) / rect.height));
    };

    const drawFrame = (ms: number) => {
      const t = ms * 0.00042;
      pointerX += (targetX - pointerX) * 0.04;
      pointerY += (targetY - pointerY) * 0.04;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = theme === 'dark' ? 'screen' : 'source-over';

      const colors = palettes[theme];
      const blobs = [
        {
          cx: width * (0.34 + Math.sin(t * 1.1) * 0.11 + (pointerX - 0.5) * 0.12),
          cy: height * (0.46 + Math.cos(t * 0.9) * 0.09 + (pointerY - 0.5) * 0.08),
          rx: Math.min(width * 0.36, 360),
          c: colors[0],
        },
        {
          cx: width * (0.64 + Math.cos(t * 0.85) * 0.12 + (pointerX - 0.5) * 0.14),
          cy: height * (0.42 + Math.sin(t * 1.2) * 0.1 + (pointerY - 0.5) * 0.09),
          rx: Math.min(width * 0.38, 380),
          c: colors[1],
        },
        {
          cx: width * (0.52 + Math.sin(t * 0.7 + 1.4) * 0.15),
          cy: height * (0.58 + Math.cos(t * 0.75 + 0.8) * 0.08),
          rx: Math.min(width * 0.32, 320),
          c: colors[2],
        },
        {
          cx: width * (0.46 + Math.cos(t * 0.65 + 2.2) * 0.13),
          cy: height * (0.36 + Math.sin(t * 0.8 + 1.1) * 0.08),
          rx: Math.min(width * 0.3, 290),
          c: colors[3],
        },
      ];

      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.cx, b.cy, 0, b.cx, b.cy, b.rx);
        g.addColorStop(0, `rgba(${b.c.r}, ${b.c.g}, ${b.c.b}, ${b.c.a})`);
        g.addColorStop(0.55, `rgba(${b.c.r}, ${b.c.g}, ${b.c.b}, ${b.c.a * 0.32})`);
        g.addColorStop(1, `rgba(${b.c.r}, ${b.c.g}, ${b.c.b}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(b.cx, b.cy, b.rx, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduceMotion && !document.hidden) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onVisibility = () => {
      if (!document.hidden && !reduceMotion) {
        window.cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    rafId = window.requestAnimationFrame(drawFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [theme]);

  return <canvas ref={canvasRef} className={`aurora-shader-canvas ${className}`} aria-hidden="true" />;
};
