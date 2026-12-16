export async function register() {
  if (
    process.env.NEXT_RUNTIME !== 'nodejs' ||
    process.env.NODE_ENV !== 'development' ||
    process.env.VERCEL === '1' ||
    process.env.OTEL_ENABLED !== '1'
  ) {
    return;
  }

  const { startTracing } = await import('./lib/observability/tracing');
  startTracing();
}
