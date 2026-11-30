import { Container } from "@/components/layout/container";
import styles from "./newsletter.module.css";

export function Newsletter() {
  return (
    <section id="newsletter" className={styles.section} aria-labelledby="newsletter-title">
      <Container className={styles.content}>
        <div>
          <p className={styles.eyebrow}>STAY IN THE LOOP</p>
          <h2 id="newsletter-title">Good things.<br />In your inbox.</h2>
        </div>
        <div className={styles.signup}>
          <div className={styles.field}>
            <label className={styles.srOnly} htmlFor="newsletter-email">Email address</label>
            <input id="newsletter-email" name="email" type="email" autoComplete="email"
              placeholder="Your email address" aria-describedby="newsletter-description newsletter-privacy" />
            <button type="button" disabled aria-label="Subscribe to the newsletter">
              Join
            </button>
          </div>
          <p id="newsletter-description" className={styles.description}>
            New drops, fresh perspectives. Only the good stuff.
          </p>
          <p id="newsletter-privacy" className={styles.privacy}>
            By subscribing, you agree to our Privacy Policy.
          </p>
        </div>
      </Container>
    </section>
  );
}
