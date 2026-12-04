import { useEffect, useRef } from 'react';
import '../styles/components/ascii.css';

const GLYPHS = ' .:-=+*#%@';
const CELL_WIDTH = 10;
const CELL_HEIGHT = 16;
const FRAME_INTERVAL = 50;
const BLOB_COUNT = 10;
const TIME_SCALE = 2;
const MAX_ALPHA = 0.22;

function makeBlobs() {
  return Array.from({ length: BLOB_COUNT }, () => ({
    x: 0.12 + Math.random() * 0.76,
    y: 0.18 + Math.random() * 0.64,
    size: 0.08 + Math.random() * 0.1,
    range: 0.18 + Math.random() * 0.26,
    speed: 0.03 + Math.random() * 0.045,
    phase: Math.random() * Math.PI * 2,
    drift: 0.03 + Math.random() * 0.07,
    driftSpeed: 0.025 + Math.random() * 0.04,
    driftPhase: Math.random() * Math.PI * 2,
    pulse: 0.04 + Math.random() * 0.06,
    pulsePhase: Math.random() * Math.PI * 2
  }));
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(
  (value) => (value + 0.5) / 16 - 0.5
);

// Animated ASCII field rendered behind the app.
export default function AsciiBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const blobs = makeBlobs();
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let running = true;
    let startTime = 0;
    let color = '';

    const readColors = () => {
      const style = getComputedStyle(document.documentElement);
      color = style.getPropertyValue('--text').trim();
    };

    const draw = (time) => {
      if (!width || !height) return;
      const clock = time * TIME_SCALE;
      const minDimension = Math.min(width, height);
      const positioned = blobs.map((blob) => {
        const wobble = 1 + Math.sin(clock * blob.pulse + blob.pulsePhase) * 0.12;
        const phase = (clock * blob.speed + blob.phase) % (Math.PI * 2);
        const rise = (1 - Math.cos(phase)) / 2;
        return {
          x: (blob.x + Math.sin(clock * blob.driftSpeed + blob.driftPhase) * blob.drift) * width,
          y: (blob.y - blob.range * 0.5 + rise * blob.range) * height,
          r: blob.size * minDimension * wobble
        };
      });
      const columns = Math.ceil(width / CELL_WIDTH);
      const rows = Math.ceil(height / CELL_HEIGHT);
      context.clearRect(0, 0, width, height);
      context.fillStyle = color;
      for (let row = 0; row < rows; row++) {
        const y = row * CELL_HEIGHT + CELL_HEIGHT * 0.5;
        for (let col = 0; col < columns; col++) {
          const x = col * CELL_WIDTH + CELL_WIDTH * 0.5;
          const warpX = Math.sin(y * 0.012 + clock * 0.35) * 18 + Math.cos((x + y) * 0.008 + clock * 0.2) * 12;
          const warpY = Math.cos(x * 0.011 - clock * 0.28) * 16;
          const sx = x + warpX;
          const sy = y + warpY;
          let field = 0;
          for (let i = 0; i < positioned.length; i++) {
            const blob = positioned[i];
            const dx = sx - blob.x;
            const dy = (sy - blob.y) * 0.8;
            field += (blob.r * blob.r) / (dx * dx + dy * dy + 1);
          }
          const weight = Math.min(1, Math.max(0, (field - 0.8) / 3.2));
          if (weight <= 0.03) continue;
          const dither = BAYER[(row % 4) * 4 + (col % 4)] * 0.5;
          const index = Math.min(
            GLYPHS.length - 1,
            Math.max(1, Math.round(weight * (GLYPHS.length - 1) + dither))
          );
          context.globalAlpha = Math.min(MAX_ALPHA, 0.04 + weight * 0.18);
          context.fillText(GLYPHS[index], x, y);
        }
      }
      context.globalAlpha = 1;
    };

    const resize = () => {
      if (!width) startTime = performance.now();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.font = Math.floor(CELL_HEIGHT * 0.75) + 'px "Roboto Mono", monospace';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      draw((performance.now() - startTime) / 1000);
    };

    const tick = (now) => {
      if (!running) return;
      if (now - last >= FRAME_INTERVAL) {
        draw((now - startTime) / 1000);
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };

    const start = () => {
      cancelAnimationFrame(frame);
      if (reduced.matches || document.hidden) {
        draw((performance.now() - startTime) / 1000);
        return;
      }
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const onVisibility = () => {
      running = !document.hidden;
      start();
    };

    readColors();
    resize();
    start();
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisibility);
    reduced.addEventListener('change', start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      reduced.removeEventListener('change', start);
    };
  }, []);

  return <canvas ref={canvasRef} className="ascii-background" aria-hidden="true" />;
}
