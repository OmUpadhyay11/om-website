"use client";

import { useEffect } from "react";
import ExperienceTimeline from "./ExperienceTimeline";
import ProjectsShowcase from "./ProjectsShowcase";

type SlotsBoardProps = {
  /** Which sections to render. Defaults to both. */
  sections?: Array<"experience" | "projects">;
};

export default function SlotsBoard({
  sections = ["experience", "projects"],
}: SlotsBoardProps) {
  const showExperience = sections.includes("experience");
  const showProjects = sections.includes("projects");

  useEffect(() => {
    const onQuickJump = (event: Event) => {
      const custom = event as CustomEvent<string>;
      const target = custom.detail;
      if (target !== "experience" && target !== "projects") return;

      requestAnimationFrame(() => {
        const el = document.getElementById(target);
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    };

    window.addEventListener("quick-jump", onQuickJump as EventListener);
    return () => window.removeEventListener("quick-jump", onQuickJump as EventListener);
  }, []);

  return (
    <div className="w-full space-y-5">
      {showExperience && <ExperienceTimeline />}
      {showProjects && <ProjectsShowcase />}
    </div>
  );
}
