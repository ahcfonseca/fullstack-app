import http from 'k6/http';
import { check, sleep } from 'k6';

const baseUrl = __ENV.BASE_URL || 'http://host.docker.internal:3004';
if (!/^http:\/\/(localhost|127\.0\.0\.1|host\.docker\.internal):3004$/.test(baseUrl)) {
  throw new Error('Catalog load tests must target the local API on port 3004.');
}

const arrivalRate = __ENV.ARRIVAL_RATE === undefined ? null : Number(__ENV.ARRIVAL_RATE);
if (arrivalRate !== null && (!Number.isInteger(arrivalRate) || arrivalRate < 1 || arrivalRate > 500)) {
  throw new Error('ARRIVAL_RATE must be an integer from 1 to 500.');
}

export const options = {
  ...(arrivalRate === null ? { vus: 5, duration: '30s' } : {
    scenarios: {
      catalog: {
        executor: 'constant-arrival-rate',
        rate: arrivalRate,
        timeUnit: '1s',
        duration: '30s',
        preAllocatedVUs: 20,
        maxVUs: 100,
      },
    },
  }),
  maxRedirects: 0,
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  // Initial local exercise targets, not measured production SLOs.
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
    checks: ['rate==1'],
    ...(arrivalRate === null ? {} : { dropped_iterations: ['count==0'] }),
  },
};

function getCatalog() {
  return http.get(`${baseUrl}/products?limit=20&offset=0`, {
    timeout: '5s',
    tags: { name: 'GET /products (first page)' },
  });
}

function validCatalog(response) {
  if (response.status !== 200) return false;
  try {
    const body = response.json();
    return Array.isArray(body.items) && body.items.length === 20 &&
      body.items.every((product) =>
        typeof product.sku === 'string' && product.sku.startsWith('LOAD-') &&
        Number.isInteger(product.id) && Number.isInteger(product.priceCents),
      );
  } catch {
    return false;
  }
}

export function setup() {
  if (!validCatalog(getCatalog())) {
    throw new Error('The isolated load API must be running with seeded LOAD products.');
  }
}

export default function () {
  const response = getCatalog();
  check(response, {
    'catalog returns HTTP 200': (result) => result.status === 200,
    'catalog contains 20 valid load fixtures': validCatalog,
  });
  // Arrival-rate scenarios already pace iteration starts.
  if (arrivalRate === null) sleep(1);
}
