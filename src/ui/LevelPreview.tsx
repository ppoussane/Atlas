import { useEffect, useMemo, useRef } from 'react';
import { drawThemePreview } from '../game/art/backdrop';
import type { Theme } from '../game/art/theme';
import { trackFor, type UserLevelSettings } from '../game/userLevels';
import { Track } from '../game/world/track';

/** How much of the road a player's level preview shows (meters). */
const PREVIEW_M = 900;

/** The road's top across the preview (0 to 1 → fraction of the height), from a player's level settings. */
function roadProfile(s: UserLevelSettings): (t: number) => number {
  const track = new Track({ ...trackFor(s), length: PREVIEW_M + 50 });
  const n = 120;
  const hs = Array.from({ length: n + 1 }, (_, i) => -track.groundY((i / n) * PREVIEW_M));
  const lo = Math.min(...hs);
  const hi = Math.max(...hs);
  // At least 24 m of height in the picture, so gentle roads look gentle.
  const range = Math.max(24, hi - lo);
  return (t) => {
    const u = Math.min(n, Math.max(0, t * n));
    const i = Math.min(n - 1, Math.floor(u));
    const h = hs[i] + (hs[i + 1] - hs[i]) * (u - i);
    return 0.9 - ((h - lo) / range) * 0.36;
  };
}

/**
 * A little painting of a level's theme, drawn with the same code as the game's backgrounds. With `settings`
 * (a player's level), the ground follows the start of its real road.
 */
export function LevelPreview({ theme, settings }: { theme: Theme; settings?: UserLevelSettings }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = settings ? JSON.stringify(settings) : '';
  const road = useMemo(() => (settings ? roadProfile(settings) : undefined), [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let drawn = '';
    const draw = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (drawn === `${w}x${h}`) return;
      drawn = `${w}x${h}`;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) drawThemePreview(ctx, theme, w, h, road);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [theme, road]);
  return <canvas ref={ref} className="level-canvas" />;
}
