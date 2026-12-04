import { useEffect, useRef } from 'react';
import { mediaUrl } from '../lib/media';
import '../styles/components/waveform.css';

const BARS = 96;
const STORE_PREFIX = 'wavecast_waveform_v1:';
const cache = new Map();

function readStored(url) {
  try {
    const raw = localStorage.getItem(STORE_PREFIX + url);
    if (!raw) return null;

    const values = JSON.parse(raw);
    const valid = Array.isArray(values)
      && values.length === BARS
      && values.every((value) => typeof value === 'number');

    return valid ? values : null;
  } catch {
    return null;
  }
}

function writeStored(url, values) {
  try {
    localStorage.setItem(STORE_PREFIX + url, JSON.stringify(values));
  } catch {}
}

function percentile(values, fraction) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * fraction)] || 1;
}

async function loadPeaks(url) {
  if (cache.has(url)) return cache.get(url);

  const stored = readStored(url);
  if (stored) {
    const ready = Promise.resolve(stored);
    cache.set(url, ready);
    return ready;
  }

  const task = (async () => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Audio unavailable');

      const buffer = await res.arrayBuffer();
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) throw new Error('Audio decoding unavailable');

      const context = new AudioCtx();
      let decoded;

      try {
        decoded = await context.decodeAudioData(buffer);
      } finally {
        await context.close();
      }

      // Combine average loudness with short peaks for a livelier waveform.
      const samples = decoded.getChannelData(0);
      const per = Math.max(1, Math.floor(samples.length / BARS));
      const rms = [];
      const instant = [];

      for (let i = 0; i < BARS; i++) {
        const start = i * per;
        const end = Math.min(samples.length, start + per);
        let sum = 0;

        for (let j = start; j < end; j++) sum += samples[j] * samples[j];

        rms.push(Math.sqrt(sum / Math.max(1, end - start)));
        const offset = ((i * 2654435761) >>> 0) % Math.max(1, end - start);
        instant.push(Math.abs(samples[start + offset]));
      }

      const rmsScale = percentile(rms, 0.9);
      const scale = percentile(instant, 0.9);
      const values = rms.map((value, i) => {
        const blend = 0.35 * (value / rmsScale) + 0.65 * (instant[i] / scale);
        return Math.min(1, Math.max(0.08, blend));
      });

      writeStored(url, values);
      return values;
    } catch {
      return null;
    }
  })();

  cache.set(url, task);
  return task;
}

export default function Waveform({ src, className = '' }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    let values = (src && readStored(mediaUrl(src))) || Array(BARS).fill(0.08);
    const style = getComputedStyle(document.documentElement);
    const color = (name) => style.getPropertyValue(name).trim()
      || style.getPropertyValue('--text-dim').trim();
    const dim = color('--gray-b');
    const green = color('--green-b');

    const draw = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      const context = canvas.getContext('2d');
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      const gradient = context.createLinearGradient(0, 0, width, 0);
      gradient.addColorStop(0, dim);
      gradient.addColorStop(1, green);
      context.fillStyle = gradient;
      const step = width / values.length;
      const barWidth = Math.max(1, step - 1);
      for (let i = 0; i < values.length; i++) {
        const barHeight = Math.max(2, values[i] * height * 0.92);
        const x = i * step + 0.5;
        const y = (height - barHeight) / 2;
        context.globalAlpha = 0.3 + 0.6 * values[i];
        if (context.roundRect) {
          context.beginPath();
          context.roundRect(x, y, barWidth, barHeight, Math.min(barWidth / 2, 3));
          context.fill();
        } else {
          context.fillRect(x, y, barWidth, barHeight);
        }
      }
      context.globalAlpha = 1;
    };

    draw();
    if (src) {
      loadPeaks(mediaUrl(src)).then((peaks) => {
        if (cancelled || !peaks) return;
        values = peaks;
        draw();
      });
    }
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [src]);

  return <canvas className={'waveform ' + className} ref={canvasRef} aria-hidden="true" />;
}
