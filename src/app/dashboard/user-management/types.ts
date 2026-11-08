'use client';

import type { UserProfile, Employee, Branch } from '@/lib/types';

export type EmploymentStatus = 'Active' | 'Inactive' | 'On Leave' | 'N/A';
export type AccountStatus = 'active' | 'suspended' | 'pending_first_login' | 'no_account';
export type AccountLinkingStatus = 'linked' | 'unlinked' | 'staff_without_account';

export interface DirectoryUserRecord {
  id: string; // uid or employee.id for unonboarded staff
  uid: string;
  name: string;
  email: string;
  phone?: string;
  mobileNumber?: string;
  role: string; // Designation title
  systemRole: 'superadmin' | 'admin' | 'branch' | 'principal' | 'head_office' | 'executive' | 'assistant_director' | 'secretary_education' | 'student' | 'user';
  staffCategory: string; // 'Teaching Staff', 'Non-Teaching Staff', etc.
  department: string; // 'Academics', 'Administration', 'Accounts', etc.
  designation: string; // 'Principal', 'Lecturer', 'Teacher', 'Clerk', etc.
  branchId?: string;
  branchCode?: string;
  branchName?: string;
  employmentStatus: EmploymentStatus;
  accountStatus: AccountStatus;
  accountLinkingStatus: AccountLinkingStatus;
  employeeId?: string;
  linkedEmployeeDocId?: string;
  linkedEmployeeName?: string;
  biometricId?: string;
  joiningDate?: string;
  contractType?: string;
  twoFactorEnabled: boolean;
  twoFactorMethod?: string;
  inviteStatus?: 'pending' | 'active' | 'revoked';
  invitedAt?: string;
  lastLoginAt?: string;
  createdAt?: string;
  temporaryPassword?: string;
  mustChangePassword?: boolean;
  isTemporaryPassword?: boolean;
  assignedPresetId?: string;
  assignedDuties?: Record<string, boolean>;
  isEmployeeRecordOnly?: boolean;
}

export interface UserManagementAuditLog {
  id: string;
  timestamp: string;
  action: 'ACCOUNT_CREATED' | 'ROLE_CHANGED' | 'PERMISSION_CHANGED' | 'STAFF_LINKED' | '2FA_TOGGLED' | 'ACCOUNT_SUSPENDED' | 'ACCOUNT_ACTIVATED' | 'INVITATION_SENT' | 'PASSWORD_RESET';
  actorName: string;
  actorEmail?: string;
  targetUserName: string;
  targetUserEmail?: string;
  targetUserId?: string;
  details: string;
  branchId?: string;
}

export interface DirectoryFilters {
  searchQuery: string;
  staffCategory: string; // 'all' | category name
  department: string; // 'all' | department name
  designation: string; // 'all' | designation name
  employmentStatus: string; // 'all' | 'Active' | 'Inactive' | 'On Leave'
  accountStatus: string; // 'all' | 'active' | 'suspended' | 'pending_first_login' | 'no_account'
  accountLinkingStatus: string; // 'all' | 'linked' | 'unlinked' | 'staff_without_account'
  systemRole: string; // 'all' | role name
}

export const INITIAL_FILTERS: DirectoryFilters = {
  searchQuery: '',
  staffCategory: 'all',
  department: 'all',
  designation: 'all',
  employmentStatus: 'all',
  accountStatus: 'all',
  accountLinkingStatus: 'all',
  systemRole: 'all',
};
