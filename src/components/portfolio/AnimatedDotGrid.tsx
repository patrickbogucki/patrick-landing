"use client";

import { useEffect, useRef } from "react";

interface AnimatedDotGridProps {
  variant?: "hero" | "projects";
  spacing?: number;
  className?: string;
  onReady?: () => void;
}

const TAU = Math.PI * 2;
const COS_16 = Math.cos((16 * Math.PI) / 180);
const SIN_16 = Math.sin((16 * Math.PI) / 180);

const NEUTRAL_BUCKETS = 10;
const ACID_BUCKETS = 6;
const TOTAL_BUCKETS = NEUTRAL_BUCKETS + ACID_BUCKETS;

function buildStyles(isHero: boolean): string[] {
  const styles: string[] = [];
  const minNeutral = isHero ? 0.055 : 0.038;
  const maxNeutral = isHero ? 0.27 : 0.175;
  for (let i = 0; i < NEUTRAL_BUCKETS; i++) {
    const t = i / (NEUTRAL_BUCKETS - 1);
    const alpha = minNeutral + (maxNeutral - minNeutral) * t;
    styles.push(`rgba(244, 244, 242, ${alpha.toFixed(3)})`);
  }

  const minAcid = isHero ? 0.14 : 0.1;
  const maxAcid = isHero ? 0.56 : 0.36;
  for (let i = 0; i < ACID_BUCKETS; i++) {
    const t = i / (ACID_BUCKETS - 1);
    const alpha = minAcid + (maxAcid - minAcid) * t;
    styles.push(`rgba(57, 255, 20, ${alpha.toFixed(3)})`);
  }

  return styles;
}

function hash2D(col: number, row: number): number {
  const n = Math.sin(col * 127.1 + row * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

export function AnimatedDotGrid({
  variant = "hero",
  spacing = 12,
  className,
  onReady,
}: AnimatedDotGridProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const isHero = variant === "hero";
    const styles = buildStyles(isHero);
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(pointer: fine)");

    let reducedMotion = motionQuery.matches;
    let finePointer = pointerQuery.matches;
    let isVisible = true;
    let isTabVisible = document.visibilityState !== "hidden";
    let hasNotifiedReady = false;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rectLeft = 0;
    let rectTop = 0;

    // Reusable flat buffers per bucket: [x0, y0, r0, x1, y1, r1, ...]
    const bucketData: number[][] = Array.from({ length: TOTAL_BUCKETS }, () => []);
    const bucketLengths = new Int32Array(TOTAL_BUCKETS);

    // Precomputed per-grid-cell random phases to avoid calling Math.sin hash every frame
    let cols = 0;
    let rows = 0;
    let dotSeeds = new Float32Array(0);

    // Pointer state in viewport coordinates, converted to canvas-local on draw
    let pointerViewportX = -9999;
    let pointerViewportY = -9999;
    let pointerActive = false;
    let smoothPtrX = -9999;
    let smoothPtrY = -9999;
    let smoothPtrStrength = 0;

    let rafId: number | null = null;
    let lastNow = 0;
    let elapsed = 0;

    const updateRect = () => {
      const r = canvas.getBoundingClientRect();
      rectLeft = r.left;
      rectTop = r.top;
      return r;
    };

    const syncSize = () => {
      const r = updateRect();
      const nextW = Math.max(1, Math.round(r.width));
      const nextH = Math.max(1, Math.round(r.height));
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);

      if (nextW === width && nextH === height && nextDpr === dpr) return;

      width = nextW;
      height = nextH;
      dpr = nextDpr;

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = Math.ceil(width / spacing) + 2;
      rows = Math.ceil(height / spacing) + 2;
      const total = cols * rows;
      dotSeeds = new Float32Array(total);
      for (let row = 0; row < rows; row++) {
        const rowOffset = row * cols;
        for (let col = 0; col < cols; col++) {
          dotSeeds[rowOffset + col] = hash2D(col, row);
        }
      }
    };

    const drawStaticFrame = () => {
      if (width <= 0 || height <= 0) return;
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = isHero
        ? "rgba(244, 244, 242, 0.11)"
        : "rgba(244, 244, 242, 0.07)";
      ctx.beginPath();
      const offset = spacing * 0.5;
      const r = 1;
      for (let row = 0; row < rows; row++) {
        const y = row * spacing + offset;
        if (y > height + spacing) break;
        for (let col = 0; col < cols; col++) {
          const x = col * spacing + offset;
          if (x > width + spacing) break;
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, TAU);
        }
      }
      ctx.fill();

      if (!hasNotifiedReady) {
        hasNotifiedReady = true;
        onReadyRef.current?.();
      }
    };

    const drawAnimatedFrame = (dt: number) => {
      if (width <= 0 || height <= 0) return;

      elapsed += dt;
      const t = elapsed;

      // Smooth pointer tracking
      const targetStrength = pointerActive ? 1 : 0;
      const ptrEase = 1 - Math.exp(-dt * 12);
      smoothPtrStrength += (targetStrength - smoothPtrStrength) * ptrEase;

      if (pointerActive) {
        const localX = pointerViewportX - rectLeft;
        const localY = pointerViewportY - rectTop;
        if (smoothPtrX < -5000) {
          smoothPtrX = localX;
          smoothPtrY = localY;
        } else {
          smoothPtrX += (localX - smoothPtrX) * ptrEase;
          smoothPtrY += (localY - smoothPtrY) * ptrEase;
        }
      }

      bucketLengths.fill(0);

      const offset = spacing * 0.5;
      const ptrRadius = 148;
      const ptrRadiusSq = ptrRadius * ptrRadius;
      const hasPointerGlow = smoothPtrStrength > 0.015;
      const baseRadius = isHero ? 0.92 : 0.84;
      const maxRadiusBoost = isHero ? 0.95 : 0.72;

      for (let row = 0; row < rows; row++) {
        const baseY = row * spacing + offset;
        if (baseY > height + spacing) break;
        const rowOffset = row * cols;

        for (let col = 0; col < cols; col++) {
          const baseX = col * spacing + offset;
          if (baseX > width + spacing) break;

          const seed = dotSeeds[rowOffset + col];
          const phase = seed * TAU;

          // Primary wavefront aligned parallel to the -16deg kinetic split
          const u = baseX * COS_16 + baseY * SIN_16;
          const v = -baseX * SIN_16 + baseY * COS_16;

          const diagWave = 0.5 + 0.5 * Math.sin(u * 0.0145 - t * 1.65);
          const crossWave = 0.5 + 0.5 * Math.sin(v * 0.011 + t * 0.72 + diagWave * 0.8);
          const shimmer = 0.5 + 0.5 * Math.sin(t * 1.15 + phase);

          // Combine waves into normalized energy [0..1]
          let energy = diagWave * 0.52 + crossWave * 0.26 + shimmer * 0.22;

          // Subtle gentle orbital micro-drift on non-reduced motion
          let dx = Math.sin(t * 0.8 + phase) * 0.55;
          let dy = Math.cos(t * 0.68 + phase * 1.3) * 0.55;

          let acidAmount = 0;
          // Sparse telemetry acid-green glints riding wave crests
          if (seed > 0.972 && energy > 0.62) {
            acidAmount = Math.min(1, (energy - 0.62) / 0.34);
          }

          // Interactive cursor magnetic lens + acid tint
          if (hasPointerGlow) {
            const rx = baseX - smoothPtrX;
            const ry = baseY - smoothPtrY;
            const distSq = rx * rx + ry * ry;
            if (distSq < ptrRadiusSq && distSq > 0.001) {
              const dist = Math.sqrt(distSq);
              const k = 1 - dist / ptrRadius;
              const k2 = k * k * smoothPtrStrength;

              const push = k2 * 3.4;
              dx += (rx / dist) * push;
              dy += (ry / dist) * push;

              energy = Math.min(1, energy + k2 * 0.75);
              if (k > 0.3) {
                const cursorAcid = Math.min(1, ((k - 0.3) / 0.7) * smoothPtrStrength);
                if (cursorAcid > acidAmount) acidAmount = cursorAcid;
              }
            }
          }

          const radius = baseRadius + energy * maxRadiusBoost + acidAmount * 0.35;

          let bucket: number;
          if (acidAmount > 0.14) {
            const idx = Math.min(
              ACID_BUCKETS - 1,
              Math.floor(acidAmount * ACID_BUCKETS)
            );
            bucket = NEUTRAL_BUCKETS + idx;
          } else {
            const clamped = Math.max(0, Math.min(0.999, energy));
            bucket = Math.floor(clamped * NEUTRAL_BUCKETS);
          }

          const len = bucketLengths[bucket];
          const arr = bucketData[bucket];
          arr[len] = baseX + dx;
          arr[len + 1] = baseY + dy;
          arr[len + 2] = radius;
          bucketLengths[bucket] = len + 3;
        }
      }

      ctx.clearRect(0, 0, width, height);

      for (let b = 0; b < TOTAL_BUCKETS; b++) {
        const len = bucketLengths[b];
        if (len === 0) continue;
        const arr = bucketData[b];
        ctx.fillStyle = styles[b];
        ctx.beginPath();
        for (let i = 0; i < len; i += 3) {
          const x = arr[i];
          const y = arr[i + 1];
          const r = arr[i + 2];
          ctx.moveTo(x + r, y);
          ctx.arc(x, y, r, 0, TAU);
        }
        ctx.fill();
      }

      if (!hasNotifiedReady) {
        hasNotifiedReady = true;
        onReadyRef.current?.();
      }
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastNow = 0;
    };

    const tick = (now: number) => {
      rafId = null;
      if (reducedMotion || !isVisible || !isTabVisible) {
        lastNow = 0;
        return;
      }
      const dt = lastNow ? Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000)) : 0.016;
      lastNow = now;
      drawAnimatedFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (reducedMotion) {
        stopLoop();
        drawStaticFrame();
        return;
      }
      if (!isVisible || !isTabVisible || rafId !== null) return;
      rafId = requestAnimationFrame(tick);
    };

    syncSize();
    if (reducedMotion) {
      drawStaticFrame();
    } else {
      startLoop();
    }

    const ro = new ResizeObserver(() => {
      syncSize();
      if (reducedMotion) {
        drawStaticFrame();
      }
    });
    ro.observe(canvas);

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) {
          updateRect();
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0 }
    );
    io.observe(canvas);

    const onScroll = () => {
      if (isVisible) updateRect();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion) return;
      if (e.pointerType !== "mouse" && !finePointer) return;
      pointerViewportX = e.clientX;
      pointerViewportY = e.clientY;
      pointerActive = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState !== "hidden";
      if (isTabVisible) {
        updateRect();
        startLoop();
      } else {
        stopLoop();
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        stopLoop();
        drawStaticFrame();
      } else {
        startLoop();
      }
    };

    const onPointerTypeChange = (e: MediaQueryListEvent) => {
      finePointer = e.matches;
      if (!finePointer) pointerActive = false;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", onPointerLeave);
    window.addEventListener("blur", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibilityChange);
    motionQuery.addEventListener("change", onMotionChange);
    pointerQuery.addEventListener("change", onPointerTypeChange);

    return () => {
      stopLoop();
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", onPointerLeave);
      window.removeEventListener("blur", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      motionQuery.removeEventListener("change", onMotionChange);
      pointerQuery.removeEventListener("change", onPointerTypeChange);
    };
  }, [spacing, variant]);

  return (
    <canvas
      ref={canvasRef}
      className={className ? `dot-grid-canvas ${className}` : "dot-grid-canvas"}
      aria-hidden="true"
    />
  );
}
