import type { PosProviderAdapter } from './types';

/**
 * Runtime registry. Register an adapter only after its provider protocol/SDK
 * has been approved and implemented. No generic TCP probing or protocol guessing.
 */
export class PosProviderRegistry {
  private readonly adapters = new Map<string, PosProviderAdapter>();

  register(adapter: PosProviderAdapter): void {
    if (!adapter.id || this.adapters.has(adapter.id)) {
      throw new Error(`POS provider is missing an ID or is already registered: ${adapter.id}`);
    }
    this.adapters.set(adapter.id, adapter);
  }

  get(providerId: string): PosProviderAdapter {
    const adapter = this.adapters.get(providerId);
    if (!adapter) throw new Error(`POS provider adapter is not installed: ${providerId}`);
    return adapter;
  }

  list(): Array<{ id: string; displayName: string; supportedConnections: readonly string[]; capabilities: readonly string[] }> {
    return [...this.adapters.values()].map(adapter => ({
      id: adapter.id,
      displayName: adapter.displayName,
      supportedConnections: adapter.supportedConnections,
      capabilities: adapter.capabilities,
    }));
  }
}

/** Shared registry for server-side composition roots. */
export const posProviderRegistry = new PosProviderRegistry();
