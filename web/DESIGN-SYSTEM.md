# Techstore design system

The component catalog is available at `/design-system`. It contains static examples and is excluded from indexing. Product rules, data fetching, authentication, and mutations belong to features, not UI primitives.

## Foundations

- Use the semantic tokens in `styles/tokens.css`: surfaces, text, borders, actions, feedback, spacing, radii, typography, focus, and motion.
- Inter is supplied by the root layout. Controls inherit the font.
- Use `Container` for page gutters and maximum width. Use feature CSS Modules for page composition.
- Primary is the main action, secondary is supporting, and accent is reserved for emphasis. Use a visible label for every action.
- Focus is visible with an outline. Interactive targets have a minimum height of 44 CSS pixels; checkbox labels include this target area.
- The application currently has one light theme. Add semantic theme overrides only when a product requirement justifies another theme.

## Components

| Component | Contract and usage |
| --- | --- |
| `Button` | Native button properties and ref, primary/secondary/accent variants, default/large sizes. Defaults to `type="button"`; explicitly use `submit` in forms. Disable while an action is pending. |
| `ButtonLink` | Next.js Link with button presentation. Use for navigation, never for submitting a form. |
| `TextField` | Visible `label`, optional `description` and `error`, native text-like input properties and ref. Custom `className` applies to the control. Does not implement validation rules. |
| `Textarea` | The same field contract with a vertically resizable native textarea. |
| `Select` | The same field contract, with native options as children. Native keyboard behavior is retained. |
| `Checkbox` | Native checkbox properties, label, optional help and error. Use `checked` with `onChange` or `defaultChecked`. |
| `Feedback` | info/success/error tones. Errors default to `alert`; other messages default to `status`. Render feedback when state changes; do not duplicate the same live announcement in multiple places. |
| `Dialog` | Trigger, title, optional description, and content. Uses native `showModal()` for focus containment, Escape, background inertness, and focus restoration. Does not own form submission. |
| `Menu` | Navigation disclosure containing links. Enter/Space opens it, Tab visits links, Escape closes and restores focus. Also closes on outside pointer interaction or focus leaving. It deliberately uses native navigation semantics rather than an ARIA application menu. |
| `Tabs` | Labeled tablist and items with stable unique IDs, labels, and content. Arrow keys wrap; Home/End select boundaries. Inactive panels are hidden. Use tabs for related content, not route navigation. |
| `Table` | Required caption, semantic table children, optional native table props. Supply `scope` on headers. Wrapper supports keyboard scrolling when content overflows. |
| `Pagination` | Current page, optional previous/next URLs, navigation label. Fetching, parameter validation, and URL generation remain in the page. |
| `Skeleton` / `LoadingState` | Decorative placeholders and a meaningful status label. Animation is disabled for reduced motion. Never replace an accessible loading label with decoration alone. |

Field IDs are generated with `useId` unless supplied explicitly. Help and errors are associated using `aria-describedby`; existing external descriptions are preserved. A nonempty error sets `aria-invalid`. Keep authentication failures at form level when they cannot be attributed to one field.

## Existing integrations

Login, registration, profile, product administration, stock adjustment, and wishlist forms use the shared fields. Their schemas and Server Actions retain responsibility for validation and persistence. Checkout and forms use shared feedback. Orders and product administration use pagination. Account, orders, wishlists, and administration use loading placeholders.

## Verification

```powershell
npm.cmd run lint
npm.cmd run build
npm.cmd run test:e2e
```

`tests/e2e/design-system.spec.ts` checks labels, descriptions, invalid/read-only/disabled controls, native form interactions, dialog focus and dismissal, tab keyboard navigation, navigation dismissal, table and pagination semantics, mobile overflow, and reduced motion. Existing end-to-end tests check the actual feature flows after component adoption.

The `Browser and design system checks` CI job runs this suite with Chromium and an isolated PostgreSQL database. It installs both applications and applies migrations before Playwright starts the seed and servers. CI does not depend on local `.env.e2e` files. Traces and screenshots from failures are uploaded as artifacts.

Manual review still includes a screen reader, zoom, high contrast settings, and mobile/desktop keyboard journeys. Automated interaction checks alone do not establish WCAG 2.2 AA conformance.

`tests/e2e/accessibility.spec.ts` uses `@axe-core/playwright` to scan the catalog, sign-in, and registration pages at desktop and mobile widths, plus the open example dialog. The scans include WCAG 2.0/2.1/2.2 A/AA rule tags supported by axe. Each test attaches violations and incomplete findings as JSON; incomplete findings require manual review rather than being treated as passing checks. The suite does not disable rules or exclude failing elements.

Run these scans separately with `npm.cmd run test:e2e -- tests/e2e/accessibility.spec.ts`.

## Visual regression

The separate visual suite captures the static component catalog and the open dialog at 1440px and 390px widths. It starts only the frontend on port 3200 and uses `.next-visual` for its production build. No API or database is required for these unauthenticated catalog pages.

```powershell
npm.cmd run test:visual
```

Reference PNGs are versioned in `tests/visual/design-system.spec.ts-snapshots`. The baseline platform is Windows with the Chromium version supplied by the locked Playwright dependency. The `Visual regression checks` CI job also runs on Windows; rendering can still vary with OS image changes, so inspect differences before replacing references. Font loading, viewport size, locale, timezone, pixel ratio, light theme, and reduced motion are configured explicitly.

Visual tests use `channel: 'chromium'` to run the full Chromium browser in its new headless mode rather than the separate headless shell. Install Chromium with `npx.cmd playwright install chromium`; an installation using only `--only-shell` is insufficient for this suite.

Changing browser mode alone did not eliminate select text differences between executions. The Select component now uses CSS appearance and an SVG indicator while retaining the native control's semantics and keyboard behavior. Native appearance is restored in forced-colors mode. Screenshot preparation explicitly loads fonts for selected option text and waits for rendering frames. A delayed-font scenario compares against the same catalog reference. Pixel tolerances remain unchanged.

After an intentional design change, regenerate and inspect the images before committing them:

```powershell
npm.cmd run test:visual:update
```

The regular comparison command never creates or updates baselines. CI runs comparisons only and uploads failure artifacts. A missing or changed reference must be addressed through a reviewed commit. Other operating systems need their own reviewed baselines.

## Remaining frontend quality work

- Complete manual screen-reader, zoom, and high-contrast reviews of critical flows.
- Measure production Core Web Vitals and resource sizes under documented conditions before assigning performance budgets.
- Complete the cache/invalidation and public metadata review. Private account and cart data must remain isolated between sessions.

These application quality tasks are separate from the reusable component implementation.
