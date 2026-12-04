export type FinancialSourceStatus = 'loading' | 'ready' | 'error';

export type FinancialSourcesState = 'loading' | 'ready' | 'error';

/**
 * Prevent financial workflows from treating an unloaded or failed source
 * collection as a genuine zero balance.
 */
export function getFinancialSourcesState(
  statuses: readonly FinancialSourceStatus[],
): FinancialSourcesState {
  if (statuses.includes('error')) return 'error';
  if (statuses.includes('loading')) return 'loading';
  return 'ready';
}
