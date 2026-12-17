import underline from "@/styles/underline.module.css";
import Link from "next/link";
import { Container } from "./container";
import styles from "./site-footer.module.css";

const groups = [
  {
    title: "Explore",
    items: [
      { label: "Shop all", href: "#products" },
      { label: "Audio", href: "#audio" },
      { label: "Phones", href: "#products" },
      { label: "Wearables", href: "#products" },
    ],
  },
  {
    title: "About techstore",
    items: [
      { label: "Our story" },
      { label: "The journal", href: "#journal" },
      { label: "Our approach" },
    ],
  },
  {
    title: "Here to help",
    items: [
      { label: "Contact us" },
      { label: "Shipping & returns" },
      { label: "Warranty" },
      { label: "FAQs" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className={styles.footer}>
      <Container>
        <div className={styles.content}>
          <div>
            <Link href="/" className={styles.brand + " " + underline.animatedUnderline} aria-label="Techstore home">
              <strong>tech</strong><span>store</span>
            </Link>
            <p className={styles.statement}>Less, but better.<br />Tech for a life well lived.</p>
          </div>
          <nav className={styles.navigation} aria-label="Footer navigation">
            {groups.map((group) => (
              <div key={group.title}>
                <h2>{group.title}</h2>
                <ul>
                  {group.items.map((item) => (
                    <li key={item.label}>
                      {"href" in item ? <Link className={underline.animatedUnderline} href={"/" + item.href}>{item.label}</Link> : <span>{item.label}</span>}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <div className={styles.legal}>
          <p>© 2026 techstore. Designed for the everyday.</p>
          <div className={styles.legalLinks}><span>Privacy</span><span>Terms</span><span>Instagram</span></div>
          <p>United States / USD $</p>
        </div>
      </Container>
    </footer>
  );
}
