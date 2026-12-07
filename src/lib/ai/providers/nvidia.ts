import 'server-only';
import OpenAI from 'openai';

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

export function isNvidiaConfigured(): boolean {
  return Boolean(process.env.NVIDIA_API_KEY?.trim() && process.env.NVIDIA_MODEL?.trim());
}

export function createNvidiaClient() {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  if (!apiKey) throw new Error('NVIDIA NIM is not configured.');

  return new OpenAI({
    apiKey,
    baseURL: NVIDIA_BASE_URL,
    timeout: 30_000,
    maxRetries: 1,
  });
}

export function getNvidiaModel(task?: string): string {
  const taskKey = task?.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
  const taskModel = taskKey ? process.env[`NVIDIA_MODEL_${taskKey}`]?.trim() : '';
  const model = taskModel || process.env.NVIDIA_MODEL?.trim();
  if (!model) throw new Error('NVIDIA_MODEL must be set to a verified NVIDIA NIM model ID.');
  return model;
}
