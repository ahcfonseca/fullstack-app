import Image from "next/image";
import { Container } from "@/components/layout/container";
import { ButtonLink } from "@/components/ui/button";
import styles from "./audio-campaign.module.css";

type AudioCampaignProps = {
  imageSrc: string;
  imageAlt: string;
};

export function AudioCampaign({ imageSrc, imageAlt }: AudioCampaignProps) {
  return (
    <section id="audio" className={styles.section} aria-labelledby="audio-title">
      <Container>
        <div className={styles.panel}>
          <div className={styles.copy}>
            <p className={styles.eyebrow}>TUNE IN. ZONE OUT.</p>
            <h2 id="audio-title" className={styles.title}>
              Your world,<br />on a better<br />frequency.
            </h2>
            <p className={styles.description}>
              From the first track to the last train.<br />
              Find the sound that moves with you.
            </p>
            <ButtonLink href="#products" variant="accent" className={styles.cta}>
              Explore audio
            </ButtonLink>
          </div>
          <div className={styles.visual}>
            <Image
              src={imageSrc}
              alt={imageAlt}
              fill
              sizes="(max-width: 880px) calc(100vw - 40px), (max-width: 1440px) 46vw, 646px"
              className={styles.image}
            />
          </div>
        </div>
      </Container>
    </section>
  );
}
