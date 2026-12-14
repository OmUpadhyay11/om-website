"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Component, useCallback, useEffect, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { GaragePhase } from "./GarageScene";
import GarageLoader from "./GarageLoader";

const GarageScene = dynamic(() => import("./GarageScene"), {
  ssr: false,
});

const BEGIN_HINT = "Click anywhere";
const SECTIONS = [
  { label: "Projects", route: "/projects" },
  { label: "Experience", route: "/experience" },
  { label: "About Me", route: "/about" },
];

class GarageSceneBoundary extends Component<{
  children: ReactNode;
  onUnavailable: () => void;
}> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function GarageLanding({ pathname }: { pathname: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const active = pathname === "/";
  const bayOpen = searchParams.get("bay") === "open";

  const [phase, setPhase] = useState<GaragePhase>("closed");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [fading, setFading] = useState(false);
  const [beginRequested, setBeginRequested] = useState(false);
  const [instantOpen] = useState(bayOpen);
  const [sceneMounted, setSceneMounted] = useState(false);
  const [loaderVisible, setLoaderVisible] = useState(!bayOpen);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (phase !== "open") return;
    SECTIONS.forEach((s) => router.prefetch(s.route));
  }, [phase, router]);

  const siteReady = sceneMounted && !loaderVisible && !unavailable;

  const requestBegin = useCallback(() => {
    if (!siteReady || phase !== "closed") return;
    setBeginRequested(true);
  }, [phase, siteReady]);

  useEffect(() => {
    if (!active || !siteReady || phase !== "closed") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        if (event.target instanceof HTMLElement && event.target.closest("a, button, input, select, textarea, [contenteditable]")) return;
        event.preventDefault();
        requestBegin();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, phase, requestBegin, siteReady]);

  const onOpeningStart = useCallback(() => setPhase("opening"), []);
  const onOpened = useCallback(() => setPhase("open"), []);
  const onFlyStart = useCallback(() => setFading(true), []);
  const onReveal = useCallback(() => setFading(false), []);
  const onNavigate = useCallback(
    (route: string) => {
      router.push(route);
    },
    [router],
  );
  const onReady = useCallback(() => setSceneMounted(true), []);
  const onLoaderFinished = useCallback(() => setLoaderVisible(false), []);
  const onUnavailable = useCallback(() => setUnavailable(true), []);

  if (unavailable) {
    return (
      <main className="grid h-dvh place-items-center overflow-y-auto bg-[#07080A] px-6 py-10 text-white">
        <div className="w-full max-w-md text-center">
          <h1 className="text-4xl font-semibold tracking-tight">Om Upadhyay</h1>
          <p className="mt-3 text-zinc-300">The 3D garage isn’t available on this device. You can still explore the portfolio.</p>
          <nav aria-label="Portfolio sections" className="mt-8">
            <ul className="flex flex-wrap justify-center gap-3">
              {SECTIONS.map(({ label, route }) => (
                <li key={route}>
                  <Link href={route} className="block rounded-lg border border-violet-300/30 bg-violet-400/10 px-4 py-2 hover:bg-violet-400/20">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-[#07080A] text-white">
      <GarageSceneBoundary onUnavailable={onUnavailable}>
        <GarageScene
          pathname={pathname}
          reducedMotion={reducedMotion}
          phase={phase}
          beginRequested={beginRequested || (active && bayOpen)}
          instantOpen={instantOpen}
          bypassDoor={bayOpen}
          beginHint={
            !siteReady || instantOpen
              ? null
              : phase === "closed"
                ? BEGIN_HINT
                : phase === "opening"
                  ? "Opening the garage"
                  : null
          }
          onOpeningStart={onOpeningStart}
          onOpened={onOpened}
          onFlyStart={onFlyStart}
          onReveal={onReveal}
          onNavigate={onNavigate}
          onReady={onReady}
          onUnavailable={onUnavailable}
        />
      </GarageSceneBoundary>

      {loaderVisible && <GarageLoader ready={sceneMounted} onFinished={onLoaderFinished} />}

      {/* Click anywhere to open — only after the garage has finished loading */}
      {siteReady && phase === "closed" && !instantOpen && (
        <button
          type="button"
          aria-label={BEGIN_HINT}
          onClick={requestBegin}
          className="absolute inset-0 z-30 cursor-pointer border-0 bg-transparent"
        />
      )}

      {/* Keyboard and screen reader path into every section */}
      <nav aria-label="Portfolio sections" className="sr-only">
        <ul>
          {SECTIONS.map((s) => (
            <li key={s.route}><Link href={s.route} prefetch={false}>{s.label}</Link></li>
          ))}
        </ul>
      </nav>

      {/* Keep the last flight frame covered while away, then reveal the pullback. */}
      <div
        className={`pointer-events-none absolute inset-0 z-20 bg-[#07080a] transition-opacity motion-reduce:transition-none ${
          fading ? "opacity-100 duration-600 ease-in" : "opacity-0 duration-300 ease-out"
        }`}
        aria-hidden="true"
      />
    </main>
  );
}
