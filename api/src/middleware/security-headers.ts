import helmet from 'helmet';

export function createSecurityHeaders(isProduction: boolean) {
  return helmet({
    strictTransportSecurity: isProduction
      ? { maxAge: 31536000, includeSubDomains: false }
      : false,
    contentSecurityPolicy: {
      directives: {
        upgradeInsecureRequests: isProduction ? [] : null,
      },
    },
  });
}
