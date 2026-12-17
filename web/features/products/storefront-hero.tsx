import Image from "next/image";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import styles from "./storefront-hero.module.css";

type StorefrontHeroProps = { imageSrc: string; imageAlt: string };

export function StorefrontHero({ imageSrc, imageAlt }: StorefrontHeroProps) {
  return (
    <section id="discover" className={styles.hero} aria-labelledby="hero-title">
      <Container>
        <div className={styles.composition}>
          <div>
            <p className={styles.eyebrow}>
              <span className={styles.dot} aria-hidden="true" />
              THE NEXT EVERYDAY / VOL. 01
            </p>
            <h1 id="hero-title" className={styles.title}>
              Less noise.<br />More<br />possibility.
            </h1>
            <p className={styles.description}>
              Thoughtfully chosen tech. Beautifully designed for the way you move through life.
            </p>
            <ButtonLink href="#products" size="large" className={styles.cta}>
              Find your next favorite
            </ButtonLink>
          </div>
          <figure className={styles.figure}>
            <div className={styles.imageViewport}>
              <div className={styles.imageCrop}>
                <Image src={imageSrc} alt={imageAlt} fill
                  loading="eager" fetchPriority="high"
                  sizes="(max-width: 880px) calc(100vw - 40px), (max-width: 1440px) 50vw, 717px"
                  className={styles.image} />
              </div>
            </div>
            <figcaption className={styles.caption}>
              <span>SOUND, REIMAGINED.</span>
              <a className="animatedUnderline" href="#products">Meet the Studio One</a>
            </figcaption>
          </figure>
        </div>
        <div className={styles.collectionNote}>
          <span>01 — 03</span>
          <span className={styles.desktopNote}>LESS, BUT BETTER. ALWAYS.</span>
          <span className={styles.mobileNote}>CURATED, NOT COMPLICATED</span>
        </div>
      </Container>
    </section>
  );
}
