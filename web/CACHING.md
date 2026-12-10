# Data freshness and cache policy

## Current policy

| Data | Read policy | Mutation and refresh behavior |
| --- | --- | --- |
| Public catalog | `getProducts` uses `cache: 'no-store'`. Its response includes stock, so the full payload is not persistently cached. | Product and stock actions revalidate `/admin/products` and `/`. |
| Stock and purchase prices | Cart displays its loaded product data; checkout validates current values in PostgreSQL. | Conditional stock updates and order creation are transactional. Browser state is not stock authority. |
| Current account/profile | Server-only requests read the session cookie and use `no-store`. | Profile updates revalidate the root layout. Sign-in sets the session cookie; sign-out revokes the session and deletes the cookie. |
| Saved cart | Root layout reads the authenticated cart without persistent fetch caching. The provider maintains tab state and serializes writes. | Mutations persist IDs/quantities through a Server Action. Changes in account identity reset provider ownership. The action checks the expected account ID before persisting. |
| Wishlists | Authenticated server-only requests use `no-store`. | Mutations revalidate `/wishlists` with the `layout` scope, including nested detail routes. |
| Orders | List and detail requests use `no-store` and the current session token. | Successful checkout returns a confirmation and clears the cart. Order reads fetch current data when their routes render. |

The HTML proxy sends `Cache-Control: private, no-store` for matched routes because responses carry per-request CSP nonces. API keys and session-dependent responses must never become public cache entries.

## Different cache layers

`fetch(..., { cache: 'no-store' })` opts a request out of the persistent Next.js Data Cache. It does not mean every browser-side state container is empty or that all forms of reuse are disabled.

`getCurrentUser` is wrapped once at module scope with React `cache()`. During a Server Component render, callers such as the root layout and account status share the same pending promise/result. React resets this memoization for each server request; it does not persist a user's session across requests. The underlying fetch still uses `no-store` and its timeout. Calls outside a Server Component cache context still execute normally, so Server Actions do not depend on this optimization for correctness.

Client navigation also involves the Next.js Router Cache. Session-cookie mutations in Server Actions invalidate it; data mutations use the `revalidatePath` calls described above. React Context retains cart state separately and must respond to account changes. The browser HTTP cache is another layer governed by response headers.

No persistent `force-cache`, `use cache`, or tag-based strategy is currently used for these API reads. Public catalog metadata could be separated from stock before introducing measured caching, with explicit invalidation after administrative changes. Private profile/cart/order data must stay scoped to the authenticated account.

## Verification

- `tests/e2e/account.spec.ts`: profile mutation and persistence after reload.
- `tests/e2e/cart-persistence.spec.ts`: cart recovery after sign-out/sign-in.
- `tests/e2e/account-isolation.spec.ts`: two accounts in the same browser context, linked client navigation, separate profiles/carts, and recovery of the first account's data after switching back.
- Existing administration and wishlist tests verify visible updates after their mutations.

The account-isolation test deliberately uses links and Server Actions after the initial navigation instead of reloading the browser between accounts. This covers session changes alongside client-side navigation and provider state. It does not substitute for API ownership checks or cover every browser back/forward history scenario.
