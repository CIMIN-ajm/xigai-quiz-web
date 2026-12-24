import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Sparkles } from 'lucide-react';

interface SplashScreenProps {
  onFinish: () => void;
  durationMs?: number;
  fadeMs?: number;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onFinish,
  durationMs = 2200,
  fadeMs = 350,
}) => {
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const fadeTimerRef = useRef<number | null>(null);

  const triggerExit = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    setExiting(true);
    fadeTimerRef.current = window.setTimeout(() => {
      onFinish();
    }, fadeMs);
  }, [fadeMs, onFinish]);

  useEffect(() => {
    const autoTimer = window.setTimeout(() => {
      triggerExit();
    }, durationMs);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        triggerExit();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(autoTimer);
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
      }
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [durationMs, triggerExit]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="开场温馨提示"
      onClick={triggerExit}
      className={`splash-overlay fixed inset-0 z-50 flex cursor-pointer select-none flex-col items-center justify-center bg-[#0B1120] px-6 text-center safe-top safe-bottom transition-opacity duration-[350ms] ease-out ${
        exiting ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle ambient radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 left-1/2 h-80 w-80 -translate-x-1/2 rounded-full bg-[#38BDF8]/12 blur-[96px]" />
        <div className="absolute bottom-1/4 left-1/2 h-64 w-64 -translate-x-1/2 rounded-full bg-[#F59E0B]/8 blur-[96px]" />
      </div>

      {/* Centered main visual */}
      <div
        className={`splash-content relative z-10 flex w-full max-w-md flex-col items-center transition-all duration-[350ms] ease-out ${
          exiting ? '-translate-y-2 scale-[0.98] opacity-0' : 'translate-y-0 scale-100 opacity-100'
        }`}
      >
        {/* Icon container with subtle halo */}
        <div className="relative mb-5 flex h-20 w-20 items-center justify-center rounded-3xl border border-[#1E293B] bg-[#131C31] text-[#38BDF8] shadow-2xl shadow-[#38BDF8]/10">
          <BookOpen className="h-9 w-9" />
          <Sparkles className="absolute -right-1.5 -top-1.5 h-5 w-5 text-[#F59E0B]" />
        </div>

        {/* App badge */}
        <p className="text-xs font-medium tracking-widest text-[#94A3B8]">
          习概 · 闭卷冲刺助手
        </p>

        {/* Warm reminder pill */}
        <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[#F59E0B]/40 bg-[#F59E0B]/15 px-3 py-1 text-xs font-bold text-[#FCD34D]">
          温馨提示
        </span>

        {/* Core copy (exact verbatim text required by spec) */}
        <h1 className="mt-4 text-balance text-xl font-bold leading-relaxed tracking-wide text-[#E2E8F0] sm:text-2xl">
          温馨提示：结合教材食用风味更佳
        </h1>

        {/* Lightweight auto-advancing progress bar */}
        <div className="mt-9 h-1 w-44 overflow-hidden rounded-full bg-[#1E293B]">
          <div
            className="splash-progress h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#F59E0B]"
            style={{ animationDuration: `${durationMs}ms` }}
          />
        </div>

        <p className="mt-3 text-[11px] text-[#64748B]">
          轻触屏幕任意位置立即进入
        </p>
      </div>
    </div>
  );
};
