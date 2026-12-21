import { useEffect, useRef } from 'react';
import { playDieBounce } from '../game/audio';

interface PhysicsDiceTrayProps {
  dice: [number, number];
  rollTrigger: number;
  canRoll: boolean;
  onRoll: () => void;
  onRollComplete?: () => void;
}

interface DieBody {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  targetValue: number;
  bounces: number;
  settled: boolean;
  targetX: number;
  targetY: number;
  targetZRot: number;
}

const DIE_SIZE = 44;
const HALF = DIE_SIZE / 2;
const GRAVITY = 1050;
const BOUNCE_DAMP = 0.46;
const WALL_DAMP = 0.58;
const TRAY_HALF_W = 140;
const TRAY_HALF_H = 32;

const PIPS: Record<number, Array<[number, number]>> = {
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

// Standard casino orientation: 1 opposite 6, 2 opposite 5, 3 opposite 4
// Base cube faces:
//   Front (+Z): 1, Back (-Z): 6
//   Right (+X): 3, Left (-X): 4
//   Top   (-Y): 2, Bottom (+Y): 5
// Target Euler angles (degrees) to bring each face cleanly to the front (+Z):
const FACE_TARGET_ANGLES: Record<number, { rx: number; ry: number }> = {
  1: { rx: 0, ry: 0 },
  6: { rx: 0, ry: 180 },
  3: { rx: 0, ry: -90 },
  4: { rx: 0, ry: 90 },
  2: { rx: -90, ry: 0 },
  5: { rx: 90, ry: 0 },
};

function nearestMultipleAngle(current: number, target: number): number {
  const diff = ((target - current) % 360 + 540) % 360 - 180;
  return current + diff;
}

function CubeFace({
  value,
  transform,
  shade = 0,
}: {
  value: number;
  transform: string;
  shade?: number;
}) {
  const dots = PIPS[value];
  const isRed = value === 1 || value === 4;
  const pipPx = value === 1 ? 10 : 7.5;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        borderRadius: 9,
        background:
          shade > 0
            ? 'linear-gradient(145deg, #EEF2F6 0%, #D9E2EA 62%, #BFCAD5 100%)'
            : 'linear-gradient(145deg, #FFFFFF 0%, #F5F7F9 56%, #D6DFE7 100%)',
        border: '1px solid rgba(100,116,139,0.52)',
        boxShadow:
          'inset 0 2px 3px rgba(255,255,255,0.95), inset 0 -3px 5px rgba(71,85,105,0.22)',
        transform,
        backfaceVisibility: 'hidden',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: '6%',
          borderRadius: 6,
          background:
            'radial-gradient(circle at 26% 20%, rgba(255,255,255,0.9) 0%, rgba(255,255,255,0) 54%)',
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
            width: pipPx,
            height: pipPx,
            transform: 'translate(-50%, -50%)',
            borderRadius: '9999px',
            background: isRed
              ? 'radial-gradient(circle at 38% 30%, #7F1D1D 0%, #DC2626 56%, #EF4444 100%)'
              : 'radial-gradient(circle at 38% 30%, #020617 0%, #1E293B 62%, #334155 100%)',
            boxShadow:
              'inset 0 1.4px 2px rgba(0,0,0,0.55), 0 0.75px 0 rgba(255,255,255,0.85)',
          }}
        />
      ))}
    </div>
  );
}

function Real3DDie({
  dieRef,
  shadowRef,
  initialValue,
  initialX,
  initialRotZ,
}: {
  dieRef: React.RefObject<HTMLDivElement | null>;
  shadowRef: React.RefObject<HTMLDivElement | null>;
  initialValue: number;
  initialX: number;
  initialRotZ: number;
}) {
  const angle = FACE_TARGET_ANGLES[Math.min(6, Math.max(1, initialValue))];

  return (
    <div
      style={{
        position: 'absolute',
        left: '50%',
        top: '50%',
        width: DIE_SIZE,
        height: DIE_SIZE,
        marginLeft: -HALF,
        marginTop: -HALF,
        pointerEvents: 'none',
      }}
    >
      {/* Dynamic grounded contact shadow */}
      <div
        ref={shadowRef}
        style={{
          position: 'absolute',
          left: -4,
          right: -4,
          top: 4,
          bottom: -6,
          borderRadius: 12,
          background:
            'radial-gradient(ellipse at center, rgba(1,16,30,0.72) 0%, rgba(1,16,30,0.28) 55%, rgba(1,16,30,0) 78%)',
          transform: `translate3d(${initialX}px, 4px, 0) scale(1)`,
          opacity: 0.65,
          filter: 'blur(3px)',
          willChange: 'transform, opacity',
        }}
        aria-hidden="true"
      />

      {/* True 3D tumbling ivory cube with opaque inner core (no gaps between edges while spinning) */}
      <div
        ref={dieRef}
        style={{
          position: 'relative',
          width: DIE_SIZE,
          height: DIE_SIZE,
          transformStyle: 'preserve-3d',
          transform: `translate3d(${initialX}px, 0px, 0px) rotateZ(${initialRotZ}deg) rotateX(${angle.rx}deg) rotateY(${angle.ry}deg)`,
          willChange: 'transform',
        }}
      >
        {/* Solid inner ivory core so edges never look hollow at 45° */}
        <div
          style={{
            position: 'absolute',
            inset: 2,
            borderRadius: 6,
            background: '#CBD5E1',
            transform: 'translateZ(0px)',
          }}
        />
        <CubeFace value={1} transform={`translateZ(${HALF}px)`} />
        <CubeFace value={6} shade={1} transform={`rotateY(180deg) translateZ(${HALF}px)`} />
        <CubeFace value={3} shade={1} transform={`rotateY(90deg) translateZ(${HALF}px)`} />
        <CubeFace value={4} shade={1} transform={`rotateY(-90deg) translateZ(${HALF}px)`} />
        <CubeFace value={2} shade={1} transform={`rotateX(90deg) translateZ(${HALF}px)`} />
        <CubeFace value={5} shade={1} transform={`rotateX(-90deg) translateZ(${HALF}px)`} />
      </div>
    </div>
  );
}

export function PhysicsDiceTray({
  dice,
  rollTrigger,
  canRoll,
  onRoll,
  onRollComplete,
}: PhysicsDiceTrayProps) {
  const trayRef = useRef<HTMLButtonElement | null>(null);
  const die0Ref = useRef<HTMLDivElement | null>(null);
  const die1Ref = useRef<HTMLDivElement | null>(null);
  const shadow0Ref = useRef<HTMLDivElement | null>(null);
  const shadow1Ref = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTriggerRef = useRef<number>(rollTrigger);
  const completeCalledRef = useRef<boolean>(false);
  const onRollCompleteRef = useRef(onRollComplete);

  useEffect(() => {
    onRollCompleteRef.current = onRollComplete;
  }, [onRollComplete]);

  const applyBodyToDOM = (
    body: DieBody,
    dieEl: HTMLDivElement | null,
    shadowEl: HTMLDivElement | null
  ) => {
    if (dieEl) {
      const zLift = Math.max(0, body.z);
      const depthScale = 1 + zLift / 220;
      dieEl.style.transform = `translate3d(${body.x.toFixed(1)}px, ${(
        body.y - zLift * 0.42
      ).toFixed(1)}px, ${zLift.toFixed(1)}px) scale(${depthScale.toFixed(
        3
      )}) rotateZ(${body.rz.toFixed(1)}deg) rotateX(${body.rx.toFixed(
        1
      )}deg) rotateY(${body.ry.toFixed(1)}deg)`;
    }
    if (shadowEl) {
      const zLift = Math.max(0, body.z);
      const shadowScale = Math.max(0.55, 1 - zLift / 160);
      const shadowOpacity = Math.max(0.14, 0.68 - zLift / 140);
      shadowEl.style.transform = `translate3d(${(
        body.x + zLift * 0.14
      ).toFixed(1)}px, ${(body.y + 4 + zLift * 0.1).toFixed(1)}px, 0) scale(${shadowScale.toFixed(
        3
      )})`;
      shadowEl.style.opacity = shadowOpacity.toFixed(2);
    }
  };

  // Snap neatly to provided dice when idle (no new roll triggered)
  useEffect(() => {
    if (rollTrigger !== lastTriggerRef.current) return;
    const a0 = FACE_TARGET_ANGLES[Math.min(6, Math.max(1, dice[0]))];
    const a1 = FACE_TARGET_ANGLES[Math.min(6, Math.max(1, dice[1]))];
    applyBodyToDOM(
      {
        x: -34,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: a0.rx,
        ry: a0.ry,
        rz: -6,
        vrx: 0,
        vry: 0,
        vrz: 0,
        targetValue: dice[0],
        bounces: 0,
        settled: true,
        targetX: -34,
        targetY: 0,
        targetZRot: -6,
      },
      die0Ref.current,
      shadow0Ref.current
    );
    applyBodyToDOM(
      {
        x: 34,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: a1.rx,
        ry: a1.ry,
        rz: 5,
        vrx: 0,
        vry: 0,
        vrz: 0,
        targetValue: dice[1],
        bounces: 0,
        settled: true,
        targetX: 34,
        targetY: 0,
        targetZRot: 5,
      },
      die1Ref.current,
      shadow1Ref.current
    );
  }, [dice, rollTrigger]);

  // Trigger genuine physics toss when rollTrigger increments
  useEffect(() => {
    if (rollTrigger === lastTriggerRef.current) return;
    lastTriggerRef.current = rollTrigger;
    completeCalledRef.current = false;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      const a0 = FACE_TARGET_ANGLES[Math.min(6, Math.max(1, dice[0]))];
      const a1 = FACE_TARGET_ANGLES[Math.min(6, Math.max(1, dice[1]))];
      applyBodyToDOM(
        {
          x: -34,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: a0.rx,
          ry: a0.ry,
          rz: -6,
          vrx: 0,
          vry: 0,
          vrz: 0,
          targetValue: dice[0],
          bounces: 0,
          settled: true,
          targetX: -34,
          targetY: 0,
          targetZRot: -6,
        },
        die0Ref.current,
        shadow0Ref.current
      );
      applyBodyToDOM(
        {
          x: 34,
          y: 0,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: a1.rx,
          ry: a1.ry,
          rz: 5,
          vrx: 0,
          vry: 0,
          vrz: 0,
          targetValue: dice[1],
          bounces: 0,
          settled: true,
          targetX: 34,
          targetY: 0,
          targetZRot: 5,
        },
        die1Ref.current,
        shadow1Ref.current
      );
      onRollCompleteRef.current?.();
      return;
    }

    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const dir = Math.random() > 0.5 ? 1 : -1;
    const trayRect = trayRef.current?.getBoundingClientRect();
    const trayHalfW = trayRect ? Math.max(96, trayRect.width / 2 - 22) : TRAY_HALF_W;
    const trayHalfH = trayRect ? Math.max(24, trayRect.height / 2 - 20) : TRAY_HALF_H;

    const bodies: [DieBody, DieBody] = [
      {
        x: -dir * rand(72, 108),
        y: rand(-18, -6),
        z: rand(44, 62),
        vx: dir * rand(210, 310),
        vy: rand(45, 115),
        vz: rand(210, 290),
        rx: rand(0, 360),
        ry: rand(0, 360),
        rz: rand(-90, 90),
        vrx: rand(680, 980) * (Math.random() > 0.5 ? 1 : -1),
        vry: rand(620, 920) * (Math.random() > 0.5 ? 1 : -1),
        vrz: rand(240, 420) * dir,
        targetValue: Math.min(6, Math.max(1, dice[0])),
        bounces: 0,
        settled: false,
        targetX: -32 + rand(-7, 5),
        targetY: rand(-5, 5),
        targetZRot: rand(-11, 6),
      },
      {
        x: -dir * rand(42, 82),
        y: rand(6, 20),
        z: rand(52, 74),
        vx: dir * rand(180, 290),
        vy: rand(-120, -45),
        vz: rand(250, 330),
        rx: rand(0, 360),
        ry: rand(0, 360),
        rz: rand(-90, 90),
        vrx: rand(720, 1040) * (Math.random() > 0.5 ? 1 : -1),
        vry: rand(580, 940) * (Math.random() > 0.5 ? 1 : -1),
        vrz: rand(-420, -240) * dir,
        targetValue: Math.min(6, Math.max(1, dice[1])),
        bounces: 0,
        settled: false,
        targetX: 32 + rand(-5, 7),
        targetY: rand(-5, 5),
        targetZRot: rand(-6, 12),
      },
    ];

    let startMs = performance.now();
    let lastMs = startMs;

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - lastMs) / 1000);
      lastMs = now;
      const elapsed = (now - startMs) / 1000;

      // Die-to-die elastic collision inside the tray
      const dx = bodies[1].x - bodies[0].x;
      const dy = bodies[1].y - bodies[0].y;
      const dz = bodies[1].z - bodies[0].z;
      const dist = Math.hypot(dx, dy);
      const minDist = DIE_SIZE * 1.06;
      if (dist > 0.01 && dist < minDist && Math.abs(dz) < DIE_SIZE * 0.9) {
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = (minDist - dist) * 0.5;
        bodies[0].x -= nx * overlap;
        bodies[0].y -= ny * overlap;
        bodies[1].x += nx * overlap;
        bodies[1].y += ny * overlap;

        const rvx = bodies[1].vx - bodies[0].vx;
        const rvy = bodies[1].vy - bodies[0].vy;
        const relVel = rvx * nx + rvy * ny;
        if (relVel < 0) {
          const impulse = -0.78 * relVel;
          bodies[0].vx -= nx * impulse;
          bodies[0].vy -= ny * impulse;
          bodies[1].vx += nx * impulse;
          bodies[1].vy += ny * impulse;
          // Kick realistic angular deflection on clack
          bodies[0].vrx += rand(-180, 180);
          bodies[1].vry += rand(-180, 180);
          if (Math.abs(relVel) > 65) {
            playDieBounce(Math.min(1, Math.abs(relVel) / 280), true);
          }
        }
      }

      for (const b of bodies) {
        if (elapsed < 0.92) {
          // Free-flight physics phase
          b.vz -= GRAVITY * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.z += b.vz * dt;
          b.rx += b.vrx * dt;
          b.ry += b.vry * dt;
          b.rz += b.vrz * dt;

          // Tray wall rebounds
          if (b.x > trayHalfW - HALF) {
            b.x = trayHalfW - HALF;
            b.vx = -Math.abs(b.vx) * WALL_DAMP;
            b.vrz = -b.vrz * 0.7;
            if (Math.abs(b.vx) > 45) playDieBounce(Math.abs(b.vx) / 280);
          } else if (b.x < -trayHalfW + HALF) {
            b.x = -trayHalfW + HALF;
            b.vx = Math.abs(b.vx) * WALL_DAMP;
            b.vrz = -b.vrz * 0.7;
            if (Math.abs(b.vx) > 45) playDieBounce(Math.abs(b.vx) / 280);
          }

          if (b.y > trayHalfH - HALF * 0.55) {
            b.y = trayHalfH - HALF * 0.55;
            b.vy = -Math.abs(b.vy) * WALL_DAMP;
            if (Math.abs(b.vy) > 45) playDieBounce(Math.abs(b.vy) / 260);
          } else if (b.y < -trayHalfH + HALF * 0.55) {
            b.y = -trayHalfH + HALF * 0.55;
            b.vy = Math.abs(b.vy) * WALL_DAMP;
            if (Math.abs(b.vy) > 45) playDieBounce(Math.abs(b.vy) / 260);
          }

          // Floor bounce + friction + spin loss
          if (b.z <= 0) {
            b.z = 0;
            const impact = Math.abs(b.vz);
            if (impact > 42) {
              b.vz = impact * BOUNCE_DAMP;
              b.bounces += 1;
              b.vx *= 0.74;
              b.vy *= 0.74;
              b.vrx *= 0.68;
              b.vry *= 0.68;
              b.vrz *= 0.72;
              playDieBounce(Math.min(1, impact / 320));
            } else {
              b.vz = 0;
              b.vx *= 0.86;
              b.vy *= 0.86;
              b.vrx *= 0.82;
              b.vry *= 0.82;
              b.vrz *= 0.82;
            }
          }
        } else {
          // Smooth damped settle onto the EXACT rolled face orientation & natural rest spot
          const ease = 1 - Math.exp(-dt * 12);
          const faceAngles = FACE_TARGET_ANGLES[b.targetValue];
          const destRx = nearestMultipleAngle(b.rx, faceAngles.rx);
          const destRy = nearestMultipleAngle(b.ry, faceAngles.ry);
          b.x += (b.targetX - b.x) * ease;
          b.y += (b.targetY - b.y) * ease;
          b.z += (0 - b.z) * ease;
          b.rx += (destRx - b.rx) * ease;
          b.ry += (destRy - b.ry) * ease;
          b.rz += (b.targetZRot - b.rz) * ease;
        }
      }

      applyBodyToDOM(bodies[0], die0Ref.current, shadow0Ref.current);
      applyBodyToDOM(bodies[1], die1Ref.current, shadow1Ref.current);

      if (elapsed < 1.38) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        // Snap exact final orientation and notify game
        for (const b of bodies) {
          const faceAngles = FACE_TARGET_ANGLES[b.targetValue];
          b.x = b.targetX;
          b.y = b.targetY;
          b.z = 0;
          b.rx = faceAngles.rx;
          b.ry = faceAngles.ry;
          b.rz = b.targetZRot;
        }
        applyBodyToDOM(bodies[0], die0Ref.current, shadow0Ref.current);
        applyBodyToDOM(bodies[1], die1Ref.current, shadow1Ref.current);
        rafRef.current = null;
        if (!completeCalledRef.current) {
          completeCalledRef.current = true;
          onRollCompleteRef.current?.();
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [dice, rollTrigger]);

  return (
    <button
      ref={trayRef}
      type="button"
      onClick={canRoll ? onRoll : undefined}
      disabled={!canRoll}
      aria-label={
        canRoll
          ? 'Roll the dice'
          : `Dice showing ${dice[0]} and ${dice[1]}`
      }
      className={`dice-tray-felt relative w-full flex-1 min-h-[84px] max-h-[290px] rounded-2xl overflow-hidden flex items-center justify-center transition-colors ${
        canRoll ? 'cursor-pointer hover:brightness-105' : 'cursor-default'
      }`}
      style={{ perspective: '420px', perspectiveOrigin: '50% 42%' }}
    >
      {/* Subtle left/right neon roll guide arrows like reference */}
      <span
        className={`absolute left-3 text-base font-black transition-opacity ${
          canRoll ? 'text-[#4ADE80] opacity-100' : 'text-white/15'
        }`}
        aria-hidden="true"
      >
        ▶
      </span>
      <span
        className={`absolute right-3 text-base font-black transition-opacity ${
          canRoll ? 'text-[#4ADE80] opacity-100' : 'text-white/15'
        }`}
        aria-hidden="true"
      >
        ◀
      </span>

      {/* Accessibility labels reflecting live settled die values */}
      <span className="sr-only">
        Die showing {dice[0]}, Die showing {dice[1]}
      </span>

      {/* Physics rolling arena */}
      <div
        className="relative w-full h-full"
        style={{ transformStyle: 'preserve-3d' }}
      >
        <Real3DDie
          dieRef={die0Ref}
          shadowRef={shadow0Ref}
          initialValue={dice[0]}
          initialX={-34}
          initialRotZ={-6}
        />
        <Real3DDie
          dieRef={die1Ref}
          shadowRef={shadow1Ref}
          initialValue={dice[1]}
          initialX={34}
          initialRotZ={5}
        />
      </div>
    </button>
  );
}
