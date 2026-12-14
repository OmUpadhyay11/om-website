"use client";

import { useEffect } from "react";
import styles from "./GarageLoader.module.css";

const FADE_MS = 320;

export default function GarageLoader({
  ready = false,
  returning = false,
  onFinished,
}: {
  ready?: boolean;
  returning?: boolean;
  onFinished?: () => void;
}) {
  useEffect(() => {
    if (!ready || !onFinished) return;
    const delay = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : FADE_MS;
    const timeout = window.setTimeout(onFinished, delay);
    return () => window.clearTimeout(timeout);
  }, [ready, onFinished]);

  return (
    <div
      className={styles.boot}
      data-ready={ready}
      data-returning={returning}
      style={{ transitionDuration: `${FADE_MS}ms` }}
    >
      <div className={styles.panel}>
        <div className={styles.header} aria-hidden="true">
          <span><i /> OM / GARAGE</span>
          <span>SYS.01</span>
        </div>
        <div className={styles.diagram} aria-hidden="true">
          <svg viewBox="0 0 280 92" fill="none">
            <path d="M8 16V8h20m224 0h20v8M8 76v8h20m224 0h20v-8M0 46h72m136 0h72" stroke="#3b5c6e" />
            <path d="M94 74V19l12-11h68l12 11v55H94Z" fill="#15232e" stroke="#83a6bb" />
            <path d="M103 68V24l6-6h62l6 6v44H103Z" stroke="#547588" />
            <path d="M112 28h56m-56 10h56m-56 10h56m-56 10h56" stroke="#4e7287" />
            <path d="M108 68h64m-78 6h92m-46 5v8" stroke="#81def5" />
            <path d="M79 69h6m110 0h6M81 22v8m118-8v8" stroke="#f65660" />
          </svg>
          <div className={styles.sweep} />
        </div>
        <p className={styles.status} role="status">{ready ? "Garage ready" : "Loading the garage"}</p>
        <div className={styles.track} aria-hidden="true"><div /></div>
        <div className={styles.footer} aria-hidden="true">
          <span>SHOWROOM</span>
          <span>{ready ? "ONLINE" : "STARTUP"}</span>
        </div>
      </div>
    </div>
  );
}
