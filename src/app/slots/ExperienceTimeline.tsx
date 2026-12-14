"use client";

import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, BriefcaseBusiness, Plus } from "lucide-react";
import Image from "next/image";
import styles from "./ExperienceTimeline.module.css";

// Newest to oldest by start date.
const experiences = [
  {
    slug: "magna",
    title: "R&D Engineering Intern",
    org: "Magna International",
    period: "Sept - Dec 2026",
    cover: "/magna-logo.png",
    orgUrl: "https://www.magna.com/company/company-information",
    blurb:
      "Worked on advanced manufacturing R&D at the Promatek Research Centre and supported automation and process development across active programs.",
  },
  {
    slug: "robim",
    title: "Engineering Design Intern",
    org: "RoBIM Technologies",
    period: "Jan - Apr 2026",
    cover: "/RoBIMLogo32.png",
    logoCrop: styles.robimLogo,
    orgUrl: "https://www.robimtech.com/",
    blurb:
      "Focused on robotics R&D execution for manufacturing workflows, through programming 6-DOF robots, end-effector integration, and process optimization for reliable production outcomes.",
  },
  {
    slug: "uw-formula-electric",
    title: "Chassis Subteam Member",
    org: "UW Formula Electric SAE",
    period: "Sept - Dec 2025",
    cover: "/uwfe-logo.png",
    orgUrl: "https://uwfsae.ca/",
    blurb:
      "Contributed to the University of Waterloo Formula Electric team and helped design, build, and test a formula-style electric race car for Formula SAE competition.",
  },
  {
    slug: "adams-internship",
    title: "Mechatronics Engineering Intern",
    org: "Additive Design and Manufacturing Lab",
    period: "May - Aug 2025",
    cover: "/ADAMSS.png",
    logoCrop: styles.adamsLogo,
    orgUrl: "https://www.adams-lab.ca/",
    blurb:
      "Worked across CAD, 3D printing, sensing, and embedded systems to support advanced manufacturing experiments and mechatronics integration in the lab environment.",
  },
];

export default function ExperienceTimeline() {
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const reducedMotion = useReducedMotion();

  return (
    <section id="experience" className={styles.experience} aria-labelledby="experience-heading">
      <header className={styles.hero}>
        <div className={styles.heroMotif} aria-hidden="true">
          <BriefcaseBusiness strokeWidth={1} />
        </div>
        <h1 id="experience-heading">Experience</h1>
      </header>

      <ul id="experience-content" className={styles.timeline}>
        {experiences.map(({ slug, title, org, period, cover, logoCrop, orgUrl, blurb }) => {
          const expanded = expandedSlug === slug;
          const titleId = `experience-title-${slug}`;
          const periodId = `experience-period-${slug}`;
          const panelId = `experience-details-${slug}`;
          return (
            <li className={styles.entry} data-expanded={expanded} key={slug}>
              <div id={periodId} className={styles.period}>{period}</div>
              <article className={styles.card}>
                <div className={styles.summary}>
                  <div className={logoCrop ? `${styles.logo} ${logoCrop}` : styles.logo}>
                    <Image src={cover} alt="" fill sizes="(min-width: 720px) 160px, clamp(68px, 22vw, 104px)" />
                  </div>
                  <div className={styles.role}>
                    <h2 id={titleId}>{title}</h2>
                    <a href={orgUrl} target="_blank" rel="noopener noreferrer" className={styles.organization}>
                      {org}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </a>
                  </div>
                  <button
                    type="button"
                    className={styles.toggle}
                    aria-label={`${expanded ? "Hide" : "Show"} details for ${title}`}
                    aria-describedby={periodId}
                    aria-controls={panelId}
                    aria-expanded={expanded}
                    onClick={() => setExpandedSlug((current) => current === slug ? null : slug)}
                  >
                    <span><Plus size={19} aria-hidden="true" /></span>
                  </button>
                </div>
                <div id={panelId} aria-hidden={!expanded}>
                  <AnimatePresence initial={false}>
                    {expanded && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: reducedMotion ? 0 : 0.23, ease: [0.22, 1, 0.36, 1] }}
                        className={styles.panel}
                      >
                        <p>{blurb}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </article>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
