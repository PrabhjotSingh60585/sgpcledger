import { Cashfree, CFEnvironment } from 'cashfree-pg';
import { getAdminDb } from '@/lib/firebase-admin';

export type CashfreeCredentials = {
  appId: string;
  secretKey: string;
  apiVersion: string;
  environment: 'SANDBOX' | 'PRODUCTION';
  enabled: boolean;
  instituteName: string;
};

export async function getCashfreeCredentials(branchId?: string): Promise<CashfreeCredentials> {
  let config: any = {
    appId: process.env.CASHFREE_APP_ID || process.env.CASHFREE_CLIENT_ID || '',
    secretKey: process.env.CASHFREE_SECRET_KEY || process.env.CASHFREE_CLIENT_SECRET || '',
    apiVersion: '2023-08-01',
    environment: (process.env.CASHFREE_ENV || 'SANDBOX').toUpperCase() === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    enabled: true,
    instituteName: 'SGPC Institution',
  };

  try {
    const db = getAdminDb();
    if (db) {
      // 1. Check branch_gateway_configs
      if (branchId) {
        const branchSnap = await db.collection('branch_gateway_configs').doc(branchId).get();
        if (branchSnap.exists) {
          const bData = branchSnap.data();
          if (bData?.cashfreeAppId) {
            config.appId = bData.cashfreeAppId;
            config.secretKey = bData.cashfreeSecretKey || config.secretKey;
            config.environment = bData.cashfreeEnvironment || config.environment;
          }
        }
      }

      // 2. Check system_settings/cashfree_pg_config
      const snapshot = await db.collection('system_settings').doc('cashfree_pg_config').get();
      const globalConfig = snapshot.exists ? snapshot.data() || {} : {};
      const branchConfig = branchId ? globalConfig.branches?.[branchId] : undefined;

      if (branchConfig?.appId) {
        config = { ...config, ...branchConfig, secretKey: branchConfig.secretKey || config.secretKey };
      } else if (globalConfig.appId) {
        config = { ...config, ...globalConfig };
      }
    }
  } catch (error) {
    console.warn('Could not read Cashfree configuration; using server environment settings.', error);
  }

  const appId = String(config.appId || '').trim();
  const secretKey = String(config.secretKey || '').trim();

  return {
    appId,
    secretKey,
    apiVersion: String(config.apiVersion || '2023-08-01'),
    environment: config.environment === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX',
    enabled: Boolean(appId && secretKey),
    instituteName: String(config.instituteName || 'SGPC Institution'),
  };
}

export async function getCashfreeClient(branchId?: string) {
  const credentials = await getCashfreeCredentials(branchId);
  if (!credentials.enabled) {
    throw new Error('Cashfree Payment Gateway is not configured for this branch. Please configure your Cashfree App ID and Secret Key in Gateway Settings.');
  }

  const env = credentials.environment === 'PRODUCTION' ? CFEnvironment.PRODUCTION : CFEnvironment.SANDBOX;
  const client = new Cashfree(env, credentials.appId, credentials.secretKey);

  return { client, credentials };
}

