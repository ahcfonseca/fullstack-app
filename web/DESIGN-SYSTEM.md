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

## Remaining lesson 11 work

- Establish reviewed visual screenshot baselines on the same OS/browser used by CI, then enable visual comparisons. Do not generate unreviewed baselines automatically in CI.
- Measure production Core Web Vitals and resource sizes under documented conditions before assigning performance budgets.
- Complete the cache/invalidation and public metadata review. Private account and cart data must remain isolated between sessions.

These application quality tasks are separate from the reusable component implementation.
