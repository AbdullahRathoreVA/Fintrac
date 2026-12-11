"use client";

import dynamic from "next/dynamic";
import { Component, useEffect, useState, type ReactNode } from "react";
import { useInView, usePrefersReducedMotion } from "@/lib/hooks";
import { GlobeFallback } from "./GlobeFallback";

const NetworkGlobe = dynamic(() => import("./NetworkGlobe"), { ssr: false, loading: () => null });

class SceneBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFail(); // the 3D scene is decorative: fall back to the SVG globe
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Decorative 3D transaction network, loaded after first paint and paused off-screen. */
export function HeroScene() {
  const reduced = usePrefersReducedMotion();
  const { ref, inView } = useInView<HTMLDivElement>("120px");
  const [mount, setMount] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!hasWebGL()) {
      setFailed(true);
      return;
    }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(() => setMount(true), { timeout: 1200 });
      return () => (window as Window & { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(id);
    }
    const t = window.setTimeout(() => setMount(true), 300);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div ref={ref} className="pointer-events-none relative h-full w-full" aria-hidden>
      {/* Static glow so the hero looks finished before (or without) WebGL. */}
      <div className="absolute left-1/2 top-1/2 h-[78%] w-[78%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_40%_35%,rgb(34_211_238/0.22),rgb(139_124_246/0.12)_45%,transparent_70%)] blur-2xl" />
      <div className="absolute left-1/2 top-1/2 h-[58%] w-[58%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-cyan-300/10" />
      {(!mount || failed) && (
        <div className="absolute inset-[6%]">
          <GlobeFallback />
        </div>
      )}
      {mount && !failed && (
        <SceneBoundary onFail={() => setFailed(true)}>
          <div className="pointer-events-auto absolute inset-0 animate-[fadein_1.2s_ease-out]">
            <NetworkGlobe animate={inView && !reduced} />
          </div>
        </SceneBoundary>
      )}
    </div>
  );
}
