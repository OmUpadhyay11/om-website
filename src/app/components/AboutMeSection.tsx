"use client";

import dynamic from "next/dynamic";
import { useEffect, type CSSProperties } from "react";
import { GraduationCap } from "lucide-react";
import { FaBasketballBall, FaFutbol, FaUserNinja } from "react-icons/fa";
import Image from "next/image";
import styles from "./AboutMeSection.module.css";

const WorldTravelMap = dynamic(() => import("./WorldTravelMap"), {
  loading: () => (
    <div
      className={styles.galleryLoading}
      aria-busy="true"
      aria-label="Loading map"
    />
  ),
});

const sports = [
  {
    title: "Club-Level Soccer",
    years: "7 years",
    image: "/young_soccer_pic.JPG",
    alt: "Club-level soccer photo",
    position: "50% 46%",
    Icon: FaFutbol,
    featured: true,
  },
  {
    title: "Taekwondo Black Belt",
    years: "10 years",
    image: "/blackbelt.jpeg",
    alt: "Taekwondo black belt photo",
    position: "50% 44%",
    Icon: FaUserNinja,
  },
  {
    title: "High School Varsity Basketball MVP",
    years: "3 years",
    image: "/osa_ballMVP.jpeg",
    alt: "Basketball MVP award photo",
    position: "50% 58%",
    Icon: FaBasketballBall,
  },
];

export default function AboutMeSection({ showMap = true }: { showMap?: boolean }) {
  useEffect(() => {
    const onQuickJump = (event: Event) => {
      const custom = event as CustomEvent<string>;
      if (custom.detail !== "about") return;

      requestAnimationFrame(() => {
        const el = document.getElementById("about");
        if (!el) return;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    };

    window.addEventListener("quick-jump", onQuickJump as EventListener);
    return () => window.removeEventListener("quick-jump", onQuickJump as EventListener);
  }, []);

  return (
    <article id="about" className={styles.about} aria-labelledby="about-name">
      <header className={styles.hero}>
        <div>
          <p className={styles.eyebrow}>About Me</p>
          <h1 id="about-name">Om Upadhyay</h1>
          <p className={styles.intro}>
            I&apos;m a Mechatronics Engineering student at the University of
            Waterloo with 3 co-op terms of professional experience in
            manufacturing automation. I&apos;ve programmed industrial robots
            and cobots, designed and manufactured end-of-arm tooling that runs
            in production, and worked on cutting-edge R&amp;D projects in the
            automotive industry.
          </p>
        </div>
        <div className={styles.education}>
          <GraduationCap size={24} strokeWidth={1.6} aria-hidden="true" />
          <p className={styles.degree}>Mechatronics Engineering</p>
          <p className={styles.school}>University of Waterloo</p>
          <p className={styles.year}>Class of 2029</p>
        </div>
      </header>

      <section id="about-athletics" className={styles.athletics} aria-labelledby="about-athletics-title">
        <h2 id="about-athletics-title" className={styles.sportsHeading}>Athletics</h2>
        <ul className={styles.sports}>
          {sports.map(({ title, years, image, alt, position, Icon, featured }) => (
            <li key={title} className={featured ? `${styles.sport} ${styles.featured}` : styles.sport}>
              <div className={styles.photo} style={{ "--image-position": position } as CSSProperties}>
                <Image
                  src={image}
                  alt={alt}
                  fill
                  sizes={featured ? "(min-width: 1072px) 410px, (min-width: 681px) 40vw, 37vw" : "(min-width: 1072px) 245px, (min-width: 681px) 24vw, 37vw"}
                />
              </div>
              <div className={styles.sportCopy}>
                {featured && <Icon size={17} aria-hidden="true" />}
                <h3>{title}</h3>
                <p className={featured ? undefined : styles.sportMeta}>
                  {!featured && <Icon size={15} aria-hidden="true" />}
                  {years}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {showMap && (
        <div id="about-gallery" className={styles.gallery}>
          <WorldTravelMap galleryId="about-travel-gallery" />
        </div>
      )}
    </article>
  );
}
