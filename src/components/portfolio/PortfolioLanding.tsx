"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, ChevronsDown } from "lucide-react";
import { AnimatedDotGrid } from "./AnimatedDotGrid";
import { ChamferButton } from "./ChamferButton";
import { ProjectCard, type PortfolioProject } from "./ProjectCard";

interface ContactLink {
  id: string;
  label: string;
  href: string;
  isExternal: boolean;
}

const CONTACT_LINKS: ContactLink[] = [
  {
    id: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/patrick-bogucki-5095b81b/?originalSubdomain=ca",
    isExternal: true,
  },
  {
    id: "email",
    label: "Email",
    href: "mailto:patrickbogucki@gmail.com",
    isExternal: false,
  },
  {
    id: "github",
    label: "GitHub",
    href: "https://github.com/patrickbogucki",
    isExternal: true,
  },
];

const TAN_16 = 0.28674538575; // tan(16deg)
const WIDE_BREAKPOINT = 820;

interface RectBox {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Measurements {
  width: number;
  heroHeight: number;
  pivotY: number;
  fontSize: number;
  baseW: number;
  baseH: number;
  projX: number;
  projY: number;
  projW: number;
  projH: number;
  maxScroll: number;
  wide: boolean;
  buttons: RectBox[];
}

interface SpringVal {
  value: number;
  velocity: number;
}

function stepSpring(
  state: SpringVal,
  target: number,
  stiffness: number,
  damping: number,
  dt: number,
  epsilon = 0.05
): boolean {
  const force = (target - state.value) * stiffness;
  const accel = force - state.velocity * damping;
  state.velocity += accel * dt;
  state.value += state.velocity * dt;

  if (Math.abs(target - state.value) < epsilon && Math.abs(state.velocity) < epsilon) {
    state.value = target;
    state.velocity = 0;
    return false;
  }
  return true;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface PortfolioLandingProps {
  projects: PortfolioProject[];
}

export function PortfolioLanding({ projects }: PortfolioLandingProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const heroRef = useRef<HTMLElement>(null);
  const darkLayerRef = useRef<HTMLDivElement>(null);
  const nameRef = useRef<HTMLHeadingElement>(null);
  const firstLineRef = useRef<HTMLSpanElement>(null);
  const lastLineRef = useRef<HTMLSpanElement>(null);
  const slashRef = useRef<HTMLButtonElement>(null);
  const slashGlowWrapRef = useRef<HTMLSpanElement>(null);
  const projSlashRef = useRef<HTMLSpanElement>(null);
  const projectsSectionRef = useRef<HTMLElement>(null);
  const buttonElsRef = useRef<Record<string, HTMLElement | null>>({});

  const [activeBtnId, setActiveBtnId] = useState<string | null>(null);
  const [pressedBtnId, setPressedBtnId] = useState<string | null>(null);
  const [cueActive, setCueActive] = useState(false);
  const [travelReady, setTravelReady] = useState(false);
  const [isSplitLocked, setIsSplitLocked] = useState(false);
  const [slashInteractive, setSlashInteractive] = useState(false);
  const [slashSnapped, setSlashSnapped] = useState(false);
  const [heroDotsReady, setHeroDotsReady] = useState(false);
  const [projectsDotsReady, setProjectsDotsReady] = useState(false);

  const activeBtnRef = useRef<string | null>(null);
  const lastSnappedBtnRef = useRef<string | null>(null);
  const isSplitLockedRef = useRef<boolean>(false);
  const slashInteractiveRef = useRef<boolean>(false);
  const slashSnappedRef = useRef<boolean>(false);
  const pointerXRef = useRef<number | null>(null);
  const pointerPosRef = useRef<{ x: number; y: number } | null>(null);
  const scrollYRef = useRef<number>(0);
  const metricsRef = useRef<Measurements | null>(null);
  const reducedMotionRef = useRef<boolean>(false);
  const finePointerRef = useRef<boolean>(true);
  const rafIdRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);
  const scrollAnimRef = useRef<number | null>(null);

  // Continuous spring states: slash derives directly from splitSpring when on the edge
  // so it tracks the diagonal cut with zero lag.
  const splitSpringRef = useRef<SpringVal>({ value: 0, velocity: 0 });
  const introSYSpringRef = useRef<SpringVal>({ value: 1, velocity: 0 });
  const qSpringRef = useRef<SpringVal>({ value: 0, velocity: 0 });
  const snapBlendSpringRef = useRef<SpringVal>({ value: 0, velocity: 0 });
  const snapXSpringRef = useRef<SpringVal>({ value: 0, velocity: 0 });
  const snapYSpringRef = useRef<SpringVal>({ value: 0, velocity: 0 });
  const snapSXSpringRef = useRef<SpringVal>({ value: 1, velocity: 0 });
  const snapSYSpringRef = useRef<SpringVal>({ value: 1, velocity: 0 });
  const lastSnapRef = useRef<{ x: number; y: number; scaleX: number; scaleY: number } | null>(null);
  const wasSnappedRef = useRef<boolean>(false);
  const hasInitializedRef = useRef<boolean>(false);

  const registerButtonEl = useCallback((id: string, el: HTMLElement | null) => {
    buttonElsRef.current[id] = el;
  }, []);

  const handleActivateBtn = useCallback((id: string) => {
    activeBtnRef.current = id;
    setActiveBtnId(id);
  }, []);

  const handleDeactivateBtn = useCallback((id: string) => {
    if (activeBtnRef.current !== id) return;
    activeBtnRef.current = null;
    setActiveBtnId(null);
  }, []);

  const computeSnapTarget = useCallback(
    (
      m: Measurements,
      s: number
    ): { x: number; y: number; scaleX: number; scaleY: number } | null => {
      if (!m.wide || s > 40 || isSplitLockedRef.current || m.buttons.length === 0) {
        lastSnappedBtnRef.current = null;
        return null;
      }

      const toSnapRect = (box: RectBox) => {
        const btnH = Math.max(36, box.bottom - box.top);
        const snapH = btnH * 0.88;
        const snapW = Math.max(6, btnH * 0.14);
        return {
          x: box.right + 12,
          y: (box.top + box.bottom) / 2,
          scaleX: snapW / m.baseW,
          scaleY: snapH / m.baseH,
        };
      };

      // 1. Actively hovered or focused button
      if (activeBtnRef.current) {
        const box = m.buttons.find((b) => b.id === activeBtnRef.current);
        if (box) {
          lastSnappedBtnRef.current = box.id;
          return toSnapRect(box);
        }
      }

      // 2. Keep the slash parked between buttons while the cursor stays in the button bar corridor
      const p = pointerPosRef.current;
      if (p && lastSnappedBtnRef.current && finePointerRef.current) {
        let minLeft = Infinity;
        let maxRight = -Infinity;
        let minTop = Infinity;
        let maxBottom = -Infinity;
        for (const b of m.buttons) {
          if (b.left < minLeft) minLeft = b.left;
          if (b.right > maxRight) maxRight = b.right;
          if (b.top < minTop) minTop = b.top;
          if (b.bottom > maxBottom) maxBottom = b.bottom;
        }
        const inCorridor =
          p.x >= minLeft &&
          p.x <= maxRight + 28 &&
          p.y >= minTop - 8 &&
          p.y <= maxBottom + 8;

        if (inCorridor) {
          const held = m.buttons.find((b) => b.id === lastSnappedBtnRef.current);
          if (held) {
            return toSnapRect(held);
          }
        }
      }

      lastSnappedBtnRef.current = null;
      return null;
    },
    []
  );

  const tick = useCallback(
    function frame(now: number) {
      rafIdRef.current = null;
      const m = metricsRef.current;
      const darkEl = darkLayerRef.current;
      const slashEl = slashRef.current;
      if (!m || !darkEl || !slashEl) return;

      const dt = lastTimeRef.current
        ? Math.min(0.032, Math.max(0.004, (now - lastTimeRef.current) / 1000))
        : 0.016;
      lastTimeRef.current = now;

      const s = scrollYRef.current;
      const sEnd = Math.max(1, Math.min(m.heroHeight * 0.92, m.maxScroll || m.heroHeight));
      const qRaw = clamp01(s / sEnd);
      const q = easeInOutCubic(qRaw);

      // 1. Target for diagonal split (locked to center when user locks it, otherwise follows pointer smoothly)
      const splitTarget =
        m.wide && !isSplitLockedRef.current && pointerXRef.current !== null
          ? pointerXRef.current
          : m.width * 0.5;

      // Only keep the slash clickable on desktop while anchored in the hero
      const shouldBeInteractive = m.wide && qRaw < 0.05;
      if (slashInteractiveRef.current !== shouldBeInteractive) {
        slashInteractiveRef.current = shouldBeInteractive;
        setSlashInteractive(shouldBeInteractive);
      }

      // 2. Target for floating slash (blend factors for snap-to-button and scroll-to-projects)
      const snap = computeSnapTarget(m, s);
      const shouldBeSnapped = Boolean(snap && shouldBeInteractive);
      if (slashSnappedRef.current !== shouldBeSnapped) {
        slashSnappedRef.current = shouldBeSnapped;
        setSlashSnapped(shouldBeSnapped);
      }
      // Smoothly blend out snap over first 40px of scroll so there's zero pop
      const snapTargetBlend = snap ? clamp01(1 - s / 40) : 0;

      if (snap) {
        if (!wasSnappedRef.current && snapBlendSpringRef.current.value < 0.02) {
          snapXSpringRef.current = { value: snap.x, velocity: 0 };
          snapYSpringRef.current = { value: snap.y, velocity: 0 };
          snapSXSpringRef.current = { value: snap.scaleX, velocity: 0 };
          snapSYSpringRef.current = { value: snap.scaleY, velocity: 0 };
        }
        lastSnapRef.current = snap;
        wasSnappedRef.current = true;
      } else {
        wasSnappedRef.current = false;
      }

      let moving = false;
      if (reducedMotionRef.current) {
        splitSpringRef.current = { value: m.width * 0.5, velocity: 0 };
        introSYSpringRef.current = { value: 1, velocity: 0 };
        qSpringRef.current = { value: q, velocity: 0 };
        snapBlendSpringRef.current = { value: snapTargetBlend, velocity: 0 };
        if (lastSnapRef.current) {
          snapXSpringRef.current = { value: lastSnapRef.current.x, velocity: 0 };
          snapYSpringRef.current = { value: lastSnapRef.current.y, velocity: 0 };
          snapSXSpringRef.current = { value: lastSnapRef.current.scaleX, velocity: 0 };
          snapSYSpringRef.current = { value: lastSnapRef.current.scaleY, velocity: 0 };
        }
      } else {
        moving = stepSpring(splitSpringRef.current, splitTarget, 190, 25, dt, 0.05) || moving;
        moving = stepSpring(introSYSpringRef.current, 1, 240, 28, dt, 0.0005) || moving;
        moving = stepSpring(qSpringRef.current, q, 300, 35, dt, 0.0005) || moving;
        moving =
          stepSpring(snapBlendSpringRef.current, snapTargetBlend, 280, 34, dt, 0.0005) || moving;

        if (lastSnapRef.current && (snap || snapBlendSpringRef.current.value > 0.0005)) {
          moving =
            stepSpring(snapXSpringRef.current, lastSnapRef.current.x, 260, 32, dt, 0.05) || moving;
          moving =
            stepSpring(snapYSpringRef.current, lastSnapRef.current.y, 260, 32, dt, 0.05) || moving;
          moving =
            stepSpring(snapSXSpringRef.current, lastSnapRef.current.scaleX, 260, 32, dt, 0.0005) ||
            moving;
          moving =
            stepSpring(snapSYSpringRef.current, lastSnapRef.current.scaleY, 260, 32, dt, 0.0005) ||
            moving;
        }
      }

      if (!snap && snapBlendSpringRef.current.value === 0) {
        lastSnapRef.current = null;
      }

      // Write clip-path on dark layer (GPU composited polygon)
      const cx = splitSpringRef.current.value;
      const topX = cx + m.pivotY * TAN_16;
      const botX = cx - (m.heroHeight - m.pivotY) * TAN_16;
      darkEl.style.clipPath = `polygon(0 0, ${topX.toFixed(2)}px 0, ${botX.toFixed(2)}px 100%, 0 100%)`;

      const snapBlend = clamp01(snapBlendSpringRef.current.value);
      const qBlend = clamp01(qSpringRef.current.value);

      const heroRestX = m.wide ? cx : m.width * 0.5;
      const heroRestY = m.pivotY;
      const hasSnapBox = Boolean(lastSnapRef.current);

      const heroTargetX = hasSnapBox ? lerp(heroRestX, snapXSpringRef.current.value, snapBlend) : heroRestX;
      const heroTargetY = hasSnapBox ? lerp(heroRestY, snapYSpringRef.current.value, snapBlend) : heroRestY;
      const heroTargetSX = hasSnapBox ? lerp(1, snapSXSpringRef.current.value, snapBlend) : 1;
      const heroTargetSY = hasSnapBox
        ? lerp(introSYSpringRef.current.value, snapSYSpringRef.current.value, snapBlend)
        : introSYSpringRef.current.value;

      const projScaleX = m.projW / m.baseW;
      const projScaleY = m.projH / m.baseH;

      const finalX = lerp(heroTargetX, m.projX, qBlend);
      const finalY = lerp(heroTargetY, m.projY, qBlend);
      const finalSX = lerp(heroTargetSX, projScaleX, qBlend);
      const finalSY = lerp(heroTargetSY, projScaleY, qBlend);

      // Write transform on floating slash (GPU composited translate3d + skewX + scale)
      const sx = finalX - m.baseW / 2;
      const sy = finalY - m.baseH / 2;
      slashEl.style.transform = `translate3d(${sx.toFixed(2)}px, ${sy.toFixed(2)}px, 0) skewX(-16deg) scale(${finalSX.toFixed(4)}, ${finalSY.toFixed(4)})`;

      // Keep glow clipped off the white side only when sitting on the split edge,
      // and fade the glow smoothly to 0 as the slash scrolls down to Projects
      const onSplitEdge = qBlend < 0.02 && snapBlend < 0.08;
      slashEl.classList.toggle("is-on-edge", onSplitEdge);
      if (slashGlowWrapRef.current) {
        const glowOpacity = clamp01(1 - qBlend * 1.15);
        slashGlowWrapRef.current.style.opacity = glowOpacity.toFixed(3);
      }

      if (moving) {
        rafIdRef.current = requestAnimationFrame(frame);
      } else {
        lastTimeRef.current = 0;
      }
    },
    [computeSnapTarget]
  );

  const scheduleTick = useCallback(() => {
    if (rafIdRef.current === null) {
      rafIdRef.current = requestAnimationFrame(tick);
    }
  }, [tick]);

  const measure = useCallback(() => {
    const shell = shellRef.current;
    const hero = heroRef.current;
    const nameEl = nameRef.current;
    const projSlash = projSlashRef.current;
    const slashEl = slashRef.current;
    if (!shell || !hero || !nameEl || !projSlash || !slashEl) return;

    const shellRect = shell.getBoundingClientRect();
    const heroRect = hero.getBoundingClientRect();
    const projRect = projSlash.getBoundingClientRect();
    const se = document.scrollingElement || document.documentElement;

    const width = shell.clientWidth;
    const heroHeight = heroRect.height;
    const wide = width > WIDE_BREAKPOINT;
    const fontSize = parseFloat(getComputedStyle(nameEl).fontSize) || (wide ? 86 : 52);

    const firstEl = firstLineRef.current;
    const lastEl = lastLineRef.current;
    let pivotY = heroHeight * 0.5;
    let mobileGap = fontSize * 1.45;
    if (!wide && firstEl && lastEl) {
      const fBottom = firstEl.offsetTop + firstEl.offsetHeight;
      const lTop = lastEl.offsetTop;
      const gap = lTop - fBottom;
      if (gap > 20) {
        pivotY = (fBottom + lTop) / 2;
        mobileGap = gap;
      }
    }

    const baseW = Math.max(12, Math.round(fontSize * (wide ? 0.32 : 0.24)));
    const baseH = wide
      ? Math.max(76, Math.round(fontSize * 3.0))
      : Math.max(48, Math.round(mobileGap * 0.88));

    // Set fixed base dimensions once per layout measurement (never during rAF)
    slashEl.style.width = `${baseW}px`;
    slashEl.style.height = `${baseH}px`;

    const buttons: RectBox[] = [];
    for (const link of CONTACT_LINKS) {
      const el = buttonElsRef.current[link.id];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      buttons.push({
        id: link.id,
        left: r.left - shellRect.left,
        right: r.right - shellRect.left,
        top: r.top - shellRect.top,
        bottom: r.bottom - shellRect.top,
      });
    }

    const nextMetrics: Measurements = {
      width,
      heroHeight,
      pivotY,
      fontSize,
      baseW,
      baseH,
      projX: projRect.left - shellRect.left + projRect.width / 2,
      projY: projRect.top - shellRect.top + projRect.height / 2,
      projW: Math.max(4, projRect.width),
      projH: Math.max(24, projRect.height),
      maxScroll: Math.max(0, se.scrollHeight - window.innerHeight),
      wide,
      buttons,
    };

    metricsRef.current = nextMetrics;

    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      const startSplit = reducedMotionRef.current ? width * 0.5 : -width * 0.22;
      const initSEnd = Math.max(1, Math.min(heroHeight * 0.92, nextMetrics.maxScroll || heroHeight));
      const initQ = easeInOutCubic(clamp01(scrollYRef.current / initSEnd));
      splitSpringRef.current = { value: startSplit, velocity: 0 };
      introSYSpringRef.current = { value: reducedMotionRef.current ? 1 : 0.08, velocity: 0 };
      qSpringRef.current = { value: initQ, velocity: 0 };
      snapBlendSpringRef.current = { value: 0, velocity: 0 };
      setTravelReady(true);
    }

    scheduleTick();
  }, [scheduleTick]);

  // Trigger spring tick whenever hovered/focused button changes
  useEffect(() => {
    scheduleTick();
  }, [activeBtnId, scheduleTick]);

  useEffect(() => {
    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointerQuery = window.matchMedia("(pointer: fine)");

    reducedMotionRef.current = motionQuery.matches;
    finePointerRef.current = pointerQuery.matches;
    scrollYRef.current = window.scrollY || document.documentElement.scrollTop || 0;

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
      scheduleTick();
    };
    const onPointerChange = (e: MediaQueryListEvent) => {
      finePointerRef.current = e.matches;
      if (!e.matches) {
        pointerXRef.current = null;
        pointerPosRef.current = null;
        lastSnappedBtnRef.current = null;
      }
      scheduleTick();
    };

    motionQuery.addEventListener("change", onMotionChange);
    pointerQuery.addEventListener("change", onPointerChange);

    measure();
    if (document.fonts?.ready) {
      document.fonts.ready.then(measure);
    }

    const ro = new ResizeObserver(measure);
    if (shellRef.current) ro.observe(shellRef.current);
    if (projectsSectionRef.current) ro.observe(projectsSectionRef.current);

    const onScroll = () => {
      scrollYRef.current = window.scrollY || document.documentElement.scrollTop || 0;
      scheduleTick();
    };
    const onResize = () => measure();

    const resetPointer = () => {
      if (
        pointerXRef.current === null &&
        pointerPosRef.current === null &&
        lastSnappedBtnRef.current === null
      ) {
        return;
      }
      pointerXRef.current = null;
      pointerPosRef.current = null;
      lastSnappedBtnRef.current = null;
      scheduleTick();
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && !finePointerRef.current) return;
      const hero = heroRef.current;
      const shell = shellRef.current;
      if (!hero || !shell) return;
      const heroRect = hero.getBoundingClientRect();

      const mx = e.clientX - heroRect.left;
      const my = e.clientY - heroRect.top;
      if (mx < 0 || mx > heroRect.width || my < 0 || my > heroRect.height) {
        resetPointer();
        return;
      }

      const shellRect = shell.getBoundingClientRect();
      pointerXRef.current = mx;
      pointerPosRef.current = {
        x: e.clientX - shellRect.left,
        y: e.clientY - shellRect.top,
      };
      scheduleTick();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("mouseleave", resetPointer);
    window.addEventListener("blur", resetPointer);

    return () => {
      motionQuery.removeEventListener("change", onMotionChange);
      pointerQuery.removeEventListener("change", onPointerChange);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mouseleave", resetPointer);
      window.removeEventListener("blur", resetPointer);
      ro.disconnect();
      if (rafIdRef.current !== null) cancelAnimationFrame(rafIdRef.current);
      if (scrollAnimRef.current !== null) cancelAnimationFrame(scrollAnimRef.current);
    };
  }, [measure, scheduleTick]);

  const handleHeroClick = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      const m = metricsRef.current;
      if (!m?.wide || isSplitLockedRef.current) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest("a, button")) return;

      isSplitLockedRef.current = true;
      setIsSplitLocked(true);
      scheduleTick();
    },
    [scheduleTick]
  );

  const handleSlashClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      const m = metricsRef.current;
      if (!m?.wide) return;

      const nextLocked = !isSplitLockedRef.current;
      isSplitLockedRef.current = nextLocked;
      setIsSplitLocked(nextLocked);

      if (!nextLocked && heroRef.current) {
        const heroRect = heroRef.current.getBoundingClientRect();
        // Mouse clicks have real coordinates; keyboard activation (detail === 0) leaves pointerXRef alone
        if (e.detail > 0) {
          pointerXRef.current = Math.max(0, Math.min(heroRect.width, e.clientX - heroRect.left));
        }
      }
      scheduleTick();
    },
    [scheduleTick]
  );

  const smoothScrollTo = useCallback((targetY: number, duration = 680) => {
    if (scrollAnimRef.current !== null) {
      cancelAnimationFrame(scrollAnimRef.current);
      scrollAnimRef.current = null;
    }

    const startY = window.scrollY || document.documentElement.scrollTop || 0;
    const se = document.scrollingElement || document.documentElement;
    const endY = Math.max(0, Math.min(se.scrollHeight - window.innerHeight, targetY));

    if (reducedMotionRef.current || Math.abs(endY - startY) < 2) {
      window.scrollTo(0, endY);
      return;
    }

    const cancel = () => {
      if (scrollAnimRef.current !== null) {
        cancelAnimationFrame(scrollAnimRef.current);
        scrollAnimRef.current = null;
      }
      window.removeEventListener("wheel", cancel);
      window.removeEventListener("touchstart", cancel);
      window.removeEventListener("keydown", cancel);
    };

    window.addEventListener("wheel", cancel, { passive: true });
    window.addEventListener("touchstart", cancel, { passive: true });
    window.addEventListener("keydown", cancel);

    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      window.scrollTo(0, startY + (endY - startY) * easeOutCubic(t));
      if (t < 1) {
        scrollAnimRef.current = requestAnimationFrame(step);
      } else {
        cancel();
      }
    };
    scrollAnimRef.current = requestAnimationFrame(step);
  }, []);

  const handleScrollToProjects = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      const target = projectsSectionRef.current;
      if (!target) return;
      const top = target.getBoundingClientRect().top + (window.scrollY || 0);
      smoothScrollTo(top, 720);
    },
    [smoothScrollTo]
  );

  const handleBackToTop = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      e.preventDefault();
      smoothScrollTo(0, 620);
    },
    [smoothScrollTo]
  );

  return (
    <div ref={shellRef} className="portfolio-shell" id="top">
      <main>
        {/* Split Kinetic Hero */}
        <section
          ref={heroRef}
          className="portfolio-hero"
          aria-label="Introduction"
          onClick={handleHeroClick}
        >
          {/* Semantic & interactive primary light layer */}
          <div className="hero-layer hero-light">
            <div className="hero-ui">
              <p className="hero-hello">Hello, I&apos;m</p>
              <div className="hero-contact">
                <nav className="hero-links" aria-label="Contact links">
                  {CONTACT_LINKS.map((link) => (
                    <ChamferButton
                      key={link.id}
                      id={link.id}
                      label={link.label}
                      href={link.href}
                      isExternal={link.isExternal}
                      isActive={activeBtnId === link.id}
                      isPressed={pressedBtnId === link.id}
                      onRegisterEl={registerButtonEl}
                      onActivate={handleActivateBtn}
                      onDeactivate={handleDeactivateBtn}
                      onPressChange={setPressedBtnId}
                    />
                  ))}
                </nav>
              </div>
            </div>

            <h1 ref={nameRef} className="hero-name">
              <span ref={firstLineRef} className="hero-line hero-first">Patrick</span>
              <span ref={lastLineRef} className="hero-line hero-last">Bogucki</span>
            </h1>

            <a
              className="hero-scroll-cue"
              href="#projects"
              onClick={handleScrollToProjects}
              onMouseEnter={() => setCueActive(true)}
              onMouseLeave={() => setCueActive(false)}
              onFocus={() => setCueActive(true)}
              onBlur={() => setCueActive(false)}
            >
              <span>Projects</span>
              <span className="hero-scroll-cue-icon">
                <ChevronsDown className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
              </span>
            </a>
          </div>

          {/* Visual-only clipped dark mirror layer (pointer-events: none, no interactive elements) */}
          <div
            ref={darkLayerRef}
            className={`hero-layer hero-dark${heroDotsReady ? " has-animated-dots" : ""}`}
            aria-hidden="true"
          >
            <AnimatedDotGrid variant="hero" onReady={() => setHeroDotsReady(true)} />
            <div className="hero-ui">
              <p className="hero-hello">Hello, I&apos;m</p>
              <div className="hero-contact">
                <div className="hero-links">
                  {CONTACT_LINKS.map((link) => (
                    <ChamferButton
                      key={link.id}
                      id={link.id}
                      label={link.label}
                      href={link.href}
                      mirrorOnly
                      isActive={activeBtnId === link.id}
                      isPressed={pressedBtnId === link.id}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="hero-name">
              <span className="hero-line hero-first">Patrick</span>
              <span className="hero-line hero-last">Bogucki</span>
            </div>

            <div className={`hero-scroll-cue${cueActive ? " is-active" : ""}`}>
              <span>Projects</span>
              <span className="hero-scroll-cue-icon">
                <ChevronsDown className="h-6 w-6" strokeWidth={2.4} aria-hidden="true" />
              </span>
            </div>
          </div>

          {/* Static micro-grain texture */}
          <div className="hero-grain" aria-hidden="true" />
        </section>

        {/* Projects Section */}
        <section
          ref={projectsSectionRef}
          id="projects"
          className={`projects-section${projectsDotsReady ? " has-animated-dots" : ""}`}
          aria-labelledby="projects-title"
        >
          <AnimatedDotGrid variant="projects" onReady={() => setProjectsDotsReady(true)} />
          <div className="projects-head">
            <p className="projects-kicker">Selected work</p>
            <h2 id="projects-title" className="projects-title">
              <span
                ref={projSlashRef}
                className={`projects-title-slash${travelReady ? " is-hidden-for-travel" : ""}`}
                aria-hidden="true"
              />
              Projects
            </h2>
          </div>

          <div className="projects-grid">
            {projects.map((project, index) => (
              <ProjectCard key={project.title} project={project} index={index} />
            ))}
          </div>

          <footer className="projects-footer">
            <a className="back-to-top" href="#top" onClick={handleBackToTop}>
              <ArrowUp className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
              Back to top
            </a>
          </footer>
        </section>
      </main>

      {/* GPU-composited traveling neon slash */}
      <button
        ref={slashRef}
        type="button"
        className={[
          "kinetic-slash",
          "is-on-edge",
          travelReady ? "is-ready" : "",
          slashInteractive ? "is-interactive" : "",
          slashInteractive && isSplitLocked ? "is-locked" : "",
          slashSnapped ? "is-snapped" : "",
        ]
          .filter(Boolean)
          .join(" ")}
        tabIndex={slashInteractive ? 0 : -1}
        aria-hidden={slashInteractive ? undefined : true}
        aria-pressed={slashInteractive ? isSplitLocked : undefined}
        aria-label={
          slashInteractive
            ? isSplitLocked
              ? "Unlock split line to follow cursor"
              : "Lock split line to center"
            : undefined
        }
        onClick={handleSlashClick}
      >
        <span className="kinetic-slash-bar" />
        <span ref={slashGlowWrapRef} className="kinetic-slash-glow-wrap">
          <span className="kinetic-slash-glow" />
        </span>
      </button>
    </div>
  );
}
