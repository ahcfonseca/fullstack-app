"use client";

import underline from "@/styles/underline.module.css";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import styles from "./storefront-hero.module.css";

type Props = { children: ReactNode; imageSrc: string; imageAlt: string };

export function HeroCarousel({ children, imageSrc, imageAlt }: Props) {
  const slides = [
    { src: imageSrc, alt: imageAlt, caption: "SOUND, REIMAGINED.", product: "Studio One" },
    { src: "/images/hero-arc-watch.webp", alt: "Sand Arc Watch with a green activity display", caption: "FIND YOUR RHYTHM.", product: "Arc Watch" },
    { src: "/images/hero-buds-air.webp", alt: "Ivory Buds Air with an open charging case", caption: "SMALL SIZE. BIG SOUND.", product: "Buds Air" },
  ];
  const [active, setActive] = useState(0);
  const [previous, setPrevious] = useState<number | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const slide = slides[active];

  function move(direction: number) {
    if (pending !== null) return;
    setFailed(false);
    const next = (active + direction + slides.length) % slides.length;
    if (next === previous) {
      setPrevious(active);
      setActive(next);
    } else {
      setPrevious(null);
      setPending(next);
    }
  }

  return (
    <>
      <div className={styles.composition}>
        {children}
        <figure className={styles.figure} aria-label="Featured products" aria-roledescription="carousel">
          <div className={styles.imageViewport} aria-busy={pending !== null}>
            {slides.map(({ src, alt }, index) => (
              (index === active || index === pending || index === previous) && (
                <div key={src} className={index === 0 ? styles.imageCrop : styles.frame}
                  data-entering={index === active && previous !== null}
                  hidden={index === pending}
                  aria-hidden={index !== active}>
                  <Image src={src} alt={alt} fill loading="eager"
                    fetchPriority={index === 0 ? "high" : "auto"}
                    sizes="(max-width: 880px) calc(100vw - 40px), (max-width: 1440px) 50vw, 717px"
                    className={styles.image}
                    onLoad={() => {
                      if (index === pending) {
                        setPrevious(active);
                        setActive(index);
                        setPending(null);
                      }
                    }}
                    onError={() => {
                      if (index === pending) {
                        setPending(null);
                        setFailed(true);
                      }
                    }}
                  />
                </div>
              )
            ))}
          </div>
          <figcaption className={styles.caption} aria-live="polite" aria-atomic="true">
            <span>{failed ? "Image unavailable. Try again." : slide.caption}</span>
            <a className={underline.animatedUnderline} href="#products">Meet the {slide.product}</a>
          </figcaption>
        </figure>
      </div>
      <div className={styles.collectionNote}>
        <div className={styles.controls}>
          <button type="button" aria-label="Previous slide" onClick={() => move(-1)}>←</button>
          <span>0{active + 1} — 0{slides.length}</span>
          <button type="button" aria-label="Next slide" onClick={() => move(1)}>→</button>
        </div>
        <span className={styles.desktopNote}>LESS, BUT BETTER. ALWAYS.</span>
        <span className={styles.mobileNote}>CURATED, NOT COMPLICATED</span>
      </div>
    </>
  );
}
