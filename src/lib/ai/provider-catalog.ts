/** Public, deployment-independent capability catalogue. Never includes keys or saved settings. */
import type { AiProviderDiagnostic } from './provider-router';
export type ProviderCatalogueItem = Omit<AiProviderDiagnostic, 'configured'>;
export const AI_PROVIDER_CATALOGUE: readonly ProviderCatalogueItem[] = [
  { provider: 'vercel_gateway', label: 'Vercel AI Gateway', model: 'openai/gpt-4o-mini', endpointHost: 'ai-gateway.vercel.sh', supportsVision: true, supportsAdvisoryChat: true },
  { provider: 'nvidia_nim', label: 'NVIDIA NIM', model: 'meta/llama-3.1-70b-instruct', endpointHost: 'integrate.api.nvidia.com', supportsVision: false, supportsAdvisoryChat: true },
  { provider: 'openai', label: 'OpenAI', model: 'gpt-4o-mini', endpointHost: 'api.openai.com', supportsVision: true, supportsAdvisoryChat: true },
  { provider: 'groq', label: 'GroqCloud', model: 'llama-3.3-70b-versatile', endpointHost: 'api.groq.com', supportsVision: false, supportsAdvisoryChat: true },
  { provider: 'mistral', label: 'Mistral AI', model: 'mistral-small-latest', endpointHost: 'api.mistral.ai', supportsVision: true, supportsAdvisoryChat: true },
  { provider: 'gemini', label: 'Google Gemini', model: 'gemini-2.5-flash', endpointHost: 'generativelanguage.googleapis.com', supportsVision: true, supportsAdvisoryChat: true },
  { provider: 'ollama', label: 'Ollama Local', model: 'qwen3:8b', endpointHost: '127.0.0.1:11434', supportsVision: false, supportsAdvisoryChat: true },
  { provider: 'huggingface', label: 'Hugging Face', model: 'Qwen/Qwen2.5-72B-Instruct', endpointHost: 'router.huggingface.co', supportsVision: false, supportsAdvisoryChat: true },
  { provider: 'deepseek', label: 'DeepSeek', model: 'deepseek-flash', endpointHost: 'api.deepseek.com', supportsVision: false, supportsAdvisoryChat: true },
  { provider: 'custom', label: 'Custom API', model: 'deployment-model', endpointHost: 'Deployment-managed', supportsVision: false, supportsAdvisoryChat: true },
];
