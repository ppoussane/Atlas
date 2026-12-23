// Small inline SVG icons used by the HUD and menus.

type P = { size?: number };

export function CoinIcon({ size = 24 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#f0a500" stroke="#9c5d00" strokeWidth="1.5" />
      <circle cx="12" cy="12" r="7.3" fill="#ffd23f" stroke="#c27a00" strokeWidth="1" />
      <path d="M12 7.2l1.4 2.9 3.2.4-2.3 2.2.6 3.1L12 14.3l-2.9 1.5.6-3.1-2.3-2.2 3.2-.4z" fill="#fff3b0" />
    </svg>
  );
}

export function FuelIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 6.5h7.5l3.5 3.5v10a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 4 20V8a1.5 1.5 0 0 1 1-1.5z" fill="currentColor" />
      <rect x="5.5" y="2.5" width="6" height="3" rx="1.2" fill="currentColor" />
      <path d="M17 4l3 3v8.5a1.5 1.5 0 0 1-3 0V12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M7.5 11l5 6M12.5 11l-5 6" stroke="rgba(0,0,0,0.35)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function WrenchIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20.5 6.2l-3 3-2.6-.6-.6-2.6 3-3a5.5 5.5 0 0 0-7.1 6.9L3.6 16.5a2.1 2.1 0 0 0 3 3l6.6-6.6a5.5 5.5 0 0 0 7.3-6.7z"
        fill="currentColor"
      />
    </svg>
  );
}

export function FlagIcon({ size = 16 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 21V3.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6 4h11l-2.5 4L17 12H6z" fill="currentColor" />
    </svg>
  );
}

export function PauseIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" />
      <rect x="14" y="4.5" width="4" height="15" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function PlayIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 4.8v14.4a1 1 0 0 0 1.5.9l11.3-7.2a1 1 0 0 0 0-1.8L8.5 3.9A1 1 0 0 0 7 4.8z" fill="currentColor" />
    </svg>
  );
}

export function RestartIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M4 3.5v5h5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A floppy disk: saving. */
export function SaveIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 4h11.5L20 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M8 4v5h7V4M8 20v-6h8v6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
    </svg>
  );
}

export function HomeIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3.5 11L12 4l8.5 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 10v9.5h4.5V14h3v5.5H18V10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

export function SoundIcon({ muted, size = 22 }: P & { muted: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" />
      {muted ? (
        <path d="M16 9.5l5 5M21 9.5l-5 5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <>
          <path d="M15.5 9a4 4 0 0 1 0 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}

/** Points back (left) or on (right); in Persian, which reads right to left, it turns around. */
export function ChevronIcon({ dir, size = 22 }: P & { dir: 'left' | 'right' }) {
  return (
    <svg className="chev" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d={dir === 'left' ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LockIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <rect x="5" y="10" width="14" height="11" rx="2.5" fill="currentColor" />
    </svg>
  );
}

export function CheckIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function GarageIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 10L12 4l9.5 6v10.5h-3.5v-8H6v8H2.5z" fill="currentColor" />
      <path d="M7.5 14h9M7.5 17h9" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

export function EngineIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4.5h6M11 4.5v3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M5 9h3l1.5-1.5h5L16 9h2v2.5h2V9.5h1.5v7H20v-2h-2V18h-3l-1.5 1.5h-4L8 18H5z" fill="currentColor" />
      <path d="M2.5 11v5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function TireIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" fill="currentColor" />
      <circle cx="12" cy="12" r="4.6" fill="rgba(0,0,0,0.35)" />
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
        <rect key={a} x="11" y="2" width="2" height="2.6" rx="0.6" fill="rgba(0,0,0,0.3)" transform={`rotate(${a} 12 12)`} />
      ))}
    </svg>
  );
}

export function SpringIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="2.5" width="14" height="2.6" rx="1.2" fill="currentColor" />
      <rect x="5" y="18.9" width="14" height="2.6" rx="1.2" fill="currentColor" />
      <path d="M8 6.5l8 2-8 2.5 8 2.5-8 2.5 8 2" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ShieldIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.5l8 3v6c0 5.2-3.4 8.7-8 10-4.6-1.3-8-4.8-8-10v-6z" fill="currentColor" />
      <path d="M8.5 12l2.5 2.5 4.5-5" fill="none" stroke="rgba(0,0,0,0.35)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CarIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 15.5v-3l2-1 2.5-4h8l3 4 2.5 1v3z" fill="currentColor" />
      <circle cx="7.5" cy="16" r="2.4" fill="currentColor" stroke="#fff" strokeWidth="1.2" />
      <circle cx="16.5" cy="16" r="2.4" fill="currentColor" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}

export function MapIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6.5l5.5-2.5 7 2.5 5.5-2.5v13.5L15.5 20l-7-2.5L3 20z" fill="currentColor" opacity="0.9" />
      <path d="M8.5 4v13.5M15.5 6.5V20" stroke="rgba(0,0,0,0.3)" strokeWidth="1.6" />
    </svg>
  );
}

export function UserIcon({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="4.2" fill="currentColor" />
      <path d="M3.8 20.5a8.2 8.2 0 0 1 16.4 0z" fill="currentColor" />
    </svg>
  );
}

export function TrophyIcon({ size = 22 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 3.5h10v5.5a5 5 0 0 1-10 0z" fill="currentColor" />
      <path d="M7 5.5H4.2a3.3 3.3 0 0 0 3.6 4.4M17 5.5h2.8a3.3 3.3 0 0 1-3.6 4.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10.6 13.6h2.8l.6 3.4h-4z" fill="currentColor" />
      <rect x="7.5" y="17" width="9" height="3.5" rx="1" fill="currentColor" />
    </svg>
  );
}

export function CloudIcon({ size = 16 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 19.5a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1.3 3.9 3.9 0 0 1-.5 7.7z" fill="currentColor" />
    </svg>
  );
}

export function StarIcon({ size = 18, filled = true }: P & { filled?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={filled ? 'star on' : 'star'}>
      <path
        d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3L2.9 9.5l6.3-.9z"
        fill="currentColor"
        stroke="rgba(0,0,0,0.15)"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * A see-through pedal: the road shows through the pad. The thin dark edge under the bright outline keeps it
 * readable on snow and sand as well as at night.
 */
export function PedalArt({ kind }: { kind: 'gas' | 'brake' }) {
  const ridges = kind === 'gas' ? [17, 25, 33, 41, 49] : [19, 29, 39, 49];
  const pad = { x: 4, y: 4, width: 56, height: 72, rx: 14 };
  return (
    <svg viewBox="0 0 64 80" className="pedal-art" aria-hidden="true">
      <rect {...pad} className="pedal-pad" fill="currentColor" />
      <rect {...pad} fill="none" stroke="rgba(10, 20, 40, 0.35)" strokeWidth="3.6" />
      <rect {...pad} fill="none" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.8" />
      {ridges.map((y) => (
        <rect key={y} x="15" y={y} width="34" height="3.4" rx="1.7" fill="currentColor" stroke="rgba(10, 20, 40, 0.22)" strokeWidth="0.8" opacity="0.6" />
      ))}
    </svg>
  );
}

export function BikeIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5.5" cy="16" r="3.3" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="18.5" cy="16" r="3.3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M5.5 16l4-6h5.5l3.5 6M9.5 10l-1-2.5H11M15 10l1.5-3.5h2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 10.5h7l-1.5 3h-4z" fill="currentColor" />
    </svg>
  );
}

export function GiftIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="3" y="9" width="18" height="4.5" rx="1.2" fill="currentColor" />
      <rect x="4.5" y="13.5" width="15" height="7.5" rx="1.2" fill="currentColor" opacity="0.85" />
      <path d="M12 9v12" stroke="rgba(0,0,0,0.3)" strokeWidth="2" />
      <path d="M12 9c-1.5-4-6-4.5-6-2s3.5 2 6 2c2.5 0 6 .5 6-2s-4.5-2-6 2z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export function SearchIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M15.5 15.5l5 5" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function PaintIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 4.5h12.5a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 9V6A1.5 1.5 0 0 1 4 4.5z" fill="currentColor" />
      <path d="M18 7.5h2a1 1 0 0 1 1 1v3.5a1 1 0 0 1-1 1h-8.5V15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <rect x="9.5" y="14.5" width="4" height="7" rx="1.4" fill="currentColor" />
    </svg>
  );
}

export function ShareIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.2 10.9l7.6-4.4M8.2 13.1l7.6 4.4" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="18" cy="5.2" r="3.2" fill="currentColor" />
      <circle cx="6" cy="12" r="3.2" fill="currentColor" />
      <circle cx="18" cy="18.8" r="3.2" fill="currentColor" />
    </svg>
  );
}

/** Two crossed swords: challenges between players. */
export function SwordsIcon({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
        <path d="M4 4l11 11M12.5 17.5l5-5M16 16l4 4" />
        <path d="M20 4L9 15M6.5 12.5l5 5M8 16l-4 4" />
      </g>
    </svg>
  );
}

export function PhoneIcon({ size = 18 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="2" width="12" height="20" rx="2.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path d="M10 18.5h4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function GearIcon({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L14.9 3.4h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4L4.6 11a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4zM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z"
      />
    </svg>
  );
}

/** A beetle: bug reports. */
export function BugIcon({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8.2 7.4a3.8 3.8 0 0 1 7.6 0z" fill="currentColor" />
      <path d="M6.8 8.8h10.4v6a5.2 5.2 0 0 1-10.4 0z" fill="currentColor" />
      <path
        d="M9.2 4.4L7.6 2.6M14.8 4.4l1.6-1.8M6.4 10.8L3.4 8.9M17.6 10.8l3-1.9M6.4 14H2.8M17.6 14h3.6M7.2 17.2l-2.8 2.4M16.8 17.2l2.8 2.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path d="M12 10v9" stroke="rgba(0,0,0,0.3)" strokeWidth="1.8" />
    </svg>
  );
}

export function BellIcon({ size = 20 }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 3a6 6 0 0 0-6 6v4.2L4.3 16.4a.9.9 0 0 0 .8 1.4h13.8a.9.9 0 0 0 .8-1.4L18 13.2V9a6 6 0 0 0-6-6z" fill="currentColor" />
      <path d="M9.6 19.4a2.5 2.5 0 0 0 4.8 0z" fill="currentColor" />
    </svg>
  );
}
