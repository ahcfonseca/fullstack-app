import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const endpoint = 'http://127.0.0.1:3004/metrics';
const durationMs = 60_000;
const rows = [];
let failedSamples = 0;

function readMetric(text, pattern) {
  const match = pattern.exec(text);
  if (!match) throw new Error('Expected pool metric is missing.');
  const value = Number(match[1]);
  if (!Number.isFinite(value)) throw new Error('Invalid pool metric.');
  return value;
}

console.log('Sampling the local load API pool for 60 seconds. Start k6 in another terminal now.');
const started = Date.now();
while (Date.now() - started < durationMs) {
  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(2000) });
    if (!response.ok) throw new Error('Metrics endpoint is unavailable.');
    const text = await response.text();
    rows.push({
      timestamp: new Date().toISOString(),
      active: readMetric(text, /^database_pool_connections\{[^}]*state="active"[^}]*\}\s+([\d.eE+-]+)\s*$/m),
      idle: readMetric(text, /^database_pool_connections\{[^}]*state="idle"[^}]*\}\s+([\d.eE+-]+)\s*$/m),
      waiting: readMetric(text, /^database_pool_waiting_requests\s+([\d.eE+-]+)\s*$/m),
    });
  } catch {
    failedSamples++;
  }
  await sleep(500);
}

if (rows.length === 0) throw new Error('No pool samples collected. Check the API on port 3004.');
const directory = new URL('../test-results/load/', import.meta.url);
await mkdir(directory, { recursive: true });
const filename = `pool-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
const output = new URL(filename, directory);
await writeFile(output, [
  'timestamp,active,idle,waiting',
  ...rows.map((row) => `${row.timestamp},${row.active},${row.idle},${row.waiting}`),
].join('\n') + '\n');

console.log(JSON.stringify({
  samples: rows.length,
  failedSamples,
  maxActive: Math.max(...rows.map((row) => row.active)),
  maxIdle: Math.max(...rows.map((row) => row.idle)),
  maxWaiting: Math.max(...rows.map((row) => row.waiting)),
  samplesWithWaiting: rows.filter((row) => row.waiting > 0).length,
  output: fileURLToPath(output),
}, null, 2));
console.log('These are point-in-time samples; short queue spikes can occur between samples.');
if (failedSamples > 0) process.exitCode = 1;
