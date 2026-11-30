import Image from "next/image";
import { Container } from "@/components/layout/container";
import styles from "./journal.module.css";

const stories = [
  {
    id: "considered-workspace",
    title: "Good design gets out of your way.",
    category: "DESIGN / 5 MIN READ",
    imageSrc: "/images/Considered workspace photograph.png",
    imageAlt: "A sunlit wooden desk with a laptop and a ceramic vase",
  },
  {
    id: "switching-off",
    title: "The art of switching off.",
    category: "SOUND / 4 MIN READ",
    imageSrc: "/images/The art of switching off photograph.png",
    imageAlt: "A person listening to music through green headphones outdoors",
  },
];

export function Journal() {
  return (
    <section id="journal" className={styles.section} aria-labelledby="journal-title">
      <Container>
        <div className={styles.heading}>
          <div>
            <p className={styles.eyebrow}>THE TECHSTORE JOURNAL</p>
            <h2 id="journal-title">A little perspective.</h2>
          </div>
          <span className={styles.allStories}>All stories</span>
        </div>
        <div className={styles.grid}>
          {stories.map((story) => (
            <article key={story.id} aria-labelledby={story.id}>
              <div className={styles.visual}>
                <Image src={story.imageSrc} alt={story.imageAlt} fill
                  sizes="(max-width: 880px) calc(100vw - 40px), (max-width: 1440px) 46vw, 644px"
                  className={styles.image} />
              </div>
              <p className={styles.category}>{story.category}</p>
              <div className={styles.storyHeading}>
                <h3 id={story.id}>{story.title}</h3>
              </div>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}
