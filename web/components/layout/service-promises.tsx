import { Container } from "./container";
import styles from "./service-promises.module.css";

const promises = [
  {
    id: "delivery",
    title: "On your doorstep. On us.",
    description: "Free shipping on all orders over $100.",
  },
  {
    id: "returns",
    title: "Take your time.",
    description: "30-day returns. No second thoughts.",
  },
  {
    id: "warranty",
    title: "Good tech. Great backup.",
    description: "A 2-year warranty on every device.",
  },
] as const;

function ServiceIcon({ name }: { name: (typeof promises)[number]["id"] }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden="true">
      {name === "delivery" && <>
        <path d="M2 5h15v16H2V5Zm15 6h5l4 5v5h-9" />
        <circle cx="7" cy="22" r="2.5" />
        <circle cx="21" cy="22" r="2.5" />
      </>}
      {name === "returns" && <>
        <path d="M5 3v8h8" />
        <path d="M5 11a10 10 0 1 1 0 10" />
      </>}
      {name === "warranty" && <>
        <path d="m14 2 10 5v8c0 5-10 11-10 11S4 20 4 15V7l10-5Z" />
        <path d="m9 14 3 3 7-8" />
      </>}
    </svg>
  );
}

export function ServicePromises() {
  return (
    <section className={styles.section} aria-label="Shopping benefits">
      <Container>
        <ul className={styles.list}>
          {promises.map((promise) => (
            <li key={promise.id} className={styles.item}>
              <ServiceIcon name={promise.id} />
              <div>
                <h2 className={styles.title}>{promise.title}</h2>
                <p className={styles.description}>{promise.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </Container>
    </section>
  );
}
