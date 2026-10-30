export {};

declare global {
  interface Window {
    sgpcPosBridge?: {
      getStatus: () => Promise<{ available: boolean; appVersion: string; platform: string; capabilities: string[] }>;
    };
  }
}
