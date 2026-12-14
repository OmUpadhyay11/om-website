"use client";

import { useEffect } from "react";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import styles from "./ProjectsShowcase.module.css";

type Project = {
  slug: string;
  title: string;
  cover: string;
  video?: string;
};

const projects: Project[] = [
  {
    slug: "humanoid-29dof-simulation",
    title: "29-DOF Humanoid Simulation",
    cover: "/new_humanoid2.png",
    video: "/humanoid29DOF.mp4",
  },
  {
    slug: "plywood-cutting-project",
    title: "Robotic CNC Machining Cell",
    cover: "/new_robocnc.png",
    video: "/PlywoodCNCTimeLapse.mp4",
  },
  {
    slug: "integratedflight",
    title: "Voice Controlled Drone",
    cover: "/new_drone2.png",
  },
  {
    slug: "VisionHat-project",
    title: "VisionHat AI",
    cover: "/visionhat3.png",
  },
  {
    slug: "loadcell-experiment",
    title: "Volt2Force",
    cover: "/volt2force2.png",
  },
  {
    slug: "colourific",
    title: "Colourific",
    cover: "/colourific4.png",
  },
];

const featuredCount = 2;
const videoPreloadSet = new Set<string>();

function preloadVideo(href: string) {
  if (videoPreloadSet.has(href)) return;
  const link = document.createElement("link");
  link.rel = "preload";
  link.as = "video";
  link.href = href;
  document.head.appendChild(link);
  videoPreloadSet.add(href);
}

function ProjectCard({ project, featured = false, priority = false }: {
  project: Project;
  featured?: boolean;
  priority?: boolean;
}) {
  const router = useRouter();
  const href = `/work/${project.slug}`;
  const titleId = `project-${project.slug}`;
  const prefetch = () => router.prefetch(href);

  return (
    <li className={featured ? styles.featured : styles.compact}>
      <Link
        href={href}
        prefetch
        aria-labelledby={titleId}
        className={styles.card}
        onMouseEnter={() => {
          prefetch();
          if (project.video) preloadVideo(project.video);
        }}
        onFocus={prefetch}
        onTouchStart={prefetch}
      >
        <div className={styles.cover}>
          <Image
            src={project.cover}
            alt=""
            fill
            priority={priority}
            sizes={featured ? "(min-width: 1072px) 505px, (min-width: 701px) 48vw, 100vw" : "(min-width: 1072px) 190px, (min-width: 701px) 20vw, 35vw"}
          />
        </div>
        <div className={styles.cardContent}>
          <div className={styles.cardHeading}>
            <h3 id={titleId}>{project.title}</h3>
            <span className={styles.arrow} aria-hidden="true"><ArrowUpRight size={17} /></span>
          </div>
        </div>
      </Link>
    </li>
  );
}

export default function ProjectsShowcase() {
  const router = useRouter();

  useEffect(() => {
    projects.forEach(({ slug }) => router.prefetch(`/work/${slug}`));
  }, [router]);

  return (
    <section id="projects" className={styles.showcase} aria-labelledby="projects-heading">
      <header className={styles.hero}>
        <p className={styles.eyebrow}>Engineering portfolio</p>
        <h1 id="projects-heading">Projects</h1>
        <p className={styles.intro}>Engineering builds, hackathons, and independent project work.</p>
      </header>

      <div id="projects-content">
        <section className={styles.group} aria-labelledby="projects-featured-heading">
          <h2 id="projects-featured-heading" className={styles.groupTitle}>Featured builds</h2>
          <ul className={styles.grid}>
            {projects.slice(0, featuredCount).map((project, index) => (
              <ProjectCard key={project.slug} project={project} featured priority={index === 0} />
            ))}
          </ul>
        </section>
        <section className={styles.group} aria-labelledby="projects-more-heading">
          <h2 id="projects-more-heading" className={styles.groupTitle}>More projects</h2>
          <ul className={styles.grid}>
            {projects.slice(featuredCount).map((project) => (
              <ProjectCard key={project.slug} project={project} />
            ))}
          </ul>
        </section>
      </div>
    </section>
  );
}
