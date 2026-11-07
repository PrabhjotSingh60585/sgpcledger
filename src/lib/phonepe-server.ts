import { Env, StandardCheckoutClient } from '@phonepe-pg/pg-sdk-node';
import { getAdminDb } from '@/lib/firebase-admin';

export type PhonePeCredentials = {
  clientId: string;
  clientSecret: string;
  clientVersion: number;
  webhookUsername: string;
  webhookPassword: string;
  enabled: boolean;
  testMode: boolean;
  instituteName: string;
};

export async function getPhonePeCredentials(branchId?: string): Promise<PhonePeCredentials> {
  let config: any = {
    clientId: process.env.PHONEPE_CLIENT_ID || '',
    clientSecret: process.env.PHONEPE_CLIENT_SECRET || '',
    clientVersion: Number(process.env.PHONEPE_CLIENT_VERSION || 1),
    webhookUsername: process.env.PHONEPE_WEBHOOK_USERNAME || '',
    webhookPassword: process.env.PHONEPE_WEBHOOK_PASSWORD || '',
    enabled: true,
    testMode: String(process.env.PHONEPE_ENV || 'SANDBOX').toUpperCase() !== 'PRODUCTION',
    instituteName: 'SGPC Institution',
  };
  try {
    const db = getAdminDb();
    if (db) {
      const snapshot = await db.collection('system_settings').doc('phonepe_pg_config').get();
      const globalConfig = snapshot.exists ? snapshot.data() || {} : {};
      const branchConfig = branchId ? globalConfig.branches?.[branchId] : undefined;
      if (branchConfig?.clientId) config = { ...config, ...branchConfig, clientSecret: branchConfig.clientSecret || '' };
      else if (globalConfig.clientId) config = { ...config, ...globalConfig };
    }
  } catch (error) {
    console.warn('Could not read PhonePe configuration; using server environment settings.', error);
  }
  return {
    clientId: String(config.clientId || '').trim(),
    clientSecret: String(config.clientSecret || '').trim(),
    clientVersion: Number(config.clientVersion || 1),
    webhookUsername: String(config.webhookUsername || '').trim(),
    webhookPassword: String(config.webhookPassword || '').trim(),
    enabled: config.enabled !== false && Boolean(config.clientId && config.clientSecret),
    testMode: config.testMode !== false,
    instituteName: String(config.instituteName || 'SGPC Institution'),
  };
}

export async function getPhonePeClient(branchId?: string) {
  const credentials = await getPhonePeCredentials(branchId);
  if (!credentials.enabled) throw new Error('PhonePe is not configured for this branch. Ask the branch administrator to finish gateway setup.');
  const env = credentials.testMode ? Env.SANDBOX : Env.PRODUCTION;
  const client = StandardCheckoutClient.getInstance(credentials.clientId, credentials.clientSecret, credentials.clientVersion, env, false);
  return { client, credentials };
}
