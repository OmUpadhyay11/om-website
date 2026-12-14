"use client";

import { Suspense, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import GarageLanding from "./GarageLanding";
import GarageLoader from "./GarageLoader";

// Keep the showroom alive across section routes, without loading WebGL for
// visitors who open a section directly and haven't visited the garage yet.
export default function GarageHost() {
  const pathname = (usePathname() ?? "/").replace(/\/+$/, "") || "/";
  const active = pathname === "/";
  const [visited, setVisited] = useState(false);

  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);

  if (!active && !visited) return null;

  return (
    <div
      className={`fixed inset-0 ${active ? "" : "invisible pointer-events-none"}`}
      inert={!active}
      aria-hidden={!active}
    >
      <Suspense fallback={active && !visited ? <GarageLoader /> : null}>
        <GarageLanding pathname={pathname} />
      </Suspense>
    </div>
  );
}
