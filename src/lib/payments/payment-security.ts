/**
 * Fail-closed payment security gates shared by provider routes.
 * These helpers intentionally contain no network or database dependencies so
 * production/test-mode behaviour can be covered by deterministic unit tests.
 */
export function canAllowUnsignedCoupiWebhook(input: {
  nodeEnv?: string;
  testMode: boolean;
  hasSecret: boolean;
  explicitOptIn?: string;
}): boolean {
  return input.nodeEnv !== 'production' &&
    input.testMode === true &&
    input.hasSecret === false &&
    input.explicitOptIn === 'true';
}

export function canUseMockPaymentGateway(input: {
  nodeEnv?: string;
  explicitOptIn?: string;
}): boolean {
  return input.nodeEnv !== 'production' && input.explicitOptIn === 'true';
}
