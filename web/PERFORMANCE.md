# Frontend performance measurements

## Initial homepage measurement — 2026-12-10

Source: user-supplied Chrome Lighthouse screenshots. The requested workflow was a local production build (`npm run build` followed by `npm start`), an anonymous session, and mobile navigation analysis. Exact Chrome/Lighthouse versions, hardware, and throttling settings were not captured in the screenshots. Record these settings in subsequent reports before treating runs as directly comparable.

| Metric | Reported value |
| --- | --- |
| Performance score | 98 |
| Accessibility score | 100 |
| Best Practices score | 100 |
| SEO score | 100 |
| First Contentful Paint | 0.9 s |
| Largest Contentful Paint | 2.5 s |
| Total Blocking Time | 40 ms |
| Cumulative Layout Shift | 0 |
| Speed Index | 0.9 s |

These are rounded results from one laboratory run, not field percentiles or a performance guarantee. The automated accessibility score does not replace manual evaluation. INP was not measured by this navigation report; TBT is a separate laboratory metric.

## Reported insights

- Render-blocking requests: estimated savings of 170 ms.
- LCP request discovery warning.
- Network dependency tree warning.
- Legacy JavaScript: estimated savings of 13 KiB.
- Unused JavaScript: estimated savings of 28 KiB.
- DOM size and LCP breakdown diagnostics.
- Back/forward cache restoration prevented: two reasons, not expanded in the screenshots.
- Four long main-thread tasks reported.

Estimated savings are diagnostic estimates, not measured gains, and should not be added together as an expected improvement.

## Current investigation

Expanded screenshots identify the hero image as the LCP element. Discovery in the initial document and avoidance of lazy loading both pass. The failed requirement is an explicit high fetch priority on the image/preload request.

The expanded breakdown reports 20 ms time to first byte, 50 ms resource load delay, 10 ms resource load duration, and 80 ms element render delay. These values are recorded as displayed; they must not be substituted for the summary's 2.5 s LCP without accounting for the report's measurement/simulation settings.

At baseline, `features/products/storefront-hero.tsx` used Next.js Image with `preload`, responsive `sizes`, and a reserved aspect ratio. A subsequent report still showed the priority warning. Inspection confirmed that both the source and the running homepage HTML still used the original preload without a high-priority hint, so that report was not an after-change measurement.

| Metric | First unchanged run | Second unchanged run |
| --- | --- | --- |
| Performance score | 98 | 96 |
| FCP | 0.9 s | 0.9 s |
| LCP | 2.5 s | 2.7 s |
| TBT | 40 ms | 40 ms |
| CLS | 0 | 0 |
| Speed Index | 0.9 s | 0.9 s |

The second report lists a critical network path of 80 ms, two CSS resources of 5.60 KiB and 3.58 KiB, 284 DOM elements, depth 9, and a forced-reflow insight. Its LCP breakdown reports 20 ms TTFB, 20 ms resource delay, 20 ms download duration, and 120 ms render delay. These observations alone do not establish a regression or a specific cause.

The source now replaces `preload` with `loading="eager"` and `fetchPriority="high"`, following the installed Next.js Image guidance. Inspection of the served homepage confirmed both attributes on the hero image.

## Current follow-up measurement

The user identified the preceding 96-point report (LCP 2.7 s, TBT 50 ms) as possibly collected in the wrong tab. Exclude it from the comparison. The replacement screenshots report:

| Metric | Reported value |
| --- | --- |
| Performance score | 98 |
| Accessibility / Best Practices / SEO | 100 / 100 / 100 |
| FCP | 0.9 s |
| LCP | 2.5 s |
| TBT | 30 ms |
| CLS | 0 |
| Speed Index | 0.9 s |

Render-blocking CSS totals 9.2 KiB across two resources (5.6 KiB and 3.6 KiB), with estimated savings of 220 ms. The displayed LCP breakdown is 20 ms TTFB, 30 ms resource load delay, 10 ms resource load duration, and 70 ms element render delay. The screenshots do not show the LCP discovery audit, so its pass/fail status remains unverified.

The current score and rounded LCP match the initial measurement. TBT is 10 ms lower in this sample, but a single run does not establish a repeatable improvement caused by the priority change. Keep the targeted priority hint; defer further CSS changes until repeated measurements identify a meaningful bottleneck.

## Comparison procedure

1. Use the same production build mode, URL, authentication state, viewport, Chrome/Lighthouse version, throttling settings, and hardware.
2. Confirm that the intended product catalog loads; a fallback page is a different scenario.
3. Record whether image optimization and other server caches are warm or cold.
4. Repeat at least three times and compare median metric values, not only the aggregate score.
5. Apply one targeted change, rebuild, and repeat under the same conditions.
6. Record transferred JavaScript/image sizes from the report before assigning resource budgets. They were not provided in the initial screenshots.

For field monitoring, LCP, CLS, and INP need representative user measurements. Availability, response time, and frontend rendering measurements describe different parts of the experience.

References: [Lighthouse performance scoring](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring), [LCP request discovery](https://developer.chrome.com/docs/performance/insights/lcp-discovery), and [Largest Contentful Paint](https://web.dev/articles/lcp).
