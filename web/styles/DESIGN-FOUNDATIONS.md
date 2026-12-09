# Techstore design foundations

Reference: the supplied FORM desktop (1440px) and mobile (390px) storefront PNG exports. Inter is the confirmed typeface. Flat background colors were sampled from the desktop export; typography, spacing, radii and responsive interpolation are estimates from the references, not extracted Figma variables.

## Usage

- Import `tokens.css` through `app/globals.css`. Use semantic variables in component styles; Tailwind `font-sans` uses Inter.
- Use background for the page, surface-muted for editorial sections, surface-hero for the hero, surface-feature for the audio campaign and surface-inverse for the footer.
- Pair primary with on-primary, accent with on-accent, and inverse surfaces with text-inverse. Use text-inverse-muted for secondary copy on dark surfaces.
- Use pill-shaped controls, 12px product-image corners and 24px campaign panels. Product cards have open backgrounds without decorative shadows.
- Keep content within 1312px, with gutters approaching 20px on mobile and 64px on desktop. Use two product columns on mobile and four on wide screens as content permits.
- Use regular-weight display headings with tight tracking, medium-weight controls and small uppercase section labels. Avoid fixed text heights.

## Accessibility and extensions

Interactive targets should be at least 44px high, including compact product actions whose visible pill may be smaller. Preserve visible keyboard focus; on dark surfaces override the focus color with `--color-focus-inverse`. Motion added to components must respect `prefers-reduced-motion`.

Hover, focus, disabled and danger colors are implementation additions: the screenshots show the default storefront state only. Validate contrast and behavior in each component. No automatic dark theme is defined by these references.

The storefront and shared UI components use these foundations. See the [design system documentation](../DESIGN-SYSTEM.md) for component contracts and the [project README](../../README.md) for backend and frontend setup.
