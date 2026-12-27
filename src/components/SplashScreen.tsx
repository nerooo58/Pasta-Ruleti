import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { musicPlayer } from '../audio/musicPlayer';
import { soundFX } from '../audio/soundEffects';

interface SplashScreenProps {
  onComplete: () => void;
}

type SplashStage = 'logo_w' | 'present_text' | 'notice' | 'exiting';

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  gold: boolean;
}

interface Sparkle {
  angle: number;
  radius: number;
  speed: number;
  size: number;
  phase: number;
}

interface StripConfig {
  delay: number;
  speed: number;
  phase: number;
}

const CANVAS_SIZE = 320;
const STRIP_COUNT = 24;
const MAX_DROPLETS = 22;

function drawDiamondStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  alpha: number,
  color: string,
): void {
  if (alpha <= 0.02 || r <= 0.4) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r * 0.28, y - r * 0.28);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x + r * 0.28, y + r * 0.28);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r * 0.28, y + r * 0.28);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x - r * 0.28, y - r * 0.28);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws an ornate, faceted calligraphic "W" crest in warm champagne-gold & ivory
 * directly into an offscreen 320x320 canvas once at mount (zero per-frame allocations).
 */
function drawStylizedWCrest(ctx: CanvasRenderingContext2D, size: number): void {
  ctx.save();
  const s = size / 240;
  ctx.scale(s, s);

  // 1. Delicate filigree double crest arcs flanking the emblem
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(242, 195, 73, 0.36)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(120, 120, 102, Math.PI * 0.62, Math.PI * 1.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(120, 120, 102, -Math.PI * 0.06, Math.PI * 0.38);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 232, 178, 0.22)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.arc(120, 120, 92, Math.PI * 0.68, Math.PI * 1.02);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(120, 120, 92, -Math.PI * 0.02, Math.PI * 0.32);
  ctx.stroke();

  // Side miniature diamond ornaments
  drawDiamondStar(ctx, 20, 120, 5.5, 0.72, '#F7D272');
  drawDiamondStar(ctx, 220, 120, 5.5, 0.72, '#F7D272');

  // 2. Crown diamond jewel hovering above the center apex
  const crownGrad = ctx.createLinearGradient(120, 26, 120, 52);
  crownGrad.addColorStop(0, '#FFFFFF');
  crownGrad.addColorStop(0.5, '#FFE08A');
  crownGrad.addColorStop(1, '#CE8B28');
  ctx.fillStyle = crownGrad;
  ctx.beginPath();
  ctx.moveTo(120, 27);
  ctx.lineTo(130, 39);
  ctx.lineTo(120, 51);
  ctx.lineTo(110, 39);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 252, 240, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 3. Sculpted outer W silhouette (base dark bronze bevel shadow rim)
  const traceW = () => {
    ctx.beginPath();
    ctx.moveTo(20, 52); // Left outer flared wing tip
    ctx.lineTo(68, 52); // Left inner serif shoulder
    ctx.lineTo(60, 62); // Subtle notch step
    ctx.lineTo(89, 146); // Left bottom valley inner edge
    ctx.lineTo(112, 68); // Left slope to crown peak
    ctx.lineTo(120, 58); // Sharp central crown apex
    ctx.lineTo(128, 68); // Right slope from crown peak
    ctx.lineTo(151, 146); // Right bottom valley inner edge
    ctx.lineTo(180, 62); // Right serif notch step
    ctx.lineTo(172, 52); // Right inner serif shoulder
    ctx.lineTo(220, 52); // Right outer flared wing tip
    ctx.lineTo(208, 64); // Right serif chamfer
    ctx.lineTo(166, 192); // Right outer foot
    ctx.lineTo(137, 192); // Right inner foot base
    ctx.lineTo(120, 125); // Center arch underside
    ctx.lineTo(103, 192); // Left inner foot base
    ctx.lineTo(74, 192); // Left outer foot
    ctx.lineTo(32, 64); // Left serif chamfer
    ctx.closePath();
  };

  // Rich brushed gold-ivory fill
  traceW();
  const baseGrad = ctx.createLinearGradient(30, 50, 210, 192);
  baseGrad.addColorStop(0, '#FFFDF8');
  baseGrad.addColorStop(0.28, '#FCE4A2');
  baseGrad.addColorStop(0.58, '#E6AD45');
  baseGrad.addColorStop(1, '#B3731C');
  ctx.fillStyle = baseGrad;
  ctx.fill();

  // 4. Faceted folded-ribbon overlapping depth planes
  // Inner-left ascending ribbon (deeper bronze fold)
  const leftInnerGrad = ctx.createLinearGradient(88, 190, 120, 64);
  leftInnerGrad.addColorStop(0, '#9B5F18');
  leftInnerGrad.addColorStop(0.55, '#CF8D2E');
  leftInnerGrad.addColorStop(1, '#F6CE72');
  ctx.fillStyle = leftInnerGrad;
  ctx.beginPath();
  ctx.moveTo(89, 146);
  ctx.lineTo(112, 68);
  ctx.lineTo(120, 58);
  ctx.lineTo(120, 125);
  ctx.lineTo(103, 192);
  ctx.lineTo(74, 192);
  ctx.closePath();
  ctx.fill();

  // Left outer descending ribbon (bright ivory-champagne face)
  const leftOuterGrad = ctx.createLinearGradient(24, 52, 92, 190);
  leftOuterGrad.addColorStop(0, '#FFFFFF');
  leftOuterGrad.addColorStop(0.45, '#FFF1CA');
  leftOuterGrad.addColorStop(1, '#E5AC48');
  ctx.fillStyle = leftOuterGrad;
  ctx.beginPath();
  ctx.moveTo(20, 52);
  ctx.lineTo(68, 52);
  ctx.lineTo(60, 62);
  ctx.lineTo(103, 192);
  ctx.lineTo(74, 192);
  ctx.lineTo(32, 64);
  ctx.closePath();
  ctx.fill();

  // Right outer ascending ribbon (bright pearl-gold highlight face)
  const rightOuterGrad = ctx.createLinearGradient(148, 190, 218, 52);
  rightOuterGrad.addColorStop(0, '#C9892A');
  rightOuterGrad.addColorStop(0.52, '#F7D782');
  rightOuterGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = rightOuterGrad;
  ctx.beginPath();
  ctx.moveTo(151, 146);
  ctx.lineTo(180, 62);
  ctx.lineTo(172, 52);
  ctx.lineTo(220, 52);
  ctx.lineTo(208, 64);
  ctx.lineTo(166, 192);
  ctx.lineTo(137, 192);
  ctx.closePath();
  ctx.fill();

  // Inner-right descending ribbon (folded mid-gold facet)
  const rightInnerGrad = ctx.createLinearGradient(120, 58, 152, 190);
  rightInnerGrad.addColorStop(0, '#FFEAA8');
  rightInnerGrad.addColorStop(0.65, '#DA9936');
  rightInnerGrad.addColorStop(1, '#A46519');
  ctx.fillStyle = rightInnerGrad;
  ctx.beginPath();
  ctx.moveTo(120, 58);
  ctx.lineTo(128, 68);
  ctx.lineTo(166, 192);
  ctx.lineTo(137, 192);
  ctx.lineTo(120, 125);
  ctx.closePath();
  ctx.fill();

  // 5. Crisp hairline champagne-white specular border & center ridge line
  traceW();
  ctx.lineWidth = 2.1;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(255, 249, 232, 0.92)';
  ctx.stroke();

  // Engraved golden seam lines accentuating the ribbon folds
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(46, 58);
  ctx.lineTo(88, 184);
  ctx.moveTo(194, 58);
  ctx.lineTo(152, 184);
  ctx.moveTo(120, 62);
  ctx.lineTo(120, 120);
  ctx.stroke();

  // Bottom crest accent diamond
  drawDiamondStar(ctx, 120, 206, 4.2, 0.65, '#FFE49E');

  ctx.restore();
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onComplete }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stage, setStage] = useState<SplashStage>('logo_w');
  const [presentFadingOut, setPresentFadingOut] = useState(false);
  const [noticeReady, setNoticeReady] = useState(false);
  const exitedRef = useRef(false);

  // Stage 1: Ornate Stylized W Crest Canvas Animation
  useEffect(() => {
    if (stage !== 'logo_w') return;

    let cancelled = false;
    let rafId = 0;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Tiny fixed 320x320 buffers keep mobile/tablet GPU memory & fillrate ultra-low
    canvas.width = CANVAS_SIZE;
    canvas.height = CANVAS_SIZE;

    const offscreen = document.createElement('canvas');
    offscreen.width = CANVAS_SIZE;
    offscreen.height = CANVAS_SIZE;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;
    drawStylizedWCrest(offCtx, CANVAS_SIZE);

    // Scratch buffer for crisp clipped diagonal metallic gleam (no blur)
    const gleamCanvas = document.createElement('canvas');
    gleamCanvas.width = CANVAS_SIZE;
    gleamCanvas.height = CANVAS_SIZE;
    const gleamCtx = gleamCanvas.getContext('2d');

    const stripWidth = CANVAS_SIZE / STRIP_COUNT;
    const strips: StripConfig[] = Array.from({ length: STRIP_COUNT }, (_, i) => {
      const nx = i / STRIP_COUNT;
      const wave = Math.sin(nx * Math.PI * 5.2) * 0.16 + Math.cos(nx * Math.PI * 10.5) * 0.07;
      return {
        delay: Math.max(0, Math.min(0.35, 0.15 + wave + Math.abs(nx - 0.5) * 0.12)),
        speed: 0.92 + Math.abs(Math.sin(nx * 13.8)) * 0.72,
        phase: nx * 15,
      };
    });

    const sparkles: Sparkle[] = Array.from({ length: 12 }, (_, i) => ({
      angle: (i / 12) * Math.PI * 2 + (i % 2) * 0.2,
      radius: 92 + (i % 3) * 20,
      speed: 0.42 + (i % 4) * 0.14,
      size: 3.4 + (i % 3) * 2.1,
      phase: i * 1.15,
    }));

    const droplets: Droplet[] = [];
    let spawnAccumulator = 0;

    const T_APPEAR_START = 90;
    const T_APPEAR_END = 860;
    const T_HOLD_END = 1580;
    const T_MELT_END = 2780;

    let lastNow = performance.now();
    const startTime = lastNow;

    const drawGleamStamp = (progress: number, alpha: number) => {
      if (!gleamCtx || alpha <= 0.02) return;
      gleamCtx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      gleamCtx.globalCompositeOperation = 'source-over';
      gleamCtx.drawImage(offscreen, 0, 0);

      gleamCtx.globalCompositeOperation = 'source-atop';
      const gx = -120 + progress * (CANVAS_SIZE + 240);
      const grad = gleamCtx.createLinearGradient(gx - 42, 0, gx + 42, CANVAS_SIZE * 0.65);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, `rgba(255, 252, 232, ${alpha.toFixed(2)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      gleamCtx.fillStyle = grad;
      gleamCtx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
      gleamCtx.globalCompositeOperation = 'source-over';
    };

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
          setStage('present_text');
          return;
        }
        rafId = requestAnimationFrame(render);
        return;
      }

      // 1. KINETIC APPEAR + CREST HALO RING + GLEAM
      if (elapsed >= T_APPEAR_START && elapsed < T_APPEAR_END) {
        const p = (elapsed - T_APPEAR_START) / (T_APPEAR_END - T_APPEAR_START);
        // Smooth back-out spring curve (snaps slightly past 1.0 then settles cleanly)
        const c1 = 1.45;
        const c3 = c1 + 1;
        const spring = 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2);
        const s = 0.72 + 0.28 * spring;
        const alpha = Math.min(1, p * 1.45);
        const liftY = (1 - Math.min(1, Math.pow(p, 0.6))) * 14;

        // Expanding golden halo ring
        const ringR = 54 + p * 84;
        ctx.save();
        ctx.globalAlpha = (1 - p) * 0.55;
        ctx.strokeStyle = '#F7CF6B';
        ctx.lineWidth = 2.2 * (1 - p * 0.5);
        ctx.beginPath();
        ctx.arc(CANVAS_SIZE / 2, CANVAS_SIZE / 2, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        const dw = CANVAS_SIZE * s;
        ctx.globalAlpha = alpha;
        if (p > 0.35 && gleamCtx) {
          drawGleamStamp((p - 0.35) / 0.65, 0.58);
          ctx.drawImage(gleamCanvas, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2 + liftY, dw, dw);
        } else {
          ctx.drawImage(offscreen, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2 + liftY, dw, dw);
        }
        ctx.globalAlpha = 1;
      }

      // 2. MAJESTIC HOLD + FLOATING SPARKLES + SECOND SHEEN SWEEP
      else if (elapsed >= T_APPEAR_END && elapsed < T_HOLD_END) {
        const hp = (elapsed - T_APPEAR_END) / (T_HOLD_END - T_APPEAR_END);
        const floatY = Math.sin(hp * Math.PI * 2) * 3;
        const s = 1 + Math.sin(hp * Math.PI) * 0.022;
        const dw = CANVAS_SIZE * s;

        if (gleamCtx) {
          drawGleamStamp(hp, 0.45 * Math.sin(hp * Math.PI));
          ctx.drawImage(gleamCanvas, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2 + floatY, dw, dw);
        } else {
          ctx.drawImage(offscreen, (CANVAS_SIZE - dw) / 2, (CANVAS_SIZE - dw) / 2 + floatY, dw, dw);
        }

        // Crisp twinkling 4-point golden stars around the crest
        const sec = elapsed / 1000;
        for (let i = 0; i < sparkles.length; i++) {
          const sp = sparkles[i];
          const tw = 0.5 + 0.5 * Math.sin(sec * 6.5 + sp.phase);
          const ang = sp.angle + sec * sp.speed * 0.35;
          const sx = CANVAS_SIZE / 2 + Math.cos(ang) * sp.radius;
          const sy = CANVAS_SIZE / 2 + Math.sin(ang) * sp.radius * 0.86 + floatY;
          drawDiamondStar(
            ctx,
            sx,
            sy,
            sp.size * (0.6 + tw * 0.65),
            tw * 0.88 * Math.sin(hp * Math.PI),
            i % 2 === 0 ? '#FFE69D' : '#FFFBF0',
          );
        }
      }

      // 3. GOLDEN LIQUID MELT & DISSOLVE
      else if (elapsed >= T_HOLD_END && elapsed < T_MELT_END + 160) {
        const meltRaw = Math.min(1, (elapsed - T_HOLD_END) / (T_MELT_END - T_HOLD_END));
        const sec = elapsed / 1000;

        if (meltRaw < 0.8 && droplets.length < MAX_DROPLETS) {
          spawnAccumulator += dt * 30;
          while (spawnAccumulator >= 1 && droplets.length < MAX_DROPLETS) {
            spawnAccumulator -= 1;
            const colIdx = Math.floor(Math.random() * STRIP_COUNT);
            const col = strips[colIdx];
            const localT = Math.max(0, (meltRaw - col.delay * 0.6) / (1 - col.delay * 0.6));
            if (localT > 0.04) {
              droplets.push({
                x: 56 + Math.random() * 208,
                y: 120 + Math.pow(localT, 1.45) * 95 + Math.random() * 44,
                vx: (Math.random() - 0.5) * 26,
                vy: 48 + Math.random() * 90,
                r: 1.8 + Math.random() * 3.1,
                life: 0,
                maxLife: 0.5 + Math.random() * 0.45,
                gold: droplets.length % 2 === 0,
              });
            }
          }
        }

        for (let i = 0; i < STRIP_COUNT; i++) {
          const st = strips[i];
          const localT = Math.max(0, Math.min(1, (meltRaw - st.delay) / (1 - st.delay)));
          const easeMelt = localT * localT;
          const alpha = Math.max(0, 1 - Math.pow(localT, 1.45));
          if (alpha <= 0.01) continue;

          const sx = i * stripWidth;
          const topCrop = Math.min(CANVAS_SIZE * 0.46, easeMelt * 98 * st.speed);
          const sh = CANVAS_SIZE - topCrop;
          if (sh <= 2) continue;

          const dropY = easeMelt * 118 * st.speed;
          const stretchY = 1 + easeMelt * 0.92;
          const rippleX = Math.sin(sec * 8.2 + st.phase) * 2.2 * Math.sin(localT * Math.PI);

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

      // 4. UPDATE & DRAW GOLDEN DROPLETS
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
          ctx.fillStyle = d.gold ? '#F5CA62' : '#FFF7E4';
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r * 0.78, d.r * 1.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      if (elapsed >= T_MELT_END + 140) {
        setStage('present_text');
        return;
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [stage]);

  // Stage 2: "palmwero sunar" animated reveal -> smooth darken out -> Stage 3 Notice
  useEffect(() => {
    if (stage !== 'present_text') return;
    setPresentFadingOut(false);

    const fadeOutTimer = window.setTimeout(() => {
      setPresentFadingOut(true);
    }, 1750);

    const nextStageTimer = window.setTimeout(() => {
      setNoticeReady(false);
      setStage('notice');
    }, 2480);

    return () => {
      window.clearTimeout(fadeOutTimer);
      window.clearTimeout(nextStageTimer);
    };
  }, [stage]);

  // Guard against accidental immediate dismissal right as the warning notice appears
  useEffect(() => {
    if (stage !== 'notice') return;
    const armTimer = window.setTimeout(() => {
      setNoticeReady(true);
    }, 320);
    return () => window.clearTimeout(armTimer);
  }, [stage]);

  const dismissNotice = useCallback(() => {
    if (stage !== 'notice' || !noticeReady || exitedRef.current) return;
    exitedRef.current = true;
    musicPlayer.unlock();
    soundFX.playClick();
    setStage('exiting');
    window.setTimeout(() => {
      onComplete();
    }, 520);
  }, [stage, noticeReady, onComplete]);

  useEffect(() => {
    if (stage !== 'notice') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space' || e.code === 'Escape') {
        e.preventDefault();
        dismissNotice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [stage, dismissNotice]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center bg-[#060403] transition-opacity duration-500 ease-out ${
        stage === 'exiting' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
      aria-label="Açılış ekranı"
    >
      {/* Subtle warm radial stage vignette (no blur filters, low-GPU safe) */}
      <div
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          opacity: stage === 'present_text' && presentFadingOut ? 0 : 1,
          background:
            stage === 'logo_w'
              ? 'radial-gradient(circle at 50% 50%, rgba(242,195,73,0.12) 0%, rgba(26,15,9,0.5) 40%, rgba(6,4,3,1) 78%)'
              : stage === 'present_text'
                ? 'radial-gradient(circle at 50% 48%, rgba(212,138,44,0.14) 0%, rgba(20,12,7,0.48) 44%, rgba(6,4,3,1) 80%)'
                : 'radial-gradient(circle at 50% 46%, rgba(196,120,38,0.13) 0%, rgba(22,12,8,0.72) 52%, rgba(6,4,3,1) 92%)',
        }}
      />

      {/* STAGE 1: Ornate Stylized W Crest Canvas */}
      {stage === 'logo_w' && (
        <canvas
          ref={canvasRef}
          className="relative z-10 h-[min(64vw,64dvh,320px)] w-[min(64vw,64dvh,320px)]"
        />
      )}

      {/* STAGE 2: "palmwero sunar" Animated Reveal & Darken Out */}
      {stage === 'present_text' && (
        <div
          className={`relative z-10 flex flex-col items-center justify-center px-6 text-center ${
            presentFadingOut ? 'animate-splash-present-out' : 'animate-splash-present-in'
          }`}
        >
          <p className="font-display bg-gradient-to-b from-[#FFFDF7] via-[#FFE29A] to-[#D99632] bg-clip-text text-[clamp(34px,7vw,56px)] leading-none font-bold tracking-[0.14em] text-transparent lowercase drop-shadow-[0_6px_18px_rgba(242,195,73,0.22)]">
            palmwero
          </p>
          <div className="animate-splash-line-expand my-2.5 h-[2px] w-28 origin-center rounded-full bg-gradient-to-r from-transparent via-[#F2C349]/85 to-transparent sm:w-36" />
          <p className="font-body text-[clamp(14px,2.6vw,19px)] font-extrabold tracking-[0.34em] text-[#DFC29B] lowercase">
            sunar
          </p>
        </div>
      )}

      {/* STAGE 3: Touch-to-Continue AI / Bug Notice Screen */}
      {(stage === 'notice' || stage === 'exiting') && (
        <button
          type="button"
          onClick={dismissNotice}
          aria-label="Uyarıyı kapat ve devam et"
          className="animate-splash-notice-in relative z-10 flex h-full w-full cursor-pointer flex-col items-center justify-center px-5 py-6 text-center focus:outline-none"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#E6C078]/45 bg-[#160D09]/92 px-6 py-6 shadow-[0_22px_56px_rgba(0,0,0,0.78)] sm:px-8 sm:py-7">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#F2C349]/50 bg-[#2C1B10] text-[#F7CA5C] shadow-inner">
              <AlertTriangle className="h-6 w-6" strokeWidth={2.3} />
            </div>

            <h2 className="font-display mt-3.5 text-lg font-bold tracking-wide text-[#FFF3DC] sm:text-xl">
              Bilgilendirme
            </h2>

            <p className="font-body mt-3 text-sm leading-relaxed font-semibold text-balance text-[#EAD4B6] sm:text-[15px]">
              Bu oyun yapay zeka ile yapılmıştır çeşitli buglar bulunabilir, hata bulduysanız youtube kanalım üzerinden bana bildirebilirsiniz.
            </p>

            <div className="mx-auto my-4 h-px w-24 bg-gradient-to-r from-transparent via-[#E6C078]/45 to-transparent" />

            <p className="font-display text-xs font-bold tracking-wider text-[#F2C349]/90 sm:text-[13px]">
              youtube.com/@palmwero
            </p>
          </div>

          <p className="animate-splash-tap-breathe font-display mt-6 text-xs font-bold tracking-[0.14em] text-[#FFE2A8]/90 uppercase sm:text-sm">
            Devam etmek için ekrana dokun
          </p>
        </button>
      )}
    </div>
  );
};
