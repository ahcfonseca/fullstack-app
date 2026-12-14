import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: {
  'api-url': { type: 'string' },
  'web-url': { type: 'string' },
} });

function origin(text) {
  if (!text) throw new Error('Provide --api-url and optionally --web-url.');
  const url = new URL(text);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
      url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('Use an HTTPS origin or local HTTP origin without credentials, query, or path.');
  }
  return url;
}

const api = origin(values['api-url']);
const web = values['web-url'] ? origin(values['web-url']) : null;
const key = process.env.API_INTERNAL_KEY;
if (api.protocol === 'https:' && !key) {
  throw new Error('API_INTERNAL_KEY is required for an HTTPS deployment check. Load it from a private environment file.');
}
const apiHeaders = key ? { 'X-Internal-Api-Key': key } : {};
let failures = 0;

async function verify(base, path, label, headers, predicate) {
  try {
    const response = await fetch(new URL(path, base), {
      headers, redirect: 'manual', signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { /* HTML responses are checked as text. */ }
    if (!predicate(response, body, text)) {
      failures++;
      console.error(`[FAIL] ${label}: HTTP ${response.status}; request ID ${response.headers.get('x-request-id') ?? 'unavailable'}`);
      return;
    }
    console.log(`[PASS] ${label}`);
  } catch {
    failures++;
    console.error(`[FAIL] ${label}: request unavailable or timed out.`);
  }
}

if (key) {
  await verify(api, '/products?limit=1', 'API rejects missing internal authentication', {},
    (response) => response.status === 401);
}
await verify(api, '/health', 'API liveness', apiHeaders,
  (response, body) => response.status === 200 && body?.status === 'ok');
await verify(api, '/ready', 'Database readiness', apiHeaders,
  (response, body) => response.status === 200 && body?.status === 'ready');
await verify(api, '/products?limit=1&offset=0', 'Catalog query', apiHeaders,
  (response, body) => response.status === 200 && Array.isArray(body?.items) &&
    body.items.length <= 1 && body.items.every((item) =>
      Number.isInteger(item.id) && Number.isInteger(item.priceCents)));
await verify(api, '/orders', 'Orders reject missing user authentication', apiHeaders,
  (response) => response.status === 401);

if (web) {
  // Internal API credentials are never sent to frontend URLs.
  await verify(web, '/', 'Storefront HTML and catalog availability', {},
    (response, _body, text) => response.status === 200 &&
      response.headers.get('content-type')?.includes('text/html') &&
      /<title>[^<]*Techstore/i.test(text) &&
      !text.includes('Products are temporarily unavailable. Please try again later.'));
  await verify(web, '/login', 'Sign-in page HTML', {},
    (response, _body, text) => response.status === 200 &&
      response.headers.get('content-type')?.includes('text/html') &&
      text.includes('<form') && text.includes('Sign in'));
} else {
  console.log('[SKIP] Frontend checks: --web-url was not supplied.');
}
console.log(failures === 0 ? 'Deployment smoke checks passed.' : `${failures} deployment smoke check(s) failed.`);
process.exitCode = failures > 0 ? 1 : 0;
