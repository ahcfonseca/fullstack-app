"use client";

import underline from "@/styles/underline.module.css";
import { CartMenu } from '@/features/cart/cart-menu';
import { categories, useCatalogCategory } from '@/features/products/catalog-category';
import Link from "next/link";
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from "react";
import { Container } from "./container";
import styles from "./site-header.module.css";

const navigation = [
  { label: "Discover", href: "#discover", category: null },
  ...categories.map(({ id, label }) => ({
    label: id === "all" ? "Shop all" : label,
    href: "#products",
    category: id,
  })),
];

type SiteHeaderProps = {
  account?: ReactNode;
};

export function SiteHeader({ account }: SiteHeaderProps) {
  const { setSelectedCategory } = useCatalogCategory();
  const [menuOpen, setMenuOpen] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const announcementRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  const links = navigation.map(({ label, href, category }) => (
    <Link key={label} className={underline.animatedUnderline} href={"/" + href} onClick={(event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (category) setSelectedCategory(category);
      setMenuOpen(false);
    }}>
      {label}
    </Link>
  ));

  useEffect(() => {
    const announcement = announcementRef.current;
    if (!announcement) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsStuck(!entry.isIntersecting && entry.boundingClientRect.bottom <= 0);
    });

    observer.observe(announcement);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!menuOpen) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menuButton.current?.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [menuOpen]);

  return (
    <>
      <div ref={announcementRef} className={styles.announcement}>
        <p className={styles.desktopAnnouncement}>
          GOOD TECH. BETTER LIVING.
          <span aria-hidden="true">—</span>
          Complimentary shipping on orders $100+
        </p>
        <p className={styles.mobileAnnouncement}>
          Good tech. Better living. Free shipping $100+
        </p>
      </div>

      <header className={styles.header} data-stuck={isStuck}>
        <a className={styles.skipLink} href="#main-content">Skip to content</a>
        <Container className={styles.navigation}>
          <Link className={styles.brand} href="/" aria-label="Techstore home">
            <strong>tech</strong><span>store</span>
          </Link>
          <nav className={styles.desktopNav} aria-label="Main navigation">
            {links}
          </nav>
          <div className={styles.actions}>
            <div className={styles.account}>
              {account}
            </div>
            <button className={styles.iconButton} type="button" aria-label="Search products" disabled>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 5 5" />
              </svg>
            </button>
            <CartMenu />
            <button
              ref={menuButton}
              className={[styles.iconButton, styles.menuButton].join(" ")}
              type="button"
              aria-label={menuOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={menuOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {menuOpen ? <path d="m5 5 14 14M5 19 19 5" /> : <path d="M3 6h18M3 12h18M3 18h18" />}
              </svg>
            </button>
          </div>
        </Container>

        <nav id="mobile-navigation" className={styles.mobileNav} aria-label="Mobile navigation" hidden={!menuOpen}>
          <Container>
            {links}
          </Container>
        </nav>
      </header>
    </>
  );
}
