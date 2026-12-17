import { HeroCarousel } from "./hero-carousel";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import styles from "./storefront-hero.module.css";

type StorefrontHeroProps = { imageSrc: string; imageAlt: string };

export function StorefrontHero({ imageSrc, imageAlt }: StorefrontHeroProps) {
  return (
    <section id="discover" className={styles.hero} aria-labelledby="hero-title">
      <Container>
        <HeroCarousel imageSrc={imageSrc} imageAlt={imageAlt}>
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
        </HeroCarousel>
      </Container>
    </section>
  );
}
