import React, { useEffect, useRef, useState } from 'react';

interface SplashScreenProps {
  onComplete: () => void;
}

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface StripConfig {
  delay: number;
  speed: number;
  phase: number;
}

const CANVAS_SIZE = 320;
const STRIP_COUNT = 28;
const MAX_DROPLETS = 24;

function drawFallbackVectorW(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  const s = size / 240;
  ctx.scale(s, s);

  const grad = ctx.createLinearGradient(0, 46, 0, 194);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.6, '#F4F8FF');
  grad.addColorStop(1, '#D7E3F3');

  ctx.beginPath();
  ctx.moveTo(28, 50);
  ctx.lineTo(66, 50);
  ctx.lineTo(92, 145);
  ctx.lineTo(114, 72);
  ctx.lineTo(126, 72);
  ctx.lineTo(148, 145);
  ctx.lineTo(174, 50);
  ctx.lineTo(212, 50);
  ctx.lineTo(168, 190);
  ctx.lineTo(136, 190);
  ctx.lineTo(120, 128);
  ctx.lineTo(104, 190);
  ctx.lineTo(72, 190);
  ctx.closePath();

  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.restore();
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [fadeOut, setFadeOut] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;

    const finishSplash = () => {
      if (cancelled || completedRef.current) return;
      completedRef.current = true;
      setFadeOut(true);
      window.setTimeout(() => {
        if (!cancelled) {
          onComplete();
        }
      }, 680);
    };

    const startAnimation = (customImg: HTMLImageElement | null) => {
      if (cancelled) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      // Keep internal buffer fixed & tiny (320x320) so mobile GPUs never choke
      canvas.width = CANVAS_SIZE;
      canvas.height = CANVAS_SIZE;

      const offscreen = document.createElement('canvas');
      offscreen.width = CANVAS_SIZE;
      offscreen.height = CANVAS_SIZE;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) return;

      if (customImg) {
        const pad = CANVAS_SIZE * 0.16;
        const maxDraw = CANVAS_SIZE - pad * 2;
        const scale = Math.min(maxDraw / customImg.width, maxDraw / customImg.height);
        const dw = customImg.width * scale;
        const dh = customImg.height * scale;
        offCtx.drawImage(customImg, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dh) / 2, dw, dh);
      } else {
        drawFallbackVectorW(offCtx, CANVAS_SIZE);
      }

      const stripWidth = CANVAS_SIZE / STRIP_COUNT;
      const strips: StripConfig[] = Array.from({ length: STRIP_COUNT }, (_, i) => {
        const nx = i / STRIP_COUNT;
        const wave = Math.sin(nx * Math.PI * 5.5) * 0.18 + Math.cos(nx * Math.PI * 11) * 0.08;
        return {
          delay: Math.max(0, Math.min(0.36, 0.16 + wave + Math.abs(nx - 0.5) * 0.12)),
          speed: 0.9 + Math.abs(Math.sin(nx * 14.2)) * 0.75,
          phase: nx * 16,
        };
      });

      const droplets: Droplet[] = [];
      let spawnAccumulator = 0;

      const T_APPEAR_START = 140;
      const T_APPEAR_END = 800;
      const T_HOLD_END = 1320;
      const T_MELT_END = 2780;

      let lastNow = performance.now();
      const startTime = lastNow;

      const render = (now: number) => {
        if (cancelled) return;
        const dt = Math.min((now - lastNow) / 1000, 0.05);
        lastNow = now;
        const elapsed = now - startTime;

        ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

        if (prefersReducedMotion) {
          if (elapsed > T_APPEAR_START && elapsed < T_MELT_END) {
            const alpha =
              elapsed < T_APPEAR_END
                ? (elapsed - T_APPEAR_START) / (T_APPEAR_END - T_APPEAR_START)
                : elapsed > T_HOLD_END
                  ? 1 - (elapsed - T_HOLD_END) / (T_MELT_END - T_HOLD_END)
                  : 1;
            ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
            ctx.drawImage(offscreen, 0, 0);
            ctx.globalAlpha = 1;
          }
          if (elapsed >= T_MELT_END) {
            finishSplash();
            return;
          }
          rafId = requestAnimationFrame(render);
          return;
        }

        // 1. APPEAR
        if (elapsed >= T_APPEAR_START && elapsed < T_APPEAR_END) {
          const p = (elapsed - T_APPEAR_START) / (T_APPEAR_END - T_APPEAR_START);
          const ease = 1 - Math.pow(1 - p, 3);
          const s = 0.86 + 0.14 * ease;
          const dw = CANVAS_SIZE * s;
          ctx.globalAlpha = ease;
          ctx.drawImage(offscreen, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2, dw, dw);
          ctx.globalAlpha = 1;
        }

        // 2. HOLD
        else if (elapsed >= T_APPEAR_END && elapsed < T_HOLD_END) {
          const hp = (elapsed - T_APPEAR_END) / (T_HOLD_END - T_APPEAR_END);
          const s = 1 + Math.sin(hp * Math.PI) * 0.018;
          const dw = CANVAS_SIZE * s;
          ctx.drawImage(offscreen, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2, dw, dw);
        }

        // 3. LIGHTWEIGHT LIQUID MELT & DISSOLVE
        else if (elapsed >= T_HOLD_END && elapsed < T_MELT_END + 180) {
          const meltRaw = Math.min(1, (elapsed - T_HOLD_END) / (T_MELT_END - T_HOLD_END));
          const sec = elapsed / 1000;

          // Spawn capped droplets from the melting lower edge
          if (meltRaw < 0.82 && droplets.length < MAX_DROPLETS) {
            spawnAccumulator += dt * 28;
            while (spawnAccumulator >= 1 && droplets.length < MAX_DROPLETS) {
              spawnAccumulator -= 1;
              const colIdx = Math.floor(Math.random() * STRIP_COUNT);
              const col = strips[colIdx];
              const localT = Math.max(0, (meltRaw - col.delay * 0.6) / (1 - col.delay * 0.6));
              if (localT > 0.05) {
                droplets.push({
                  x: 68 + Math.random() * 184,
                  y: 120 + Math.pow(localT, 1.5) * 95 + Math.random() * 45,
                  vx: (Math.random() - 0.5) * 24,
                  vy: 45 + Math.random() * 85,
                  r: 2 + Math.random() * 3.2,
                  life: 0,
                  maxLife: 0.55 + Math.random() * 0.5,
                });
              }
            }
          }

          // Draw 28 smooth viscous strips (no blur filter, mobile-safe)
          for (let i = 0; i < STRIP_COUNT; i++) {
            const st = strips[i];
            const localT = Math.max(0, Math.min(1, (meltRaw - st.delay) / (1 - st.delay)));
            const easeMelt = localT * localT;
            const alpha = Math.max(0, 1 - Math.pow(localT, 1.5));
            if (alpha <= 0.01) continue;

            const sx = i * stripWidth;
            const topCrop = Math.min(CANVAS_SIZE * 0.45, easeMelt * 95 * st.speed);
            const sh = CANVAS_SIZE - topCrop;
            if (sh <= 2) continue;

            const dropY = easeMelt * 115 * st.speed;
            const stretchY = 1 + easeMelt * 0.95;
            const rippleX = Math.sin(sec * 8 + st.phase) * 2.2 * Math.sin(localT * Math.PI);

            ctx.globalAlpha = alpha;
            ctx.drawImage(
              offscreen,
              sx,
              topCrop,
              stripWidth,
              sh,
              sx + rippleX,
              topCrop + dropY,
              stripWidth * (1 + easeMelt * 0.1),
              sh * stretchY,
            );
          }
          ctx.globalAlpha = 1;
        }

        // 4. UPDATE & DRAW CAPPED DROPLETS
        if (droplets.length > 0) {
          for (let i = droplets.length - 1; i >= 0; i--) {
            const d = droplets[i];
            d.life += dt;
            if (d.life >= d.maxLife) {
              droplets.splice(i, 1);
              continue;
            }
            const lr = d.life / d.maxLife;
            d.vy += 320 * dt;
            d.x += d.vx * dt;
            d.y += d.vy * dt;

            ctx.globalAlpha = (1 - lr * lr) * 0.88;
            ctx.fillStyle = '#F2F7FF';
            ctx.beginPath();
            ctx.ellipse(d.x, d.y, d.r * 0.8, d.r * 1.65, 0, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }

        if (elapsed >= T_MELT_END + 140) {
          finishSplash();
          return;
        }

        rafId = requestAnimationFrame(render);
      };

      rafId = requestAnimationFrame(render);
    };

    const probe = new Image();
    let settled = false;

    const fallbackTimer = window.setTimeout(() => {
      if (!settled && !cancelled) {
        settled = true;
        startAnimation(null);
      }
    }, 200);

    probe.onload = () => {
      if (settled || cancelled) return;
      settled = true;
      window.clearTimeout(fallbackTimer);
      startAnimation(probe);
    };

    probe.onerror = () => {
      if (settled || cancelled) return;
      settled = true;
      window.clearTimeout(fallbackTimer);
      startAnimation(null);
    };

    probe.src = '/w-logo.png';

    return () => {
      cancelled = true;
      window.clearTimeout(fallbackTimer);
      cancelAnimationFrame(rafId);
    };
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-black transition-opacity duration-700 ease-out ${
        fadeOut ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label="Açılış ekranı"
    >
      <canvas
        ref={canvasRef}
        className="h-[min(62vw,62dvh,320px)] w-[min(62vw,62dvh,320px)]"
      />
    </div>
  );
};
