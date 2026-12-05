import { useEffect, useRef } from 'react';
import type { VehicleBody } from '../game/car/carData';
import { drawCarPreview } from '../game/car/carDraw';

/** Draws a car with the same art code the game uses, sized to its box. */
export function CarPreview({ body, locked }: { body: VehicleBody; locked: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      drawCarPreview(ctx, body, w, h);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [body]);

  return <canvas ref={ref} className={`car-preview ${locked ? 'locked' : ''}`} />;
}

/** Thumbnails already drawn, by vehicle, paint job and pixel size: the catalog redraws often, the cars don't change. */
const thumbs = new Map<string, HTMLCanvasElement>();

/**
 * A small picture of a vehicle for the garage's catalog. It is drawn when it first scrolls into view (the catalog
 * can hold many vehicles) and kept, so scrolling back and forth stays smooth.
 */
export function CarThumb({ body, locked }: { body: VehicleBody; locked: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const latest = useRef(body);
  latest.current = body;
  const paint = body.paintKey ?? '';

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      const key = `${latest.current.id}|${paint}|${w}x${h}`;
      let art = thumbs.get(key);
      if (!art) {
        art = document.createElement('canvas');
        art.width = w;
        art.height = h;
        const actx = art.getContext('2d');
        if (!actx) return;
        drawCarPreview(actx, latest.current, w, h);
        thumbs.set(key, art);
      }
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')?.drawImage(art, 0, 0);
    };
    if (typeof IntersectionObserver === 'undefined') return draw();
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        draw();
      },
      { rootMargin: '200px 0px' },
    );
    seen.observe(canvas);
    return () => seen.disconnect();
  }, [body.id, paint]);

  return <canvas ref={ref} className={`car-thumb${locked ? ' locked' : ''}`} aria-hidden="true" />;
}
