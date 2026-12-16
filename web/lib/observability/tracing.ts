import { NodeSDK } from '@opentelemetry/sdk-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { SafeTraceExporter } from './trace-exporter';

const tracingGlobal = globalThis as typeof globalThis & {
  techstoreWebTracing?: NodeSDK;
};

export function startTracing() {
  if (
    process.env.OTEL_ENABLED !== '1' ||
    process.env.NODE_ENV !== 'development' ||
    process.env.VERCEL === '1'
  ) {
    return;
  }

  if (tracingGlobal.techstoreWebTracing) {
    return tracingGlobal.techstoreWebTracing;
  }

  const sdk = new NodeSDK({
    serviceName: 'techstore-web',
    autoDetectResources: false,
    resource: resourceFromAttributes({
      'deployment.environment.name': 'development',
    }),
    traceExporter: new SafeTraceExporter(
      new OTLPTraceExporter({
        url: 'http://127.0.0.1:4318/v1/traces',
        timeoutMillis: 5000,
      }),
    ),
    metricReaders: [],
    logRecordProcessors: [],
    instrumentations: [],
  });

  sdk.start();
  tracingGlobal.techstoreWebTracing = sdk;

  return sdk;
}
