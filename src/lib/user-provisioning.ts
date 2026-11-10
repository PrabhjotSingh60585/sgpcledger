'use client';

import { sendEmailInvitationAction } from '@/app/actions';
import { getAuth } from 'firebase/auth';

export interface ProvisionUserParams {
  name: string;
  email: string;
  temporaryPassword: string;
  role?: 'admin' | 'branch' | 'user' | 'principal' | 'superadmin' | 'executive' | 'assistant_director' | 'head_office';
  secondaryRole?: 'none' | 'admin' | 'branch' | 'user' | 'superadmin' | 'executive' | 'assistant_director' | 'head_office';
  designation?: string;
  branchId?: string;
  branchCode?: string;
  assignedPresetId?: string;
  assignedDuties?: Record<string, boolean>;
  isInviteMode?: boolean;
  adminId?: string;
  inviterId?: string;
  inviterName?: string;
  portalUrl?: string;
  autoDispatchGmail?: boolean;
  employeeId?: string;
  phone?: string;
  db?: any;
  allUsers?: any[];
  productionId?: string;
}

export interface ProvisionUserResult {
  success: boolean;
  message?: string;
  user?: {
    uid: string;
    displayName?: string;
    email: string;
    role: string;
    secondaryRole?: string;
    designation: string;
    branchId: string;
    temporaryPassword?: string;
  };
  isExistingUser?: boolean;
  emailDispatch?: {
    sent: boolean;
    simulated?: boolean;
    messageId?: string;
    sender?: string;
    error?: string | null;
  };
  error?: string;
}

/**
 * Robust, failure-proof user onboarding utility.
 * 1. Tries server-side API route (/api/auth/create-user) with safe JSON parsing.
 * 2. If the API is unavailable or rejects the request, fails closed rather than bypassing
 *    server-side role checks with client-side account creation.
 */
export async function provisionUserAccount(params: ProvisionUserParams): Promise<ProvisionUserResult> {
  const {
    name,
    email,
    temporaryPassword,
    role = 'user',
    designation = 'Staff Member',
    branchId,
    branchCode,
    assignedPresetId = 'general_staff',
    assignedDuties = {},
    isInviteMode = true,
    adminId,
    inviterId,
    inviterName = 'Institutional Administration',
    portalUrl,
    autoDispatchGmail = true,
    employeeId,
    phone,
    db,
    allUsers = [],
    secondaryRole = 'none',
  } = params;

  if (!email || !email.includes('@')) {
    return { success: false, error: 'Valid email address is required.' };
  }

  if (!temporaryPassword || temporaryPassword.length < 6) {
    return { success: false, error: 'Temporary password must be at least 6 characters.' };
  }

  const cleanEmail = email.toLowerCase().trim();
  const cleanName = (name || cleanEmail.split('@')[0]).trim();
  const targetRole: NonNullable<ProvisionUserParams['role']> = role || 'user';
  const effectivePortalUrl =
    portalUrl || (typeof window !== 'undefined' ? `${window.location.origin}/login` : 'https://www.sgpcledger.org/login');

  // STEP 1: Attempt Server-Side API Route
  try {
    let accessToken: string | undefined;
    try {
      accessToken = await getAuth().currentUser?.getIdToken();
    } catch (_) {}

    const response = await fetch('/api/auth/create-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: JSON.stringify({
        name: cleanName,
        email: cleanEmail,
        temporaryPassword,
        role: targetRole,
        secondaryRole,
        designation,
        branchId,
        branchCode,
        assignedPresetId,
        assignedDuties,
        isInviteMode,
        adminId,
        inviterId,
        inviterName,
        portalUrl: effectivePortalUrl,
        autoDispatchGmail,
        employeeId,
        phone,
      }),
    });

    let apiData: any = null;
    try {
      // Read as text first to safely detect HTML error pages regardless of content-type header
      const rawText = await response.text();
      const trimmed = rawText.trim();
      if (trimmed.startsWith('<') || trimmed.startsWith('<!')) {
        // Server returned an HTML page (500 error, 404, redirect, etc.)
        console.warn('[Create-User API returned HTML]:', trimmed.slice(0, 200));
      } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        // Looks like JSON - parse it
        try {
          apiData = JSON.parse(trimmed);
        } catch (parseErr) {
          console.warn('[Create-User API JSON parse error]:', parseErr);
        }
      } else {
        console.warn('[Create-User API unexpected response]:', trimmed.slice(0, 150));
      }
    } catch (readErr) {
      console.warn('[Create-User API response read error]:', readErr);
    }

    if (apiData && apiData.success && apiData.user?.uid) {
      return apiData;
    }
    if (apiData && !response.ok) {
      return {
        success: false,
        error: apiData.error || `User provisioning rejected by server (${response.status}).`,
      };
    }
  } catch (apiErr) {
    console.warn('[Create-User API route unreachable; failing closed]:', apiErr);
  }

  // Fail closed: account creation must pass the server-side role and hierarchy checks.
  // Do not create Auth users through a secondary client app when the API is unavailable.
  return {
    success: false,
    error: 'Secure account provisioning service is unavailable or rejected the request. Please retry after the server is available.',
  };
}
