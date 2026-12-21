import { TokenId } from '../game/types';

export function TokenIcon({
  token,
  color = '#FFFFFF',
  className = 'w-5 h-5',
}: {
  token: TokenId;
  color?: string;
  className?: string;
}) {
  switch (token) {
    case 'matatu':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="2.5" y="6.5" width="19" height="10" rx="2.5" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M5 10h4.5v2.8H5V10zm5.5 0H15v2.8h-4.5V10zm5.5 0h3v2.8h-3V10z" fill="#0B5E8E" />
          <circle cx="7" cy="17.5" r="2.2" fill="#14231B" stroke="#FFFFFF" strokeWidth="0.9" />
          <circle cx="17" cy="17.5" r="2.2" fill="#14231B" stroke="#FFFFFF" strokeWidth="0.9" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M12 2.5C8 4.8 6.5 8.5 6.5 12s1.5 7.2 5.5 9.5c4-2.3 5.5-6 5.5-9.5S16 4.8 12 2.5z" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M12 3.2v17.6" stroke="#C81E1E" strokeWidth="1.5" />
          <ellipse cx="12" cy="12" rx="2.6" ry="5" stroke="#14231B" strokeWidth="1.2" />
        </svg>
      );
    case 'elephant':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M4.5 13c0-3.5 2.5-6 6-6h4c3 0 5 1.8 5 4.8v1.2c0 1.4 0.8 2.2 1.8 2.6-.5 1.2-1.8 1.5-2.8.8-.6-.4-1-1.2-1-2.2V18h-2.5v-2.8h-4V18H8.5v-3.2c-1.8 0-4-1.1-4-1.8z"
            fill={color}
            stroke="#14231B"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <circle cx="15.8" cy="10.4" r="1" fill="#14231B" />
        </svg>
      );
    case 'acacia':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M3 10.5c0-2.5 4-4.5 9-4.5s9 2 9 4.5c0 .9-.7 1.5-1.8 1.5H4.8C3.7 12 3 11.4 3 10.5z" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M12 12v8M12 15l-3.5-3M12 14.5l3.5-2.5M8.5 20h7" stroke="#14231B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M6 9h10v6a5 5 0 01-10 0V9z" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M16 10.5h2a2 2 0 010 4h-2" stroke="#14231B" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M4.5 19.5h13" stroke="#14231B" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'hat':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <ellipse cx="12" cy="15.5" rx="9.5" ry="3.2" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M6.8 14.8l1.2-6c.3-1.4 1.5-2.3 3-2.3h2c1.5 0 2.7.9 3 2.3l1.2 6" fill={color} stroke="#14231B" strokeWidth="1.4" />
          <path d="M7.3 12.6c2.6 1 6.8 1 9.4 0" stroke="#14231B" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

const DIE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [27, 27],
    [73, 73],
  ],
  3: [
    [26, 26],
    [50, 50],
    [74, 74],
  ],
  4: [
    [27, 27],
    [73, 27],
    [27, 73],
    [73, 73],
  ],
  5: [
    [27, 27],
    [73, 27],
    [50, 50],
    [27, 73],
    [73, 73],
  ],
  6: [
    [28, 23],
    [72, 23],
    [28, 50],
    [72, 50],
    [28, 77],
    [72, 77],
  ],
};

function DiePipFace({
  value,
  size,
  transform,
  shade = 0,
}: {
  value: number;
  size: number;
  transform: string;
  shade?: number;
}) {
  const safeVal = Math.min(6, Math.max(1, value));
  const dots = DIE_PIPS[safeVal];
  const isRed = safeVal === 1 || safeVal === 4;
  const pipSize = Math.round(size * (safeVal === 1 ? 0.22 : 0.165));

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: Math.round(size * 0.2),
        background:
          shade > 0
            ? 'linear-gradient(145deg, #EEF2F5 0%, #D8E0E8 65%, #BCC6D2 100%)'
            : 'linear-gradient(145deg, #FFFFFF 0%, #F4F6F8 58%, #D4DCE4 100%)',
        border: '1px solid rgba(100,116,139,0.5)',
        boxShadow:
          'inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -3px 5px rgba(71,85,105,0.22)',
        transform,
        backfaceVisibility: 'hidden',
      }}
    >
      {/* Subtle glossy corner sheen */}
      <div
        style={{
          position: 'absolute',
          inset: '6%',
          borderRadius: Math.round(size * 0.14),
          background:
            'radial-gradient(circle at 26% 22%, rgba(255,255,255,0.85) 0%, rgba(255,255,255,0) 52%)',
          pointerEvents: 'none',
        }}
      />
      {dots.map(([left, top], idx) => (
        <span
          key={idx}
          style={{
            position: 'absolute',
            left: `${left}%`,
            top: `${top}%`,
            width: pipSize,
            height: pipSize,
            transform: 'translate(-50%, -50%)',
            borderRadius: '9999px',
            background: isRed
              ? 'radial-gradient(circle at 38% 32%, #991B1B 0%, #DC2626 55%, #EF4444 100%)'
              : 'radial-gradient(circle at 38% 32%, #020617 0%, #1E293B 62%, #334155 100%)',
            boxShadow:
              'inset 0 1.5px 2px rgba(0,0,0,0.55), 0 0.75px 0 rgba(255,255,255,0.8)',
          }}
        />
      ))}
    </div>
  );
}

export function DieFace({
  value,
  size = 56,
  rolling = false,
  dieIndex = 0,
}: {
  value: number;
  size?: number;
  rolling?: boolean;
  dieIndex?: 0 | 1;
}) {
  const safeVal = Math.min(6, Math.max(1, value));
  const half = size / 2;

  // Map authentic opposite faces around the currently displayed front value (sum of opposites = 7)
  const front = safeVal;
  const back = 7 - safeVal;
  const sideCandidates = [1, 2, 3, 4, 5, 6].filter((n) => n !== front && n !== back);
  const right = sideCandidates[0];
  const left = 7 - right;
  const rest = sideCandidates.filter((n) => n !== right && n !== left);
  const top = rest[0];
  const bottom = 7 - top;

  const restTilt = dieIndex === 0 ? 'rotateZ(-2deg)' : 'rotateZ(3deg)';
  const tossClass = rolling
    ? dieIndex === 0
      ? 'animate-dice-toss-left'
      : 'animate-dice-toss-right'
    : '';
  const shadowClass = rolling
    ? dieIndex === 0
      ? 'animate-dice-shadow-left'
      : 'animate-dice-shadow-right'
    : '';

  return (
    <div
      className="dice-scene relative inline-flex flex-col items-center justify-center"
      style={{ width: size + 8, height: size + 12 }}
      role="img"
      aria-label={`Die showing ${safeVal}`}
    >
      {/* Grounded contact shadow that shrinks as the die arcs upward */}
      <div
        className={shadowClass}
        style={{
          position: 'absolute',
          bottom: 1,
          width: size * 0.92,
          height: size * 0.24,
          borderRadius: '9999px',
          background: 'radial-gradient(ellipse at center, rgba(2,24,42,0.58) 0%, rgba(2,24,42,0) 74%)',
          transform: 'scale(1)',
          opacity: 0.42,
        }}
        aria-hidden="true"
      />

      {/* 3D tumbling ivory cube */}
      <div
        className={`dice-cube relative ${tossClass}`}
        style={{
          width: size,
          height: size,
          transform: rolling ? undefined : restTilt,
        }}
      >
        <DiePipFace value={front} size={size} transform={`translateZ(${half}px)`} />
        <DiePipFace
          value={back}
          size={size}
          shade={1}
          transform={`rotateY(180deg) translateZ(${half}px)`}
        />
        <DiePipFace
          value={right}
          size={size}
          shade={1}
          transform={`rotateY(90deg) translateZ(${half}px)`}
        />
        <DiePipFace
          value={left}
          size={size}
          shade={1}
          transform={`rotateY(-90deg) translateZ(${half}px)`}
        />
        <DiePipFace
          value={top}
          size={size}
          shade={1}
          transform={`rotateX(90deg) translateZ(${half}px)`}
        />
        <DiePipFace
          value={bottom}
          size={size}
          shade={1}
          transform={`rotateX(-90deg) translateZ(${half}px)`}
        />
      </div>
    </div>
  );
}

export function LawnTreeCluster({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 56" className={className} style={{ filter: 'drop-shadow(0 5px 4px rgba(24,54,0,0.36))' }} aria-hidden="true">
      <ellipse cx="22" cy="40" rx="14" ry="8" fill="#1F6B0A" opacity="0.35" />
      <rect x="17" y="28" width="5" height="12" rx="1.5" fill="#6D4422" />
      <circle cx="19.5" cy="22" r="11" fill="#32990E" />
      <circle cx="16.5" cy="18.5" r="7" fill="#6FE024" opacity="0.85" />
      <rect x="33" y="30" width="5" height="11" rx="1.5" fill="#6D4422" />
      <circle cx="35.5" cy="24" r="10" fill="#2A8B0A" />
      <circle cx="33" cy="21" r="6" fill="#9AF238" opacity="0.85" />
      <circle cx="48" cy="29" r="7.5" fill="#267D09" />
      <circle cx="46" cy="26.5" r="4.5" fill="#7CEB26" opacity="0.85" />
    </svg>
  );
}

export function BanknoteIcon({ className = 'w-7 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 22" className={className} aria-hidden="true">
      <rect x="1" y="2" width="34" height="18" rx="2.5" fill="#6EE76B" stroke="#1E7A1B" strokeWidth="1.5" />
      <rect x="4" y="5" width="28" height="12" rx="1.5" fill="#A7F3A0" stroke="#1E7A1B" strokeWidth="1" />
      <ellipse cx="18" cy="11" rx="5.5" ry="4" fill="#3CC138" />
      <circle cx="18" cy="11" r="2.2" fill="#E8FDE6" />
    </svg>
  );
}

export function FreeParkCornerIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <rect x="7" y="17" width="26" height="12" rx="4" fill="#1D78D8" />
      <path d="M11 17l3.5-7h11l3.5 7" fill="#4FA6F7" stroke="#1D78D8" strokeWidth="1.4" />
      <circle cx="13" cy="29" r="3.5" fill="#111827" stroke="#FFFFFF" strokeWidth="1.2" />
      <circle cx="27" cy="29" r="3.5" fill="#111827" stroke="#FFFFFF" strokeWidth="1.2" />
    </svg>
  );
}

export function GoToJailCornerIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <circle cx="14" cy="25" r="7" stroke="#7E22CE" strokeWidth="3" fill="#F3E8FF" />
      <circle cx="26" cy="17" r="7" stroke="#7E22CE" strokeWidth="3" fill="#F3E8FF" />
      <path d="M18 19l4-2" stroke="#7E22CE" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function JailCornerIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
      <rect x="6" y="6" width="24" height="24" rx="2" fill="#D61F26" stroke="#7F1014" strokeWidth="1.8" />
      <path d="M11 6v24M16 6v24M21 6v24M26 6v24" stroke="#FFFFFF" strokeWidth="2.2" />
    </svg>
  );
}

export function KiccCornerIcon({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={className} fill="none" aria-hidden="true">
      <rect x="6" y="6" width="28" height="28" rx="4" transform="rotate(45 20 20)" fill="#159A3D" stroke="#0B5C23" strokeWidth="2" />
      <path d="M25 20H15M19 15l-5 5 5 5" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SpaceGlyph({
  type,
  className = 'w-4 h-4',
}: {
  type: 'transit' | 'utility' | 'chance' | 'harambee' | 'tax';
  className?: string;
}) {
  switch (type) {
    case 'transit':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="5" y="4" width="14" height="12" rx="3" fill="#A21CAF" />
          <rect x="7.5" y="6.8" width="9" height="4.8" rx="1" fill="#FFFFFF" />
          <circle cx="8.5" cy="14" r="1.1" fill="#FDE047" />
          <circle cx="15.5" cy="14" r="1.1" fill="#FDE047" />
          <path d="M8 16l-2.5 4M16 16l2.5 4" stroke="#A21CAF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'utility':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M13 2.5L5.5 13h5.5l-1 8.5L18.5 10.5H13V2.5z" fill="#F59E0B" stroke="#92400E" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'chance':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path d="M4 11v4h3l7 4V7L7 11H4z" fill="#E52222" />
          <path d="M16.5 9.5a4 4 0 010 5" stroke="#E52222" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'harambee':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <rect x="3" y="6" width="18" height="12" rx="2.5" fill="#1D4ED8" />
          <path d="M3 11h18" stroke="#FFFFFF" strokeWidth="1.8" />
          <rect x="10" y="9" width="4" height="4" rx="1" fill="#FDE047" />
        </svg>
      );
    case 'tax':
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="#16A34A" />
          <text x="12" y="16" textAnchor="middle" fill="#FFFFFF" fontSize="11" fontWeight="700">%</text>
        </svg>
      );
  }
}

export function PawnPin({ color, className = 'w-5 h-6' }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 30" className={className} fill="none" aria-hidden="true">
      <ellipse cx="12" cy="26" rx="8" ry="3" fill={color} stroke="#1F2937" strokeWidth="1.2" />
      <path d="M7.5 25l2-13h5l2 13H7.5z" fill={color} stroke="#1F2937" strokeWidth="1.2" />
      <circle cx="12" cy="8.5" r="5" fill={color} stroke="#1F2937" strokeWidth="1.2" />
      <circle cx="10.5" cy="7" r="1.4" fill="#FFFFFF" opacity="0.65" />
    </svg>
  );
}

export function TitleEmblem() {
  return (
    <div className="select-none w-full flex justify-center">
      <svg
        viewBox="0 0 420 96"
        className="w-full max-w-[360px] h-auto"
        role="img"
        aria-label="Keane Monopoly Business"
      >
        <path
          d="M32 12 C16 21 11 35 11 49 C11 63 16 77 32 86 C48 77 53 63 53 49 C53 35 48 21 32 12 Z"
          fill="#E52222"
          stroke="#FFFFFF"
          strokeWidth="2.5"
        />
        <path d="M32 15 V83" stroke="#FFFFFF" strokeWidth="2.2" />
        <ellipse cx="32" cy="49" rx="7.5" ry="16" stroke="#FFFFFF" strokeWidth="2" fill="none" />
        <text
          x="70"
          y="53"
          fill="#FFFFFF"
          fontFamily="Fraunces, Georgia, serif"
          fontSize="46"
          fontWeight="700"
          letterSpacing="-0.5"
        >
          Keane
        </text>
        <text
          x="72"
          y="80"
          fill="#FDE047"
          fontFamily="DM Sans, sans-serif"
          fontSize="16.5"
          fontWeight="800"
          letterSpacing="3.2"
        >
          MONOPOLY BUSINESS
        </text>
      </svg>
    </div>
  );
}
