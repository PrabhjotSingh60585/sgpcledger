'use client';



import * as React from 'react';
import type { UserProfile, Branch, Advance, Expense, Bill, BankDetail, AccountHead, Salary, Employee, SalaryStructure, EmployeeGroup, BiometricData, BiometricRecord, HolidayData, HolidayItem, Shift, TeamMember, Role, ContractTypeRecord, StockCategory, StockItem, StockLedgerEntry, AdvanceProof, Store, StoreItem, StoreLedgerEntry, PurchaseOrder, PurchasePermission, ShortcutConfigItem, BankStatementUpload, BankStatementTransaction, CashBookEntry, ReconciliationEntry, ReconciliationItem, Notification, NotificationType, Cheque, LeaveRequest, StaffProfileUpdateRequest, Party, StationerySet, Student, ClassFee, FeeStructure, FeeDiscount, StudentReceipt, DispatchLetter, ReceiptLetter, Increment, StaffDocument, FixedAsset, AssetMaintenanceRecord, TwoFactorPolicyTree, OfficialCommunication, Donation, GolakCount, Room, Guest, Booking, Vehicle, FuelLog, VehicleMaintenance, TransportRoute, FiscalBudget, WorkflowDefinition, ApprovalRequest, UserPermissionOverrides, GranularPermissionMap, BranchPermissionBoundaries, DailyClosingRecord } from '@/lib/types';
import { defaultTwoFactorPolicyTree } from '@/lib/types';
import { Universal2FADialog } from '@/components/auth/universal-2fa-dialog';
import type { User } from 'firebase/auth';
import { useFirestore, useMemoFirebase } from '@/firebase/provider';
import { collection, collectionGroup, doc, getDoc, getDocs, updateDoc, writeBatch, deleteDoc, query, where, setDoc, addDoc, runTransaction, orderBy, limit, onSnapshot, documentId, arrayUnion, deleteField, type DocumentData } from 'firebase/firestore';
import { useDoc } from '@/firebase/firestore/use-doc';
import { useCollection } from '@/firebase/firestore/use-collection';
import { useToast } from '@/hooks/use-toast';
import { v4 as uuidv4 } from 'uuid';
import { getSafeUsers } from '@/lib/getSafeUsers';
import { defaultShortcutConfig } from '@/lib/config';
import { format, parseISO, isValid } from 'date-fns';
import { cleanFirestoreData } from '@/lib/utils';

import { getActiveOfflineSession, setActiveOfflineSession } from '@/lib/offline-auth';
import {
  isGenuineUid,
  resolveRealUserProfile,
  syncUserIdentityToCloud,
} from '@/lib/user-identity-resolver';
import { isSalaryAdvance, canApproveSalaryAdvance, IADESGPC_ADMIN_EMAIL } from '@/lib/salary-advance-rules';
import { resolveBranchKeys } from '@/lib/branch-alias-resolver';
import { saveBiometricDataAction, clearBiometricDataAction } from '@/app/actions';
import { extractBranchPrefix, getNextSignupCodeForBranch } from '@/lib/staff-signup-codes';
import { generateStudentAccessCode } from '@/lib/student-access-code';
import { safeLocalStorageSet, pruneBloatedLocalStorageKeys } from '@/lib/storage-safety';
import { postStudentFeeReceiptToAccounts } from '@/lib/academic-accounts-bridge';
import { formatLocalDateKey, normalizeReceiptDateKey } from '@/lib/fee-counter-receipt-summary';
import { validateInventoryTransactionLink, type InventoryTransactionLink } from '@/lib/inventory-transaction-guard';
import { getAllMasterAccounts, syncBankAccountToMaster, getMasterBankAccounts, getMasterCashAccounts, getMasterIncomeLedgers, getMasterExpenseLedgers, getMasterAdvanceControlLedgers, getMasterSalaryPayableLedgers } from '@/lib/financial-master-service';
import { removeLinkedAccountingEntries } from '@/lib/accounts-store';
import { purgeLinkedAccountingAndBrsEntries } from '@/lib/accounting-purge-service';
import {
  mergeAdminBranches,
  mergeApprovalRequests,
  mergeWorkflowDefinitions,
} from '@/lib/admin-branches-workflows';

type PermissionSettingsStatus = 'loading' | 'ready' | 'error';
type BranchRecordStatus = 'loading' | 'ready' | 'error';
type BranchRecordStatuses = Record<
  'advances' | 'expenses' | 'purchaseOrders' | 'salaries' | 'studentReceipts' | 'stockLedgerEntries' | 'fiscalBudgets',
  BranchRecordStatus
>;

function collectionStatus(rows: unknown[] | null, loading: boolean, error: Error | null): BranchRecordStatus {
  if (error) return 'error';
  if (loading) return 'loading';
  return rows ? 'ready' : 'error';
}

interface DataContextType {
  updateUserProfile: (profileData: Partial<UserProfile>, userId?: string) => Promise<void>;
  currentUser: User | null;
  currentUserProfile: UserProfile | null;
  currentUserRole: 'superadmin' | 'admin' | 'principal' | 'executive' | 'branch' | 'user';
  isSuperAdmin: boolean;
  isExecutive: boolean;
  isHeadOffice: boolean;
  canApproveSalaryAdvances: boolean;
  permissionSettingsStatus: PermissionSettingsStatus;
  branchRecordStatuses: BranchRecordStatuses;
  enabledFeatures: Record<string, boolean>;
  rolePermissions: Record<'admin' | 'branch', Record<string, boolean>>;
  userPermissionOverrides: UserPermissionOverrides;
  branchPermissionBoundaries: BranchPermissionBoundaries;
  saveBranchPermissionBoundaries: (branchId: string, boundaries: GranularPermissionMap) => Promise<void>;
  setUserPermissionOverride: (userId: string, featureId: string, value: boolean | null) => Promise<void>;
  setUserPermissionOverridesBatch: (userId: string, updates: Record<string, boolean>) => Promise<void>;
  saveUserDutyPermissions: (params: {
    userId: string;
    branchId?: string | null;
    assignedDuties: Record<string, boolean>;
    assignedPresetId?: string | null;
    slideUpdates?: Record<string, boolean>;
    granularPermissions?: GranularPermissionMap;
  }) => Promise<void>;
  currentBranchId: string | null;
  allUsers: UserProfile[];
  safeUsers: UserProfile[];
  safeNonAdminUsers: UserProfile[];
  selectedUserIdForAdmin: string | null;
  setSelectedUserIdForAdmin: (userId: string | null) => void;
  parties: Party[];
  advances: Advance[];
  expenses: Expense[];
  bills: Bill[];
  purchaseOrders: PurchaseOrder[];
  bankDetails: BankDetail[];
  accounts: AccountHead[];
  activeAccounts: AccountHead[];
  masterBankAccounts: AccountHead[];
  masterCashAccounts: AccountHead[];
  masterIncomeLedgers: AccountHead[];
  masterExpenseLedgers: AccountHead[];
  masterAdvanceLedgers: AccountHead[];
  masterSalaryPayableLedgers: AccountHead[];
  refreshAccounts: () => void;
  salaries: Salary[];
  employees: Employee[];
  salaryStructures: SalaryStructure[];
  employeeGroups: EmployeeGroup[];
  shifts: Shift[];
  teamMembers: TeamMember[];
  roles: Role[];
  contractTypes: ContractTypeRecord[];
  stockItems: StockItem[];
  stockCategories: StockCategory[];
  stockLedgerEntries: StockLedgerEntry[];
  stores: Store[];
  storeItems: StoreItem[];
  storeLedgerEntries: StoreLedgerEntry[];
  fixedAssets: FixedAsset[];
  stationerySets: StationerySet[];
  purchasePermissions: PurchasePermission[];
  keyboardShortcuts: ShortcutConfigItem[];
  biometricData: BiometricData | null;
  holidays: HolidayData | null;
  bankStatementUploads: BankStatementUpload[];
  bankStatementTransactions: BankStatementTransaction[];
  cashBookEntries: CashBookEntry[];
  reconciliationEntries: ReconciliationEntry[];
  reconciliationItems: ReconciliationItem[];
  notifications: Notification[];
  cheques: Cheque[];
  leaveRequests: LeaveRequest[];
  staffProfileUpdateRequests: StaffProfileUpdateRequest[];
  students: Student[];
  classFees: ClassFee[];
  feeStructures: FeeStructure[];
  feeDiscounts: FeeDiscount[];
  studentReceipts: StudentReceipt[];
  dailyClosings: DailyClosingRecord[];
  saveDailyClosing: (closing: Partial<DailyClosingRecord>) => Promise<void>;
  dispatchLetters: DispatchLetter[];
  receiptLetters: ReceiptLetter[];
  communications: OfficialCommunication[];
  staffDocuments: StaffDocument[];
  donations: Donation[];
  golakCounts: GolakCount[];
  addDonation: (donation: Omit<Donation, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => Promise<void>;
  updateDonation: (id: string, updates: Partial<Donation>) => Promise<void>;
  deleteDonation: (id: string) => Promise<void>;
  addGolakCount: (golakCount: Omit<GolakCount, 'id' | 'branchId' | 'createdAt'>) => Promise<void>;
  updateGolakCount: (id: string, updates: Partial<GolakCount>) => Promise<void>;
  deleteGolakCount: (id: string) => Promise<void>;
  // Feature 2: Sarai
  rooms: Room[];
  guests: Guest[];
  bookings: Booking[];
  addRoom: (room: Omit<Room, 'id' | 'branchId'>) => Promise<void>;
  updateRoom: (id: string, updates: Partial<Room>) => Promise<void>;
  deleteRoom: (id: string) => Promise<void>;
  addGuest: (guest: Omit<Guest, 'id'>) => Promise<string>;
  updateGuest: (id: string, updates: Partial<Guest>) => Promise<void>;
  addBooking: (booking: Omit<Booking, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => Promise<void>;
  updateBooking: (id: string, updates: Partial<Booking>) => Promise<void>;
  deleteBooking: (id: string) => Promise<void>;
  // Feature 3: Fleet
  vehicles: Vehicle[];
  fuelLogs: FuelLog[];
  vehicleMaintenances: VehicleMaintenance[];
  transportRoutes: TransportRoute[];
  addVehicle: (vehicle: Omit<Vehicle, 'id' | 'branchId' | 'createdAt'>) => Promise<void>;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  addFuelLog: (log: Omit<FuelLog, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => Promise<void>;
  deleteFuelLog: (id: string) => Promise<void>;
  addVehicleMaintenance: (m: Omit<VehicleMaintenance, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => Promise<void>;
  updateVehicleMaintenance: (id: string, updates: Partial<VehicleMaintenance>) => Promise<void>;
  deleteVehicleMaintenance: (id: string) => Promise<void>;
  addTransportRoute: (route: Omit<TransportRoute, 'id' | 'branchId' | 'createdAt'>) => Promise<void>;
  updateTransportRoute: (id: string, updates: Partial<TransportRoute>) => Promise<void>;
  deleteTransportRoute: (id: string) => Promise<void>;
  assignStudentTransport: (studentId: string, transportData: Partial<Student>) => Promise<void>;
  // Feature 4: Budget
  fiscalBudgets: FiscalBudget[];
  addFiscalBudget: (budget: Omit<FiscalBudget, 'id' | 'branchId' | 'updatedAt' | 'updatedBy'>) => Promise<void>;
  updateFiscalBudget: (id: string, updates: Partial<FiscalBudget>) => Promise<void>;
  deleteFiscalBudget: (id: string) => Promise<void>;
  // Feature 5: Sequential Workflow
  workflowDefinitions: WorkflowDefinition[];
  approvalRequests: ApprovalRequest[];
  addWorkflowDefinition: (def: Omit<WorkflowDefinition, 'id' | 'branchId' | 'createdAt'>) => Promise<void>;
  updateWorkflowDefinition: (id: string, updates: Partial<WorkflowDefinition>) => Promise<void>;
  deleteWorkflowDefinition: (id: string) => Promise<void>;
  createApprovalRequest: (req: Omit<ApprovalRequest, 'id' | 'branchId' | 'currentStepIndex' | 'status' | 'history' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  processApprovalAction: (requestId: string, action: 'Approved' | 'Rejected' | 'Sent Back', comments?: string) => Promise<string | void>;
  deleteApprovalRequest: (id: string) => Promise<void>;
  branches: Branch[];
  activeBranchContext: string | null;
  setActiveBranchContext: (branchId: string | null) => void;
  linkEmployeeToUser: (employeeId: string, userId: string) => Promise<void>;
  updateBranchPolicy: (branchId: string, updates: Partial<Branch>) => Promise<void>;
  addFixedAsset: (assetData: Omit<FixedAsset, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => Promise<void>;
  updateFixedAsset: (assetId: string, updates: Partial<FixedAsset>) => Promise<void>;
  deleteFixedAsset: (assetId: string) => Promise<void>;
  addAssetMaintenanceLog: (assetId: string, record: Omit<AssetMaintenanceRecord, 'id'>) => Promise<void>;
  disposeFixedAsset: (assetId: string, disposalData: { date: string; amount: number; reason: string }) => Promise<void>;
  markNotificationAsRead: (notificationId: string) => Promise<void>;
  deleteNotification: (notificationId: string) => Promise<void>;
  addSystemNotification: (title: string, message: string, type: NotificationType, targetUserId?: string) => Promise<void>;
  saveBiometricData: (data: BiometricRecord[], branchIdOverride?: string) => Promise<void>;
  isLoading: boolean;
  isProfileLoading: boolean;
  isSalariesLoading: boolean;
  isEmployeesLoading: boolean;
  cleanupOrphanedAuthUsers: () => Promise<{ success: boolean; deletedCount?: number; message?: string; error?: string; deletedUsers?: any[] }>;
  bulkUpdate2FA: (enabled: boolean, userIds: string[]) => Promise<{ success: boolean; count: number; error?: string }>;
  addParty: (partyData: Omit<Party, 'id' | 'userId' | 'branchId'>, userId: string) => Promise<string | undefined>;
  updateParty: (partyId: string, userId: string, updates: Partial<Party>) => Promise<void>;
  deleteParty: (partyId: string, userId: string) => void;
  updateEmployee: (employeeId: string, updates: Partial<Employee>) => Promise<void>;
  deleteEmployee: (employeeId: string) => Promise<void>;
  addEmployeeIncrement: (employeeId: string, increment: Omit<Increment, 'id'>) => Promise<void>;
  updateEmployeeIncrement: (employeeId: string, incrementId: string, updates: Partial<Increment>) => Promise<void>;
  deleteEmployeeIncrement: (employeeId: string, incrementId: string) => Promise<void>;
  approveEmployeeIncrement: (employeeId: string, incrementId: string, approverName?: string) => Promise<void>;
  addAdvance: (advanceData: Omit<Advance, 'id' | 'adjustedAmount' | 'status' | 'branchId'>) => void;
  deleteAdvance: (advanceId: string, userId: string) => Promise<void>;
  addManualCredit: (creditItems: { budgetHeadId: string; amount: number; description?: string; date: string; bankAccountId: string; }[]) => Promise<void>;
  addOpeningBalanceCredit: (data: { bankAccountId: string; amount: number; date: string; }) => Promise<void>;
  deleteManualCredit: (advanceId: string) => Promise<void>;
  clearAllManualCredits: () => Promise<void>;
  submitDraftsToSummary: (drafts: Advance[]) => Promise<void>;
  updateAdvance: (advanceId: string, userId: string, updates: Partial<Advance>) => Promise<void>;
  addExpense: (expenseData: Omit<Expense, 'id' | 'userId' | 'status' | 'adjustments' | 'createdBy' | 'branchId'>, party: Party | null) => Promise<void>;
  updateExpense: (expenseId: string, userId: string, updates: Partial<Expense>, options?: { requireUnlocked: boolean; branchId: string }) => Promise<void>;
  updateExpenseStatus: (expenseId: string, userId: string, status: Expense['status'], remarks?: string) => Promise<void>;
  deleteExpense: (expenseId: string, userId: string) => void;
  deleteAllExpenses: (includeLocked?: boolean) => Promise<void>;
  lockAllExpenses: () => Promise<void>;
  unlockAllExpenses: () => Promise<void>;
  toggleLockExpense: (expenseId: string, isLocked: boolean) => Promise<void>;
  attachBillToExpense: (params: {
    expenseId: string;
    billNumber?: string;
    billDate?: string;
    vendorName?: string;
    totalAmount?: number;
    url: string;
    fileType: string;
    fileName?: string;
    storeReceipt?: any;
    supportingDocuments?: any[];
  }) => Promise<string>;
  updateBillSupportingDocuments: (billId: string, supportingDoc: any, remarks?: string) => Promise<void>;
  addStoreReceiptToBill: (billId: string, storeReceipt: any) => Promise<void>;
  clearAllUtilizedAmounts: () => Promise<void>;
  getEntityName: (partyId: string) => string;
  getUserName: (userId: string) => string;
  getGroupName: (groupId?: string) => string;
  getShiftName: (shiftId?: string) => string;
  addBankDetail: (detail: Omit<BankDetail, 'id' | 'userId' | 'branchId'>) => Promise<string>;
  updateBankDetail: (id: string, detail: Partial<Omit<BankDetail, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteBankDetail: (id: string) => Promise<void>;
  addEmployeesBatch: (employees: Omit<Employee, 'id'>[]) => Promise<void>;
  lockAllEmployees: () => Promise<void>;
  unlockAllEmployees: () => Promise<void>;
  deleteSalary: (salaryId: string) => Promise<void>;
  updateSalaryStatus: (salaryId: string, status: 'draft' | 'review' | 'submitted' | 'approved' | 'disbursed' | 'pending', updates?: Partial<Salary>) => Promise<void>;
  lockSalary: (salaryId: string, locked?: boolean) => Promise<void>;
  approveAllSalaries: () => Promise<void>;
  submitAllDraftsForApproval: () => Promise<void>;
  deleteAllApprovedSalariesForAllUsers: () => Promise<void>;
  updateAllDraftsToReview: () => Promise<void>;
  deleteAllDraftSalaries: (userId: string) => Promise<void>;
  saveBiometricAttendance: (employeeId: string, month: number, year: number, cl: number, ml: number, lwp: number, breakDays: number, branchIdOverride?: string) => Promise<void>;
  clearBiometricData: () => void;
  updateHolidays: (holidays: string[] | { holidays: string[]; holidayItems?: HolidayItem[] }) => Promise<void>;
  addSalaryStructure: (structureData: Omit<SalaryStructure, 'id' | 'branchId'>) => Promise<void>;
  updateSalaryStructure: (id: string, structureData: Partial<Omit<SalaryStructure, 'id' | 'userId' | 'branchId'>>, expectedRevision?: number) => Promise<void>;
  deleteSalaryStructure: (id: string) => Promise<void>;
  lockAllSalaryStructures: () => Promise<void>;
  unlockAllSalaryStructures: () => Promise<void>;
  applyStructureToEmployees: (structureId: string | null, employeeIds: string[], effectiveDate?: string, endDate?: string, advanced?: boolean) => Promise<void>;
  applyGroupToEmployees: (groupId: string | null, employeeIds: string[]) => Promise<void>;
  addEmployeeGroup: (name: string, srNo?: number, calculationSource?: Employee['calculationSource']) => Promise<void>;
  updateEmployeeGroup: (id: string, updates: Partial<Omit<EmployeeGroup, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteEmployeeGroup: (id: string) => Promise<void>;
  lockAllEmployeeGroups: () => Promise<void>;
  unlockAllEmployeeGroups: () => Promise<void>;
  addShift: (name: string, timing: string) => Promise<void>;
  updateShift: (id: string, updates: Partial<Omit<Shift, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteShift: (id: string) => void;
  lockAllShifts: () => Promise<void>;
  unlockAllShifts: () => Promise<void>;
  applyShiftToEmployees: (shiftId: string | null, employeeIds: string[]) => Promise<void>;
  addTeamMember: (teamMemberData: Omit<TeamMember, 'createdBy' | 'branchId'> & { branchId?: string }) => Promise<void>;
  updateTeamMember: (memberId: string, updates: Partial<TeamMember>) => Promise<void>;
  deleteTeamMember: (memberId: string, email?: string) => Promise<void>;
  addRole: (roleData: Omit<Role, 'id' | 'userId' | 'branchId' | 'permissions'>) => Promise<void>;
  updateRole: (roleId: string, updates: Partial<Role>) => Promise<void>;
  deleteRole: (roleId: string) => Promise<void>;
  seedDefaultRoles: () => Promise<void>;
  addContractType: (name: string, description?: string) => Promise<void>;
  deleteContractType: (id: string) => Promise<void>;
  addStockCategory: (categoryData: Omit<StockCategory, 'id' | 'userId' | 'branchId'>) => Promise<void>;
  updateStockCategory: (categoryId: string, updates: Partial<Omit<StockCategory, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteStockCategory: (categoryId: string) => Promise<void>;
  addStockItem: (itemData: Omit<StockItem, 'id' | 'userId' | 'branchId'>) => Promise<void>;
  updateStockItem: (itemId: string, updates: Partial<Omit<StockItem, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteStockItem: (itemId: string) => Promise<void>;
  addStockLedgerEntry: (item: StockItem | StoreItem, type: 'in' | 'out', quantity: number, remarks: string, proofs?: AdvanceProof[], transactionLink?: InventoryTransactionLink) => Promise<void>;
  addStore: (storeData: Omit<Store, 'id' | 'userId' | 'branchId'>) => Promise<void>;
  updateStore: (storeId: string, updates: Partial<Omit<Store, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteStore: (storeId: string) => Promise<void>;
  addStoreItem: (itemData: Omit<StoreItem, 'id' | 'userId' | 'quantity' | 'branchId'> & { quantity: number }) => Promise<void>;
  updateStoreItem: (itemId: string, updates: Partial<Omit<StoreItem, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deleteStoreItem: (itemId: string) => Promise<void>;
  addStoreLedgerEntry: (item: StoreItem, type: 'in' | 'out', quantity: number, remarks: string, proofs?: AdvanceProof[], transactionLink?: InventoryTransactionLink) => Promise<void>;
  addPurchaseStoreLedgerEntries: (purchaseOrderId: string, entries: Array<{ itemId: string; quantity: number; remarks: string }>) => Promise<void>;
  addStationerySet: (setData: Omit<StationerySet, 'id' | 'userId' | 'branchId'>) => Promise<void>;
  deleteStationerySet: (id: string) => Promise<void>;
  addPurchaseOrder: (poData: Omit<PurchaseOrder, 'id' | 'createdAt' | 'createdBy' | 'branchId' | 'status'>, status: PurchaseOrder['status'], budgetHeadId?: string) => Promise<{ id: string; physicalVerificationKey: string } | undefined>;
  updatePurchaseOrder: (poId: string, branchId: string, updates: Partial<PurchaseOrder>) => Promise<void>;
  deletePurchaseOrder: (poId: string, branchId: string) => Promise<void>;
  addPurchasePermission: (permissionData: Omit<PurchasePermission, 'id' | 'userId' | 'utilizedAmount' | 'status' | 'branchId'>) => Promise<void>;
  updatePurchasePermission: (permissionId: string, updates: Partial<Omit<PurchasePermission, 'id' | 'userId' | 'branchId'>>) => Promise<void>;
  deletePurchasePermission: (permissionId: string) => Promise<void>;
  addBankStatementUpload: (data: Omit<BankStatementUpload, 'id' | 'uploadedByUserId' | 'branchId'>, transactions: Omit<BankStatementTransaction, 'id' | 'bankStatementUploadId' | 'statementUploaderId' | 'branchId'>[]) => Promise<void>;
  deleteBankStatementTransaction: (id: string) => Promise<void>;
  updateBankStatementTransaction: (id: string, updates: Partial<BankStatementTransaction>) => Promise<void>;
  addCashBookEntry: (data: Omit<CashBookEntry, 'id' | 'createdByUserId' | 'branchId' | 'createdAt' | 'isMatched'>) => Promise<void>;
  deleteCashBookEntry: (id: string) => Promise<void>;
  updateCashBookEntry: (id: string, updates: Partial<CashBookEntry>) => Promise<void>;
  addReconciliationEntry: (data: Omit<ReconciliationEntry, 'id' | 'reconciledByUserId' | 'branchId'>, items: Omit<ReconciliationItem, 'id' | 'reconciliationEntryId' | 'reconciliationCreatorId' | 'branchId'>[]) => Promise<void>;
  addCheque: (data: Omit<Cheque, 'id' | 'userId' | 'branchId' | 'createdAt'>) => Promise<void>;
  updateCheque: (id: string, updates: Partial<Cheque>) => Promise<void>;
  deleteCheque: (id: string) => Promise<void>;
  addLeaveRequest: (data: Omit<LeaveRequest, 'id' | 'branchId' | 'requestedBy' | 'createdAt'> & { status?: 'Pending' | 'HR_Verified' | 'Approved' | 'Rejected', stage?: 'HR_Review' | 'Branch_Review' | 'Approved' | 'Rejected', approvedBy?: string, approvedAt?: string }) => Promise<string | undefined>;
  updateLeaveRequest: (id: string, u: any) => Promise<void>;
  deleteLeaveRequest: (id: string) => Promise<void>;
  verifyLeaveRequestByHR: (id: string, hrRemarks: string, hrName: string) => Promise<void>;
  approveLeaveRequestFinal: (id: string, adminRemarks: string, adminName: string) => Promise<void>;
  overrideLeaveRequestByBranch: (id: string, overrideRemarks: string, branchAdminName: string) => Promise<void>;
  rejectLeaveRequest: (id: string, rejectionReason: string, rejectedBy: string) => Promise<void>;
  addStaffProfileUpdateRequest: (data: Omit<StaffProfileUpdateRequest, 'id' | 'branchId' | 'requestedBy' | 'createdAt' | 'status' | 'stage'>) => Promise<string | undefined>;
  updateStaffProfileUpdateRequest: (id: string, updates: Partial<StaffProfileUpdateRequest>) => Promise<void>;
  verifyStaffProfileUpdateRequestByHR: (id: string, hrRemarks: string, hrName: string) => Promise<void>;
  approveStaffProfileUpdateRequestFinal: (id: string, adminRemarks: string, adminName: string) => Promise<void>;
  rejectStaffProfileUpdateRequest: (id: string, rejectionReason: string, rejectedBy: string) => Promise<void>;
  deleteStaffProfileUpdateRequest: (id: string) => Promise<void>;
  addStudentsBatch: (students: any[]) => Promise<void>;
  updateStudentsBatch: (updates: { id: string; data: Partial<Student> }[]) => Promise<void>;
  addStudent: (student: any) => Promise<string>;
  updateStudent: (id: string, u: any) => Promise<void>;
  addFeeStructure: (data: any) => Promise<string>;
  updateFeeStructure: (id: string, u: any) => Promise<void>;
  deleteFeeStructure: (id: string) => Promise<void>;
  addFeeDiscount: (data: any) => Promise<void>;
  updateFeeDiscount: (id: string, u: any) => Promise<void>;
  deleteFeeDiscount: (id: string) => Promise<void>;
  addStudentReceipt: (data: any) => Promise<string | undefined>;
  addStudentReceiptsBatch: (receipts: any[]) => Promise<void>;
  updateStudentReceipt: (id: string, u: any) => Promise<void>;
  cancelStudentReceipt: (id: string, details: { cancellationReason: string; cancelledReceiptPhoto: AdvanceProof; cancelledBy?: string }) => Promise<void>;
  deleteStudentReceipt: (id: string) => Promise<void>;
  addClassFee: (data: any) => Promise<void>;
  updateClassFee: (id: string, updates: Partial<ClassFee>) => Promise<void>;
  deleteClassFee: (id: string) => Promise<void>;
  addDispatchLetter: (data: any) => Promise<void>;
  updateDispatchLetter: (id: string, updates: Partial<DispatchLetter>) => Promise<void>;
  deleteDispatchLetter: (id: string) => Promise<void>;
  addReceiptLetter: (letterData: Omit<ReceiptLetter, 'id' | 'branchId' | 'uploadedBy'>) => Promise<void>;
  deleteReceiptLetter: (id: string) => Promise<void>;
  addCommunication: (data: Omit<OfficialCommunication, 'id' | 'createdAt' | 'createdBy' | 'replies'>) => Promise<void>;
  updateCommunication: (id: string, updates: Partial<OfficialCommunication>) => Promise<void>;
  deleteCommunication: (id: string) => Promise<void>;
  addStaffDocument: (data: Omit<StaffDocument, 'id' | 'branchId' | 'status' | 'uploadedBy' | 'uploadedByName' | 'uploadedAt'>) => Promise<void>;
  updateStaffDocument: (id: string, updates: Partial<StaffDocument>) => Promise<void>;
  verifyStaffDocument: (id: string, status: 'Verified' | 'Rejected', remarks?: string) => Promise<void>;
  deleteStaffDocument: (id: string) => Promise<void>;
  authorizeGmail: (token: string, email: string) => Promise<void>;
  disconnectGmail: () => Promise<void>;
  twoFactorPolicies: TwoFactorPolicyTree;
  executeSecureAction: (
    policyKey: keyof TwoFactorPolicyTree,
    meta: { title: string; description?: string; targetEmail?: string },
    action: () => Promise<void> | void
  ) => Promise<void>;
  isSyncingCloudData: boolean;
  syncAllCloudDataToOffline: () => Promise<number>;
  lastCloudSyncTime: string | null;
}

function filterAdminDemoRows<T>(rows: T[] | null | undefined, excludeDemo: boolean): T[] {
  const records = rows || [];
  if (!excludeDemo) return records;
  return records.filter((record) => {
    const item = record as any;
    const branchCode = String(item?.branchCode || '').trim().toUpperCase();
    return item?.demoRecord !== true && item?.demoAccount !== true && !branchCode.startsWith('DEMO-');
  });
}

const DataContext = React.createContext<DataContextType | undefined>(undefined);

export function DataProvider({ children, user }: { children: React.ReactNode; user: User | null }) {
  const { toast } = useToast();
  const db = useFirestore();
  const [selectedUserIdForAdmin, setSelectedUserIdForAdmin] = React.useState<string | null>(null);
  const [activeBranchContext, setActiveBranchContext] = React.useState<string | null>(null);

  // Universal Dual 2FA Policy Tree State
  const [twoFactorPolicies, setTwoFactorPolicies] = React.useState<TwoFactorPolicyTree>(defaultTwoFactorPolicyTree);
  const [secureModalState, setSecureModalState] = React.useState<{
    open: boolean;
    title: string;
    description?: string;
    targetEmail: string;
    totpSecret?: string;
    onSuccess: () => Promise<void> | void;
  }>({
    open: false,
    title: '',
    description: '',
    targetEmail: '',
    onSuccess: () => { },
  });

  const lastVerifiedTimeRef = React.useRef<{ [key: string]: number }>({});
  const [enabledFeatures, setEnabledFeatures] = React.useState<Record<string, boolean>>({});
  const [rolePermissions, setRolePermissions] = React.useState<Record<'admin' | 'branch', Record<string, boolean>>>({
    admin: {}, branch: {}
  });
  const [userPermissionOverrides, setUserPermissionOverrides] = React.useState<UserPermissionOverrides>({});
  const [branchPermissionBoundaries, setBranchPermissionBoundaries] = React.useState<BranchPermissionBoundaries>({});
  const [permissionSettings, setPermissionSettings] = React.useState<{ uid: string; status: PermissionSettingsStatus } | null>(null);
  const permissionUserId = user?.uid;
  const permissionSettingsStatus = permissionSettings?.uid === permissionUserId ? permissionSettings?.status ?? 'loading' : 'loading';
  const [legacyBranchTeamMembers, setLegacyBranchTeamMembers] = React.useState<TeamMember[]>([]);

  // Real-time synchronization of system access settings and the 2FA policy tree.
  React.useEffect(() => {
    if (!db || !permissionUserId) {
      setPermissionSettings(null);
      return;
    }
    const outcomes = new Map<string, 'settled' | 'cache-miss' | 'error'>();
    const syncStatus = () => {
      const states = [...outcomes.values()];
      const status: PermissionSettingsStatus = states.includes('error')
        ? 'error'
        : states.length < 3 ? 'loading'
        : states.every((state) => state === 'settled') ? 'ready'
        : navigator.onLine ? 'loading' : 'error';
      setPermissionSettings((previous) => previous?.uid === permissionUserId && previous.status === status
        ? previous
        : { uid: permissionUserId, status });
    };

    function observeSettings(settingId: string, apply: (data: DocumentData | undefined) => void) {
      return onSnapshot(doc(db, 'system_settings', settingId), { includeMetadataChanges: true }, (snapshot) => {
        // A cached document can supply offline access settings. An empty cache
        // cannot establish that the document is absent or that defaults apply.
        if (snapshot.metadata.fromCache && !snapshot.exists()) {
          if (!outcomes.has(settingId)) outcomes.set(settingId, 'cache-miss');
        } else {
          apply(snapshot.data());
          outcomes.set(settingId, 'settled');
        }
        syncStatus();
      }, (error) => {
        outcomes.set(settingId, 'error');
        syncStatus();
        console.warn(`System settings subscription notice (${settingId}):`, error);
      });
    }

    const unsubConfig = observeSettings('super_admin_config', (data) => {
      if (data?.twoFactorPolicies) {
        setTwoFactorPolicies({ ...defaultTwoFactorPolicyTree, ...data.twoFactorPolicies });
      }
      setEnabledFeatures(data?.enabledFeatures || {});
      setRolePermissions({ admin: data?.rolePermissions?.admin || {}, branch: data?.rolePermissions?.branch || {} });
    });
    const unsubOverrides = observeSettings('user_permission_overrides', (data) => {
      setUserPermissionOverrides((data ?? {}) as UserPermissionOverrides);
    });
    const unsubBoundaries = observeSettings('branch_permission_boundaries', (data) => {
      setBranchPermissionBoundaries((data ?? {}) as BranchPermissionBoundaries);
    });

    window.addEventListener('online', syncStatus);
    window.addEventListener('offline', syncStatus);
    return () => {
      unsubConfig();
      unsubOverrides();
      unsubBoundaries();
      window.removeEventListener('online', syncStatus);
      window.removeEventListener('offline', syncStatus);
    };
  }, [db, permissionUserId]);

  const [isSyncingCloudData, setIsSyncingCloudData] = React.useState(false);
  const [lastCloudSyncTime, setLastCloudSyncTime] = React.useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('sgpc_last_cloud_sync_time');
    }
    return null;
  });

  const syncAllCloudDataToOffline = React.useCallback(async () => {
    if (!db) {
      toast({ variant: 'destructive', title: 'Database Unavailable', description: 'Firestore database instance is not connected.' });
      return 0;
    }
    setIsSyncingCloudData(true);
    let totalSynced = 0;
    const collectionsToSync = [
      'parties', 'advances', 'expenses', 'bills', 'salaries', 'employees',
      'salary_structures', 'employee_groups', 'shifts', 'stock_items', 'stores',
      'students', 'donations', 'golak_counts', 'rooms', 'guests', 'bookings',
      'vehicles', 'fiscal_budgets', 'official_communications', 'dispatch_letters',
      'receipt_letters', 'staff_documents', 'leave_requests', 'bank_details',
      'cheques', 'purchase_orders', 'users'
    ];

    try {
      for (const colName of collectionsToSync) {
        try {
          const snap = await getDocs(collection(db, colName));
          if (!snap.empty) {
            totalSynced += snap.docs.length;
          }
        } catch (_) { }
      }
      const nowStr = new Date().toLocaleString();
      setLastCloudSyncTime(nowStr);
      if (typeof window !== 'undefined') {
        pruneBloatedLocalStorageKeys(false);
        safeLocalStorageSet('sgpc_last_cloud_sync_time', nowStr);
        safeLocalStorageSet('sgpc_offline_sync_summary', JSON.stringify({ totalSynced, timestamp: Date.now() }));
      }
      toast({
        title: 'Offline Cache Synchronized 🚀',
        description: `Successfully fetched and cached ${totalSynced} records from Firebase for 100% offline usage.`,
      });
      return totalSynced;
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Sync Notice',
        description: err.message || 'Could not complete cloud data fetch.',
      });
      return totalSynced;
    } finally {
      setIsSyncingCloudData(false);
    }
  }, [db, toast]);



  const FISCAL_2026_START = React.useMemo(() => new Date('2026-04-01T00:00:00'), []);

  const userProfileRef = useMemoFirebase(() => (user && db) ? doc(db, 'users', user.uid) : null, [user, db]);
  const { data: rawUserProfile, isLoading: isProfileLoading } = useDoc<UserProfile>(userProfileRef);

  const currentUserProfile = React.useMemo(() => {
    return rawUserProfile || (typeof window !== 'undefined' ? getActiveOfflineSession() : null);
  }, [rawUserProfile]);

  const executeSecureAction = React.useCallback(async (
    policyKey: keyof TwoFactorPolicyTree,
    meta: { title: string; description?: string; targetEmail?: string },
    action: () => Promise<void> | void
  ) => {
    if (twoFactorPolicies.master2FAEnabled === false || twoFactorPolicies[policyKey] === false) {
      await action();
      return;
    }

    const effectiveEmail = meta.targetEmail || currentUserProfile?.email || user?.email || '';
    if (!effectiveEmail) throw new Error('A verified account email is required for this security confirmation.');
    const gracePeriodMinutes = typeof twoFactorPolicies.sessionGraceMinutes === 'number' ? twoFactorPolicies.sessionGraceMinutes : 10;
    const gracePeriodMs = gracePeriodMinutes * 60 * 1000;
    const lastVerified = lastVerifiedTimeRef.current[effectiveEmail] || 0;

    if (gracePeriodMs > 0 && Date.now() - lastVerified < gracePeriodMs) {
      await action();
      return;
    }

    setSecureModalState({
      open: true,
      title: meta.title,
      description: meta.description,
      targetEmail: effectiveEmail,
      totpSecret: currentUserProfile?.twoFactorSecret,
      onSuccess: async () => {
        lastVerifiedTimeRef.current[effectiveEmail] = Date.now();
        await action();
      },
    });
  }, [twoFactorPolicies, currentUserProfile, user]);

  const isSuperAdmin = React.useMemo(() => {
    const cleanUserEmail = (user?.email || '').toLowerCase().trim();
    const cleanProfileEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    const cleanUid = user?.uid || currentUserProfile?.uid || '';

    // CRITICAL: iadesgpc@gmail.com is strictly Central Admin (Operational ERP Auditor), NEVER Super Admin!
    if (
      cleanUserEmail === 'iadesgpc@gmail.com' ||
      cleanProfileEmail === 'iadesgpc@gmail.com'
    ) {
      return false;
    }

    // This explicitly designated Branch identity must never inherit Super Admin from stale profile/UID metadata.
    if (cleanUserEmail === 'babaajapalsingh@gmail.com' || cleanProfileEmail === 'babaajapalsingh@gmail.com') {
      return false;
    }

    // Direct canonical mapping for Super Admin: prabhjotsinghmsuic@gmail.com (and aliases)
    if (
      cleanUserEmail === 'prabhjotsinghmsuic@gmail.com' ||
      cleanProfileEmail === 'prabhjotsinghmsuic@gmail.com' ||
      cleanUserEmail === 'prabhjotsinghmusic@gmail.com' ||
      cleanProfileEmail === 'prabhjotsinghmusic@gmail.com' ||
      cleanUserEmail === 'prabhjotsinghmusis@gmail.com' ||
      cleanProfileEmail === 'prabhjotsinghmusis@gmail.com' ||
      cleanUserEmail === 'prabhjotsinghmusic2@gmail.com' ||
      cleanProfileEmail === 'prabhjotsinghmusic2@gmail.com' ||
      cleanUid === 'prabhjotsinghmusic-superadmin'
    ) {
      return true;
    }

    if (currentUserProfile?.role === 'branch' || currentUserProfile?.role === 'user' || currentUserProfile?.role === 'admin') {
      return false;
    }

    return (
      [
        '8zH7VYp5CzOTFTowKJiwcPf9f023',
        'qfNmMOdLBFcvGv5whZusePkRSpF2',
        'c5krDomKW1eoQac5ErLAoz0WJzn1',
        // NOTE: YoRUUJ06Y8gtoi4HhnyLHUWjY7o2 is a Branch account (role: 'branch'), NOT a super admin.
        // Removed from this list so Admin can see and manage it correctly.
      ].includes(cleanUid) ||
      currentUserProfile?.role === 'superadmin' ||
      currentUserProfile?.role === 'super-admin'
    );
  }, [user, currentUserProfile]);

  const isAdmin = React.useMemo(() => {
    const cleanUserEmail = (user?.email || '').toLowerCase().trim();
    const cleanProfileEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    const displayName = (currentUserProfile?.displayName || '').toUpperCase();
    const designation = (currentUserProfile?.designation || '').toUpperCase();

    // Canonical institutional Admin accounts. These identities must never be
    // inferred as Branch accounts from their email address.
    if (
      cleanUserEmail === 'iadesgpc@gmail.com' ||
      cleanProfileEmail === 'iadesgpc@gmail.com'
    ) {
      return true;
    }

    if (isSuperAdmin) return false;

    // Explicit Branch role always wins over display-name/designation heuristics.
    if (
      currentUserProfile?.role === 'branch' ||
      currentUserProfile?.role === 'branch_manager' ||
      cleanUserEmail === 'babaajapalsingh@gmail.com' ||
      cleanProfileEmail === 'babaajapalsingh@gmail.com'
    ) {
      return false;
    }

    return currentUserProfile?.role === 'admin' ||
      (currentUserProfile?.role as any) === 'auditor' ||
      displayName.includes('INTERNAL AUDITOR') ||
      designation.includes('INTERNAL AUDITOR');
  }, [currentUserProfile, isSuperAdmin, user]);

  const isPrincipal = React.useMemo(() => currentUserProfile?.role === 'principal', [currentUserProfile]);

  const isHeadOffice = React.useMemo(() => currentUserProfile?.role === 'head_office', [currentUserProfile]);

  const isExecutive = React.useMemo(() => {
    if (isSuperAdmin || isAdmin) return false;
    return currentUserProfile?.role === 'executive' || currentUserProfile?.role === 'secretary_education' || currentUserProfile?.role === 'assistant_director';
  }, [currentUserProfile, isSuperAdmin, isAdmin]);

  const isBranch = React.useMemo(() => {
    if (isSuperAdmin || isAdmin || isExecutive || isHeadOffice) return false;
    // Baba Ajapal Singh's account is an explicitly designated Branch account.
    const cleanUserEmail = (user?.email || '').toLowerCase().trim();
    const cleanProfileEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    return currentUserProfile?.role === 'branch' ||
      currentUserProfile?.role === 'branch_manager' ||
      cleanUserEmail === 'babaajapalsingh@gmail.com' ||
      cleanProfileEmail === 'babaajapalsingh@gmail.com';
  }, [currentUserProfile, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, user]);

  const currentUserRole = React.useMemo((): 'superadmin' | 'admin' | 'principal' | 'executive' | 'branch' | 'user' =>
    isSuperAdmin ? 'superadmin' : isAdmin ? 'admin' : isPrincipal ? 'principal' : isExecutive ? 'executive' : isBranch ? 'branch' : 'user',
    [isSuperAdmin, isAdmin, isPrincipal, isExecutive, isBranch]
  );

  const canApproveSalaryAdvances = React.useMemo(() => {
    return canApproveSalaryAdvance(user, currentUserProfile).allowed;
  }, [user, currentUserProfile]);

  const branchRootId = React.useMemo(() => {
    if (!user) return null;

    let candidate: string | null = null;
    const cleanUserEmail = (user?.email || '').toLowerCase().trim();
    const cleanProfileEmail = (currentUserProfile?.email || '').toLowerCase().trim();
    if (isSuperAdmin) {
      candidate = selectedUserIdForAdmin || null;
    } else if (isExecutive || isHeadOffice) {
      // Secretary Education, Assistant Director and Head Office see consolidated institution-wide data by default. A branch is
      // loaded only when the user explicitly selects one in the global branch scope.
      candidate = selectedUserIdForAdmin || null;
    } else if (isAdmin) {
      // Admin has institution-wide scope by default; a branch scope is used only when explicitly selected.
      candidate = selectedUserIdForAdmin || null;
    } else if (isBranch) {
      candidate = currentUserProfile?.branchId || user.uid;
    } else {
      // Regular staff user is under a branch
      candidate = currentUserProfile?.branchId || null;
    }

    if (!candidate) return null;

    // Guard against email strings or aliases as branch IDs: resolve genuine branch UID
    if (candidate.includes('@')) {
      const lower = candidate.toLowerCase().trim();
      // Primary designated Baba Ajapal Singh branch account
      if (lower === 'babaajapalsingh@gmail.com') return 'YoRUUJ06Y8gtoi4HhnyLHUWjY7o2';

      // 1. Try local cache of offline accounts
      if (typeof window !== 'undefined') {
        try {
          const credsStr = localStorage.getItem('sgpc_offline_credentials');
          if (credsStr) {
            const usersMap = JSON.parse(credsStr);
            const rec = usersMap[lower];
            if (isGenuineUid(rec?.profile?.branchId)) return rec.profile.branchId;
            if (isGenuineUid(rec?.profile?.uid)) return rec.profile.uid;
          }
        } catch (_) { }
      }

      // 2. ONLY return currentUserProfile.uid IF the currently signed-in user IS actually this branch
      if (cleanProfileEmail === lower || cleanUserEmail === lower) {
        if (isGenuineUid(currentUserProfile?.uid)) return currentUserProfile!.uid;
      }
    }

    // Both user and branch directories are initialized later in this
    // provider. Keep the selected identifier as-is here; scopedBranchIds
    // resolves aliases after the branches collection is initialized.
    return candidate;
  }, [isAdmin, isBranch, isExecutive, isHeadOffice, isSuperAdmin, selectedUserIdForAdmin, currentUserProfile, user]);

  const [masterAccountsState, setMasterAccountsState] = React.useState<AccountHead[]>(() => getAllMasterAccounts());
  const refreshAccounts = React.useCallback(() => {
    setMasterAccountsState(getAllMasterAccounts(branchRootId || undefined));
  }, [branchRootId]);
  React.useEffect(() => {
    refreshAccounts();
    const handleAccUpdate = () => refreshAccounts();
    window.addEventListener('sgpc:accounts-updated', handleAccUpdate);
    return () => window.removeEventListener('sgpc:accounts-updated', handleAccUpdate);
  }, [refreshAccounts]);

  // Auto-heal active session if UID or branchId was erroneously set to an email address
  const lastSyncedProfileSignatureRef = React.useRef<string>('');
  React.useEffect(() => {
    if (!db || !currentUserProfile?.email) return;
    const cleanEmail = currentUserProfile.email.trim().toLowerCase();
    const hasCorruptedId = !isGenuineUid(currentUserProfile.uid) || !isGenuineUid(currentUserProfile.branchId);

    if (hasCorruptedId) {
      resolveRealUserProfile(db, cleanEmail).then((genuine) => {
        if (genuine && isGenuineUid(genuine.uid)) {
          console.log('[Data Context Auto-Heal]: Reconnected genuine original branch UID:', genuine.uid);
          setActiveOfflineSession(genuine);
        }
      });
    } else {
      const signature = `${cleanEmail}_${currentUserProfile.uid}_${currentUserProfile.role}_${currentUserProfile.branchId}`;
      if (lastSyncedProfileSignatureRef.current !== signature) {
        lastSyncedProfileSignatureRef.current = signature;
        syncUserIdentityToCloud(db, currentUserProfile).catch(() => { });
      }
    }
  }, [db, currentUserProfile]);

  const allUsersCollection = useMemoFirebase(() => {
    if (!db || !currentUserProfile) return null;
    if (currentUserRole === 'user' && !isExecutive && !isHeadOffice) return null; // Standard employees don't need users lists
    // Institution-wide oversight desks (Admin, Secretary Education, Head Office) read the
    // full user directory so the global hub filter can list and scope every branch.
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && user) {
      return collection(db, 'users');
    }
    if (branchRootId) {
      const branchIds = Array.from(
        new Set(
          [
            branchRootId,
            user?.uid,
            currentUserProfile.branchId,
            currentUserProfile.branchCode,
            currentUserProfile.email,
            '9J5wrijG9iYYXnFaEzzelHvexcU2',
          ].filter((id): id is string => Boolean(id))
        )
      );
      return branchIds.length > 1
        ? query(collection(db, 'users'), where('branchId', 'in', branchIds.slice(0, 10)))
        : query(collection(db, 'users'), where('branchId', '==', branchRootId));
    }
    return null;
  }, [db, isAdmin, isExecutive, isHeadOffice, isSuperAdmin, branchRootId, selectedUserIdForAdmin, currentUserProfile, currentUserRole, user]);

  const { data: allUsersData, isLoading: isAllUsersLoading } = useCollection<UserProfile>(allUsersCollection);
  const adminCreatedUsersCollection = useMemoFirebase(() => {
    if (!db || !isAdmin || isSuperAdmin || selectedUserIdForAdmin || !user) return null;
    return query(collection(db, 'users'), where('createdBy', '==', user.uid));
  }, [db, isAdmin, isSuperAdmin, selectedUserIdForAdmin, user]);
  const { data: adminCreatedUsersData } = useCollection<UserProfile>(adminCreatedUsersCollection);
  // Admin-visible Branch accounts: query all users with role 'branch'.
  // This ensures Admin sees branches regardless of adminId/createdBy fields.
  const adminBranchesCollection = useMemoFirebase(() => {
    if (!db || !isAdmin || isSuperAdmin || !user) return null;
    return query(collection(db, 'users'), where('role', '==', 'branch'));
  }, [db, isAdmin, isSuperAdmin, user]);
  const { data: adminBranchesData } = useCollection<UserProfile>(adminBranchesCollection);
  const branchCreatedUsersCollection = useMemoFirebase(() => {
    if (!db || !isBranch || !user) return null;
    return query(collection(db, 'users'), where('createdBy', '==', user.uid));
  }, [db, isBranch, user]);
  const { data: branchCreatedUsersData, isLoading: isBranchCreatedUsersLoading } =
    useCollection<UserProfile>(branchCreatedUsersCollection);
  const branchCodeUsersCollection = useMemoFirebase(() => {
    const branchCode = currentUserProfile?.branchCode?.trim().toUpperCase();
    if (!db || !isBranch || !branchCode) return null;
    // Signup-code accounts can have legacy or inconsistent role values. The branch
    // directory must discover accounts by branch ownership first, then filter inactive
    // or privileged accounts in the directory layer; a role filter here silently hides
    // valid staff accounts even though they were created successfully.
    return query(
      collection(db, 'users'),
      where('branchCode', '==', branchCode)
    );
  }, [db, isBranch, currentUserProfile?.branchCode]);
  const { data: branchCodeUsersData } = useCollection<UserProfile>(branchCodeUsersCollection);
  const { data: branchesData } = useCollection<Branch>(useMemoFirebase(() => (db && user) ? collection(db, 'branches') : null, [db, user]));
  const [adminHydratedBranches, setAdminHydratedBranches] = React.useState<Branch[]>([]);
  const [adminHydratedWorkflows, setAdminHydratedWorkflows] = React.useState<WorkflowDefinition[]>([]);
  const [adminHydratedApprovalRequests, setAdminHydratedApprovalRequests] = React.useState<ApprovalRequest[]>([]);
  const [adminHydratedWorkflowSubmissions, setAdminHydratedWorkflowSubmissions] = React.useState<Array<Record<string, any>>>([]);

  const refreshAdminBranchesAndWorkflows = React.useCallback(async () => {
    if (!user || !(isSuperAdmin || isAdmin || isExecutive || isHeadOffice)) {
      setAdminHydratedBranches([]);
      setAdminHydratedWorkflows([]);
      setAdminHydratedApprovalRequests([]);
      setAdminHydratedWorkflowSubmissions([]);
      return;
    }
    try {
      const token = await user.getIdToken();
      const response = await fetch('/api/admin/branches-and-workflows', {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store',
      });
      if (!response.ok) return;
      const result = await response.json();
      if (!result?.success) return;
      if (Array.isArray(result.branches)) setAdminHydratedBranches(result.branches);
      if (Array.isArray(result.workflowDefinitions)) setAdminHydratedWorkflows(result.workflowDefinitions);
      if (Array.isArray(result.approvalRequests)) setAdminHydratedApprovalRequests(result.approvalRequests);
      if (Array.isArray(result.workflowSubmissions)) setAdminHydratedWorkflowSubmissions(result.workflowSubmissions);
    } catch (_) {
      // Live Firestore listeners remain primary when available.
    }
  }, [user, isSuperAdmin, isAdmin, isExecutive, isHeadOffice]);

  React.useEffect(() => {
    void refreshAdminBranchesAndWorkflows();
  }, [refreshAdminBranchesAndWorkflows]);

  const branches = React.useMemo(() => {
    return mergeAdminBranches(
      [...(branchesData || []), ...adminHydratedBranches],
      [...(allUsersData || []), ...(adminBranchesData || [])]
    );
  }, [branchesData, adminHydratedBranches, allUsersData, adminBranchesData]);
  const { data: primaryTeamMembers } = useCollection<TeamMember>(useMemoFirebase(() => {
    if (!db || !user || !currentUserProfile) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'team_members');
    return branchRootId ? collection(db, 'users', branchRootId, 'team_members') : null;
  }, [user, db, branchRootId, currentUserProfile, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  React.useEffect(() => {
    let cancelled = false;
    if (!user || currentUserRole !== 'branch') {
      setLegacyBranchTeamMembers([]);
      return;
    }

    const loadBranchTeamMembers = async () => {
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/auth/branch-team-members', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const result = await response.json();
        if (!response.ok || !result?.success || !Array.isArray(result.members)) {
          throw new Error(result?.error || 'Could not load branch staff records.');
        }
        if (!cancelled) setLegacyBranchTeamMembers(result.members as TeamMember[]);
      } catch (error) {
        console.error('[Branch Directory] Could not load legacy team members:', error);
        if (!cancelled) setLegacyBranchTeamMembers([]);
      }
    };

    void loadBranchTeamMembers();
    const handleRefreshBranchMembers = () => { void loadBranchTeamMembers(); };
    window.addEventListener('refresh-branch-team-members', handleRefreshBranchMembers);
    return () => {
      cancelled = true;
      window.removeEventListener('refresh-branch-team-members', handleRefreshBranchMembers);
    };
  }, [user, currentUserRole, currentUserProfile?.branchId, currentUserProfile?.branchCode]);
  const teamMembers = React.useMemo(() => {
    const membersById = new Map<string, TeamMember>();
    (legacyBranchTeamMembers || []).forEach((member) => membersById.set(member.id, member));
    (primaryTeamMembers || []).forEach((member) => membersById.set(member.id, member));
    return Array.from(membersById.values());
  }, [legacyBranchTeamMembers, primaryTeamMembers]);

  // Universal branch identifier resolver for scoped collection queries:
  // Combines branchRootId, branch codes, contact emails, document IDs, and legacy aliases
  // to ensure querying records by branchId never drops records using an alias or email.
  const scopedBranchIds = React.useMemo(() => {
    if (!branchRootId) return [];
    const ids = resolveBranchKeys(branchRootId, {
      branches,
      currentUserProfile,
      currentUser: { uid: user?.uid, email: user?.email },
    });
    // Never add the central auditor's own branch/profile to a selected branch scope.
    if (isBranch) {
      if (currentUserProfile?.branchId) ids.add(currentUserProfile.branchId);
      if (currentUserProfile?.branchCode) ids.add(currentUserProfile.branchCode);
    }

    (branches || []).forEach((b: any) => {
      const bId = String(b?.id || '').trim();
      const bBranchId = String(b?.branchId || '').trim();
      const bEmail = String(b?.contactEmail || '').toLowerCase().trim();
      if (
        bId === branchRootId ||
        bBranchId === branchRootId ||
        (bEmail && bEmail === branchRootId.toLowerCase().trim()) ||
        (bId && ids.has(bId)) ||
        (bBranchId && ids.has(bBranchId))
      ) {
        if (bId) ids.add(bId);
        if (bBranchId) ids.add(bBranchId);
        if (bEmail) ids.add(bEmail);
      }
    });

    return Array.from(ids).slice(0, 10);
  }, [branchRootId, isBranch, currentUserProfile, branches, user?.uid, user?.email]);
  const { data: roles } = useCollection<Role>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'roles');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'roles'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'roles'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: contractTypes } = useCollection<ContractTypeRecord>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'contract_types');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'contract_types'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'contract_types'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const isCentralRole = isSuperAdmin || isAdmin || isExecutive || isHeadOffice;
  const { data: parties, isLoading: isPartiesLoading } = useCollection<Party>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isCentralRole && !selectedUserIdForAdmin) return collectionGroup(db, 'parties');
    return branchRootId ? collection(db, 'users', branchRootId, 'parties') : null;
  }, [db, branchRootId, isCentralRole, selectedUserIdForAdmin]));
  const { data: advances, isLoading: isAdvancesLoading, error: advancesError } = useCollection<Advance>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isCentralRole && !selectedUserIdForAdmin) return collectionGroup(db, 'advances');
    return branchRootId ? collection(db, 'users', branchRootId, 'advances') : null;
  }, [db, branchRootId, isCentralRole, selectedUserIdForAdmin]));
  const { data: expenses, isLoading: isExpensesLoading, error: expensesError } = useCollection<Expense>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isCentralRole && !selectedUserIdForAdmin) return collectionGroup(db, 'expenses');
    return branchRootId ? collection(db, 'users', branchRootId, 'expenses') : null;
  }, [db, branchRootId, isCentralRole, selectedUserIdForAdmin]));
  const { data: bills } = useCollection<Bill>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isCentralRole && !selectedUserIdForAdmin) return collectionGroup(db, 'bills');
    return branchRootId ? collection(db, 'users', branchRootId, 'bills') : null;
  }, [db, branchRootId, isCentralRole, selectedUserIdForAdmin]));
  const { data: bankDetails, isLoading: isBankDetailsLoading } = useCollection<BankDetail>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isCentralRole && !selectedUserIdForAdmin) return collectionGroup(db, 'bank_details');
    return branchRootId ? collection(db, 'users', branchRootId, 'bank_details') : null;
  }, [db, branchRootId, isCentralRole, selectedUserIdForAdmin]));
  const { data: employeesData, isLoading: isEmployeesLoading } = useCollection<Employee>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'employees');
    if (branchRootId) {
      const branch = branches?.find(
        (candidate) =>
          candidate.id === branchRootId || candidate.branchId === branchRootId
      );
      const branchIds = Array.from(
        new Set(
          [
            branchRootId,
            ...scopedBranchIds,
            currentUserProfile?.branchId,
            currentUserProfile?.branchCode,
            branch?.id,
            branch?.branchId,
            (branch as any)?.contactEmail,
            // Corrupted legacy profiles may store the branch email as branchId.
            (currentUserProfile?.branchId || '').includes('@')
              ? currentUserProfile?.branchId
              : null,
            // Self-scoped staff records created under the employee UID should also match.
            currentUserRole === 'user' ? user?.uid : null,
            currentUserRole === 'user' ? currentUserProfile?.uid : null,
            currentUserRole === 'user' ? currentUserProfile?.email : null,
            currentUserRole === 'user' ? user?.email : null,
          ].filter(
            (id): id is string => Boolean(id)
          )
        )
      );
      if (branchIds.length > 10) {
        return query(collection(db, 'employees'), where('branchId', 'in', branchIds.slice(0, 10)));
      }
      if (branchIds.length > 1) {
        return query(collection(db, 'employees'), where('branchId', 'in', branchIds));
      }
      return query(collection(db, 'employees'), where('branchId', '==', branchRootId));
    }
    return null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, branches, currentUserProfile?.branchCode, currentUserProfile?.branchId, currentUserProfile?.email, currentUserProfile?.uid, currentUserRole, user]));
  const linkedStaffEmployeeId = React.useMemo(() => {
    const linked = (currentUserProfile?.linkedEmployeeDocId || '').trim();
    if (linked) return linked;
    const staffCode = (currentUserProfile?.employeeId || '').trim();
    return staffCode || null;
  }, [currentUserProfile?.linkedEmployeeDocId, currentUserProfile?.employeeId]);
  const linkedStaffEmployeeRef = useMemoFirebase(
    () => (db && linkedStaffEmployeeId ? doc(db, 'employees', linkedStaffEmployeeId) : null),
    [db, linkedStaffEmployeeId]
  );
  const { data: linkedStaffEmployee } = useDoc<Employee>(linkedStaffEmployeeRef);
  const employees = React.useMemo(() => {
    if (!linkedStaffEmployee) return employeesData;
    if ((employeesData || []).some((employee) => employee.id === linkedStaffEmployee.id)) {
      return employeesData;
    }
    return [...(employeesData || []), linkedStaffEmployee];
  }, [employeesData, linkedStaffEmployee]);

  const { data: salariesData, isLoading: isSalariesLoading, error: salariesError } = useCollection<Salary>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (isSuperAdmin || isAdmin || isExecutive || isHeadOffice) return collection(db, 'salaries');
    if (currentUserRole === 'user' && user && linkedStaffEmployeeId) {
      // Signup-code onboarding stores both the dossier document ID and the official staff ID.
      // Historical salary rows may use either identifier, so query both without requiring
      // anyone to manually remap a staff ID after registration.
      const staffIdentifiers = Array.from(new Set([
        linkedStaffEmployeeId,
        currentUserProfile?.employeeId,
        linkedStaffEmployee?.employeeId,
        linkedStaffEmployee?.staffId,
        linkedStaffEmployee?.biometricId,
        linkedStaffEmployee?.userId,
        user.uid,
        currentUserProfile?.email,
        user.email,
        (linkedStaffEmployee as any)?.officialEmail,
        (linkedStaffEmployee as any)?.personalEmail,
      ].map((value) => String(value || '').trim()).filter(Boolean))).slice(0, 30);
      if (staffIdentifiers.length > 1) {
        return query(collection(db, 'salaries'), where('employeeId', 'in', staffIdentifiers));
      }
      return query(collection(db, 'salaries'), where('employeeId', '==', staffIdentifiers[0] || linkedStaffEmployeeId));
    }
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'salaries'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'salaries'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserRole, user, linkedStaffEmployeeId, currentUserProfile?.employeeId, currentUserProfile?.email, linkedStaffEmployee?.employeeId, linkedStaffEmployee?.staffId, linkedStaffEmployee?.biometricId, linkedStaffEmployee?.userId]));
  const salaries = React.useMemo(() => salariesData, [salariesData]);

  const { data: salaryStructures } = useCollection<SalaryStructure>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'salary_structures');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'salary_structures'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'salary_structures'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: employeeGroups } = useCollection<EmployeeGroup>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'employee_groups');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'employee_groups'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'employee_groups'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: shifts } = useCollection<Shift>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'shifts');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'shifts'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'shifts'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: stockItems } = useCollection<StockItem>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'stock_items');
    return branchRootId ? collection(db, 'users', branchRootId, 'stock_items') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: stockCategories } = useCollection<StockCategory>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'stock_categories');
    return branchRootId ? collection(db, 'users', branchRootId, 'stock_categories') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: stockLedgerEntries, isLoading: isStockLedgerLoading, error: stockLedgerError } = useCollection<StockLedgerEntry>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'stock_ledger');
    return branchRootId ? collection(db, 'users', branchRootId, 'stock_ledger') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: stores } = useCollection<Store>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'stores');
    return branchRootId ? collection(db, 'users', branchRootId, 'stores') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: storeItems } = useCollection<StoreItem>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'store_items');
    return branchRootId ? collection(db, 'users', branchRootId, 'store_items') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: storeLedgerEntries } = useCollection<StoreLedgerEntry>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'store_ledger');
    return branchRootId ? collection(db, 'users', branchRootId, 'store_ledger') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: fixedAssets } = useCollection<FixedAsset>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'fixed_assets');
    return branchRootId ? collection(db, 'users', branchRootId, 'fixed_assets') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: stationerySets } = useCollection<StationerySet>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'stationery_sets');
    return branchRootId ? collection(db, 'users', branchRootId, 'stationery_sets') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: purchaseOrders, isLoading: isPurchaseOrdersLoading, error: purchaseOrdersError } = useCollection<PurchaseOrder>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'purchase_orders');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'purchase_orders'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'purchase_orders'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: purchasePermissions } = useCollection<PurchasePermission>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'purchase_permissions');
    return branchRootId ? collection(db, 'users', branchRootId, 'purchase_permissions') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: notifications } = useCollection<Notification>(useMemoFirebase(() => (user && db && currentUserProfile) ? query(collection(db, 'users', user.uid, 'notifications'), orderBy('createdAt', 'desc')) : null, [user, db, currentUserProfile]));
  const { data: cheques } = useCollection<Cheque>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'cheques');
    return branchRootId ? collection(db, 'users', branchRootId, 'cheques') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: leaveRequests } = useCollection<LeaveRequest>(useMemoFirebase(() => {
    if (!db || !user) return null;
    const canReviewLeaves = currentUserProfile?.role === 'hr' ||
      currentUserProfile?.role === 'payroll_officer' ||
      currentUserProfile?.assignedDuties?.['canManageLeaves'] === true ||
      currentUserProfile?.assignedDuties?.['canApproveLeaves'] === true ||
      currentUserProfile?.assignedDuties?.['canVerifyStaffData'] === true;
    if ((isAdmin || isExecutive || isHeadOffice || canReviewLeaves) && !selectedUserIdForAdmin) return collection(db, 'leave_requests');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'leave_requests'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'leave_requests'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile]));
  const { data: staffProfileUpdateRequests } = useCollection<StaffProfileUpdateRequest>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'staff_profile_update_requests');
    if (currentUserRole === 'user' && user) {
      return query(
        collection(db, 'staff_profile_update_requests'),
        where('requestedBy', '==', user.uid)
      );
    }
    if (branchRootId) {
      const branchIds = scopedBranchIds.length > 0 ? scopedBranchIds : [branchRootId];
      return branchIds.length > 1
        ? query(collection(db, 'staff_profile_update_requests'), where('branchId', 'in', branchIds))
        : query(collection(db, 'staff_profile_update_requests'), where('branchId', '==', branchRootId));
    }
    return null;
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserRole, user]));
  const { data: rawDispatchLetters } = useCollection<DispatchLetter>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (currentUserProfile?.role === 'head_office' || ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin)) return collection(db, 'dispatch_letters');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'dispatch_letters'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'dispatch_letters'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile?.role]));
  const { data: inwardDispatchLetters } = useCollection<DispatchLetter>(useMemoFirebase(() => {
    if (!db || !branchRootId || currentUserProfile?.role === 'head_office' || ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin)) return null;
    const recipientIds = Array.from(new Set([...scopedBranchIds, 'ALL_BRANCHES', 'ALL'])).slice(0, 10);
    return query(collection(db, 'dispatch_letters'), where('internalRecipientId', 'in', recipientIds));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile?.role]));
  const dispatchLetters = React.useMemo(() => {
    if (currentUserProfile?.role === 'head_office' || ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin)) {
      return rawDispatchLetters || [];
    }
    const merged = new Map<string, DispatchLetter>();
    (rawDispatchLetters || []).forEach(l => merged.set(l.id, l));
    (inwardDispatchLetters || []).forEach(l => merged.set(l.id, l));
    return Array.from(merged.values());
  }, [rawDispatchLetters, inwardDispatchLetters, currentUserProfile?.role, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]);
  const { data: receiptLetters } = useCollection<ReceiptLetter>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if (currentUserProfile?.role === 'head_office' || ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin)) return collection(db, 'receipt_letters');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'receipt_letters'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'receipt_letters'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile?.role]));
  const { data: communications } = useCollection<OfficialCommunication>(useMemoFirebase(() => (db) ? collection(db, 'official_communications') : null, [db]));
  const { data: staffDocumentsData } = useCollection<StaffDocument>(useMemoFirebase(() => {
    if (!db || isProfileLoading || !currentUserProfile) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'staff_documents');
    if (currentUserRole === 'user' && user && linkedStaffEmployeeId) {
      return query(collection(db, 'staff_documents'), where('employeeId', '==', linkedStaffEmployeeId));
    }
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'staff_documents'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'staff_documents'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, isProfileLoading, currentUserProfile, currentUserRole, user, linkedStaffEmployeeId]));
  const staffDocuments = React.useMemo(() => staffDocumentsData, [staffDocumentsData]);

  const { data: donations } = useCollection<Donation>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'donations');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'donations'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'donations'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: golakCounts } = useCollection<GolakCount>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'golak_counts');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'golak_counts'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'golak_counts'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: rooms } = useCollection<Room>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'sarai_rooms');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'sarai_rooms'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'sarai_rooms'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: guests } = useCollection<Guest>(useMemoFirebase(() => db ? collection(db, 'sarai_guests') : null, [db]));
  const { data: bookings } = useCollection<Booking>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'sarai_bookings');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'sarai_bookings'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'sarai_bookings'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: vehicles } = useCollection<Vehicle>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fleet_vehicles');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fleet_vehicles'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fleet_vehicles'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: fuelLogs } = useCollection<FuelLog>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fleet_fuel_logs');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fleet_fuel_logs'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fleet_fuel_logs'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: vehicleMaintenances } = useCollection<VehicleMaintenance>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fleet_maintenance');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fleet_maintenance'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fleet_maintenance'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: transportRoutes } = useCollection<TransportRoute>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'transport_routes');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'transport_routes'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'transport_routes'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: fiscalBudgets, isLoading: isFiscalBudgetsLoading, error: fiscalBudgetsError } = useCollection<FiscalBudget>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fiscal_budgets');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fiscal_budgets'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fiscal_budgets'), where('branchId', '==', branchRootId));
  }, [db, user, branchRootId, scopedBranchIds, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: workflowDefinitionsData } = useCollection<WorkflowDefinition>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'workflow_definitions');
    if (!branchRootId) return null;
    const workflowBranchIds = Array.from(new Set(['central', ...scopedBranchIds])).slice(0, 10);
    return workflowBranchIds.length > 1
      ? query(collection(db, 'workflow_definitions'), where('branchId', 'in', workflowBranchIds))
      : query(collection(db, 'workflow_definitions'), where('branchId', '==', branchRootId));
  }, [db, user, branchRootId, scopedBranchIds, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const workflowDefinitions = React.useMemo(() => {
    const merged = mergeWorkflowDefinitions(workflowDefinitionsData, adminHydratedWorkflows);
    if (!selectedUserIdForAdmin) return merged;
    const allowed = new Set(['central', ...scopedBranchIds]);
    return merged.filter((item) => !item.branchId || allowed.has(item.branchId));
  }, [workflowDefinitionsData, adminHydratedWorkflows, selectedUserIdForAdmin, scopedBranchIds]);
  const { data: approvalRequestsData } = useCollection<ApprovalRequest>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'approval_requests');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'approval_requests'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'approval_requests'), where('branchId', '==', branchRootId));
  }, [db, user, branchRootId, scopedBranchIds, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const approvalRequests = React.useMemo(() => {
    const merged = mergeApprovalRequests(
      approvalRequestsData,
      adminHydratedApprovalRequests,
      adminHydratedWorkflowSubmissions
    );
    if (!selectedUserIdForAdmin) return merged;
    const allowed = new Set(scopedBranchIds);
    return merged.filter((item) => allowed.has(item.branchId));
  }, [approvalRequestsData, adminHydratedApprovalRequests, adminHydratedWorkflowSubmissions, selectedUserIdForAdmin, scopedBranchIds]);
  const { data: students } = useCollection<Student>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'students');
    if (!branchRootId) return null;
    if (currentUserProfile?.role === 'student' && currentUserProfile.studentId) {
      if (currentUserProfile.siblingGroupVerified === true && currentUserProfile.siblingGroupId) {
        return query(
          collection(db, 'students'),
          where('siblingGroupId', '==', currentUserProfile.siblingGroupId),
          where('siblingGroupVerified', '==', true)
        );
      }
      return query(collection(db, 'students'), where(documentId(), '==', currentUserProfile.studentId));
    }
    return scopedBranchIds.length > 1
      ? query(collection(db, 'students'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'students'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile?.role, currentUserProfile?.studentId]));
  const { data: classFees } = useCollection<ClassFee>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'class_fees');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'class_fees'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'class_fees'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: feeStructures } = useCollection<FeeStructure>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fee_structures');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fee_structures'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fee_structures'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: feeDiscounts } = useCollection<FeeDiscount>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'fee_discounts');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'fee_discounts'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'fee_discounts'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: studentReceipts, isLoading: isStudentReceiptsLoading, error: studentReceiptsError } = useCollection<StudentReceipt>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'student_receipts');
    if (currentUserProfile?.role === 'student' && currentUserProfile.studentId) {
      const permittedStudentIds = Array.from(new Set([
        currentUserProfile.studentId,
        ...(students || []).map((student) => student.id),
      ])).slice(0, 10);
      return query(collection(db, 'student_receipts'), where('studentId', 'in', permittedStudentIds));
    }
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'student_receipts'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'student_receipts'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin, currentUserProfile?.role, currentUserProfile?.studentId, students]));
  const { data: dailyClosings } = useCollection<DailyClosingRecord>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collection(db, 'daily_closings');
    if (!branchRootId) return null;
    return scopedBranchIds.length > 1
      ? query(collection(db, 'daily_closings'), where('branchId', 'in', scopedBranchIds))
      : query(collection(db, 'daily_closings'), where('branchId', '==', branchRootId));
  }, [db, branchRootId, scopedBranchIds, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: bankStatementUploads } = useCollection<BankStatementUpload>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'bankStatementUploads');
    return branchRootId ? collection(db, 'users', branchRootId, 'bankStatementUploads') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: bankStatementTransactions } = useCollection<BankStatementTransaction>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'bankStatementTransactions');
    return branchRootId ? collection(db, 'users', branchRootId, 'bankStatementTransactions') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: cashBookEntries } = useCollection<CashBookEntry>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'cashBookEntries');
    return branchRootId ? collection(db, 'users', branchRootId, 'cashBookEntries') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: reconciliationEntries } = useCollection<ReconciliationEntry>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'reconciliationEntries');
    return branchRootId ? collection(db, 'users', branchRootId, 'reconciliationEntries') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));
  const { data: reconciliationItems } = useCollection<ReconciliationItem>(useMemoFirebase(() => {
    if (!db || !user) return null;
    if ((isSuperAdmin || isAdmin || isExecutive || isHeadOffice) && !selectedUserIdForAdmin) return collectionGroup(db, 'reconciliationItems');
    return branchRootId ? collection(db, 'users', branchRootId, 'reconciliationItems') : null;
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, selectedUserIdForAdmin]));

  const targetBiometricDocId = (isAdmin && !selectedUserIdForAdmin) ? null : branchRootId || selectedUserIdForAdmin || currentUserProfile?.branchId || user?.uid || null;
  const { data: scopedBiometricDoc } = useDoc<BiometricData>(useMemoFirebase(() => (db && targetBiometricDocId) ? doc(db, 'biometricData', targetBiometricDocId) : null, [db, targetBiometricDocId]));
  const { data: allBiometricDocs } = useCollection<BiometricData>(useMemoFirebase(() => (db && isAdmin && !targetBiometricDocId) ? collection(db, 'biometricData') : null, [db, isAdmin, targetBiometricDocId]));

  const biometricData: BiometricData | null = React.useMemo(() => {
    if (targetBiometricDocId && scopedBiometricDoc) return scopedBiometricDoc;
    if (isAdmin && !targetBiometricDocId && allBiometricDocs && allBiometricDocs.length > 0) {
      const mergedMap = new Map<string, BiometricRecord>();
      allBiometricDocs.forEach((d) => {
        if (Array.isArray(d.data)) {
          d.data.forEach((r) => {
            if (r.employeeId && r.date) {
              mergedMap.set(`${String(r.employeeId).trim()}_${r.date}`, r);
            }
          });
        }
      });
      return {
        userId: user?.uid || 'admin',
        branchId: 'all',
        data: Array.from(mergedMap.values()),
        updatedAt: new Date().toISOString(),
      };
    }
    return scopedBiometricDoc || null;
  }, [targetBiometricDocId, scopedBiometricDoc, isAdmin, allBiometricDocs, user]);

  const { data: holidays } = useDoc<HolidayData>(useMemoFirebase(() => (db && branchRootId) ? doc(db, 'holidays', branchRootId) : null, [db, branchRootId]));

  const isSuperAdminUser = React.useCallback((u?: Partial<UserProfile> | null) => {
    if (!u) return false;
    const uid = u.uid || (u as any).id;
    const email = (u.email || '').toLowerCase();
    const role = u.role || (u as any).systemRole;
    return (
      uid === 'prabhjotsinghmusic-superadmin' ||
      uid === '8zH7VYp5CzOTFTowKJiwcPf9f023' ||
      uid === 'qfNmMOdLBFcvGv5whZusePkRSpF2' ||
      email === 'prabhjotsinghmsuic@gmail.com' ||
      email === 'prabhjotsinghmusic@gmail.com' ||
      email === 'prabhjotsinghmusis@gmail.com' ||
      email === 'prabhjotsinghmusic2@gmail.com' ||
      role === 'superadmin' ||
      role === 'super-admin'
    );
  }, []);

  const allUsers = React.useMemo(() => {
    const raw = getSafeUsers([
      ...(allUsersData || []),
      ...(adminCreatedUsersData || []),
      ...(isAdmin ? adminBranchesData || [] : []),
      ...(isBranch ? branchCreatedUsersData || [] : []),
      ...(isBranch ? branchCodeUsersData || [] : []),
      // Signup-code accounts can exist in the branch team_members directory even
      // when their top-level users profile has legacy/missing branch attribution.
      // Merge those verified branch-scoped members into the directory as profiles.
      ...(isBranch ? (teamMembers || []).map((member) => ({
        uid: member.id,
        id: member.id,
        name: member.name,
        displayName: member.name || member.email,
        email: member.email,
        role: (member.systemRole || 'user') as UserProfile['role'],
        designation: member.role,
        branchId: member.branchId || currentUserProfile?.branchId || undefined,
        branchCode: member.branchCode || currentUserProfile?.branchCode || undefined,
        employeeId: member.employeeId,
        linkedEmployeeDocId: member.linkedEmployeeDocId,
        signupCode: (member as any).signupCode,
        status: member.status || 'active',
        createdBy: member.createdBy,
      } as UserProfile)) : []),
    ]);
    // When a branch or regular user views users, Super Admin is completely isolated and invisible
    if (!isSuperAdmin) {
      return raw.filter(u => !isSuperAdminUser(u));
    }
    return raw;
  }, [allUsersData, adminCreatedUsersData, adminBranchesData, branchCreatedUsersData, branchCodeUsersData, teamMembers, currentUserProfile?.branchId, currentUserProfile?.branchCode, isBranch, isAdmin, isSuperAdmin, isSuperAdminUser]);

  const safeUsers = React.useMemo(() => allUsers.filter(u => !isSuperAdminUser(u)), [allUsers, isSuperAdminUser]);
  const safeNonAdminUsers = React.useMemo(() => {
    const list = safeUsers.filter(u => {
      // Include branch-role accounts and the designated branch account, without
      // referencing an undeclared outer `email` variable.
      const normalizedEmail = String(u.email || '').toLowerCase().trim();
      const isDesignatedBranchAccount =
        normalizedEmail === 'babaajapalsingh@gmail.com' ||
        normalizedEmail === 'babaajapalsingh@gamil.com';
      if (
        u.role !== 'branch' &&
        u.role !== 'branch_manager' &&
        !isDesignatedBranchAccount
      ) return false;
      const status = String(u.status || 'active').toLowerCase().trim();
      return status !== 'suspended' && status !== 'deleted' && status !== 'inactive' && status !== 'frozen';
    });

    return list;
  }, [safeUsers]);
  const sanitizeUpdate = React.useCallback((obj: any): any => {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
      return obj.map(item => sanitizeUpdate(item));
    }
    return Object.keys(obj).reduce((acc: any, key) => {
      const val = obj[key];
      if (val !== undefined) {
        acc[key] = (val !== null && typeof val === 'object') ? sanitizeUpdate(val) : val;
      }
      return acc;
    }, {});
  }, []);

  const addDonation = React.useCallback(async (donation: Omit<Donation, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => {
    if (db && branchRootId && user) {
      const id = uuidv4();
      await setDoc(doc(db, 'donations', id), { ...sanitizeUpdate(donation), id, branchId: branchRootId, createdBy: user.uid, createdAt: new Date().toISOString() });
    }
  }, [db, branchRootId, user, sanitizeUpdate]);

  const updateDonation = React.useCallback(async (id: string, updates: Partial<Donation>) => {
    if (db) await updateDoc(doc(db, 'donations', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteDonation = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'donations', id));
  }, [db]);

  const addGolakCount = React.useCallback(async (golakCount: Omit<GolakCount, 'id' | 'branchId' | 'createdAt'>) => {
    if (db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'golak_counts', id), { ...sanitizeUpdate(golakCount), id, branchId: branchRootId, createdAt: new Date().toISOString() });
    }
  }, [db, branchRootId, sanitizeUpdate]);

  const updateGolakCount = React.useCallback(async (id: string, updates: Partial<GolakCount>) => {
    if (db) await updateDoc(doc(db, 'golak_counts', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteGolakCount = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'golak_counts', id));
  }, [db]);

  // Feature 2: Sarai
  const addRoom = React.useCallback(async (room: Omit<Room, 'id' | 'branchId'>) => {
    if (db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'sarai_rooms', id), { ...sanitizeUpdate(room), id, branchId: branchRootId });
    }
  }, [db, branchRootId, sanitizeUpdate]);

  const updateRoom = React.useCallback(async (id: string, updates: Partial<Room>) => {
    if (db) await updateDoc(doc(db, 'sarai_rooms', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteRoom = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'sarai_rooms', id));
  }, [db]);

  const addGuest = React.useCallback(async (guest: Omit<Guest, 'id'>) => {
    if (db) {
      const id = uuidv4();
      await setDoc(doc(db, 'sarai_guests', id), { ...sanitizeUpdate(guest), id });
      return id;
    }
    return '';
  }, [db, sanitizeUpdate]);

  const updateGuest = React.useCallback(async (id: string, updates: Partial<Guest>) => {
    if (db) await updateDoc(doc(db, 'sarai_guests', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const addBooking = React.useCallback(async (booking: Omit<Booking, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => {
    if (db && branchRootId && user) {
      const id = uuidv4();
      await setDoc(doc(db, 'sarai_bookings', id), {
        ...sanitizeUpdate(booking),
        id,
        branchId: branchRootId,
        createdBy: user.uid,
        createdAt: new Date().toISOString()
      });
      if (booking.status === 'Checked-In') {
        await updateDoc(doc(db, 'sarai_rooms', booking.roomId), { status: 'Occupied' });
      }
    }
  }, [db, branchRootId, user, sanitizeUpdate]);

  const updateBooking = React.useCallback(async (id: string, updates: Partial<Booking>) => {
    if (db) {
      await updateDoc(doc(db, 'sarai_bookings', id), sanitizeUpdate(updates));
      if (updates.status === 'Checked-Out' || updates.status === 'Cancelled') {
        const bk = bookings?.find(b => b.id === id);
        if (bk?.roomId) {
          await updateDoc(doc(db, 'sarai_rooms', bk.roomId), { status: 'Available' });
        }
      }
    }
  }, [db, bookings, sanitizeUpdate]);

  const deleteBooking = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'sarai_bookings', id));
  }, [db]);

  // Feature 3: Fleet
  const addVehicle = React.useCallback(async (v: Omit<Vehicle, 'id' | 'branchId' | 'createdAt'>) => {
    if (db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'fleet_vehicles', id), { ...sanitizeUpdate(v), id, branchId: branchRootId, createdAt: new Date().toISOString() });
    }
  }, [db, branchRootId, sanitizeUpdate]);

  const updateVehicle = React.useCallback(async (id: string, updates: Partial<Vehicle>) => {
    if (db) await updateDoc(doc(db, 'fleet_vehicles', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteVehicle = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'fleet_vehicles', id));
  }, [db]);

  const addFuelLog = React.useCallback(async (log: Omit<FuelLog, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => {
    if (db && branchRootId && user) {
      const id = uuidv4();
      await setDoc(doc(db, 'fleet_fuel_logs', id), { ...sanitizeUpdate(log), id, branchId: branchRootId, createdBy: user.uid, createdAt: new Date().toISOString() });
      if (log.vehicleId && log.odometer) {
        await updateDoc(doc(db, 'fleet_vehicles', log.vehicleId), { currentOdometer: log.odometer });
      }
    }
  }, [db, branchRootId, user, sanitizeUpdate]);

  const deleteFuelLog = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'fleet_fuel_logs', id));
  }, [db]);

  const addVehicleMaintenance = React.useCallback(async (m: Omit<VehicleMaintenance, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => {
    if (db && branchRootId && user) {
      const id = uuidv4();
      await setDoc(doc(db, 'fleet_maintenance', id), { ...sanitizeUpdate(m), id, branchId: branchRootId, createdBy: user.uid, createdAt: new Date().toISOString() });
    }
  }, [db, branchRootId, user, sanitizeUpdate]);

  const updateVehicleMaintenance = React.useCallback(async (id: string, updates: Partial<VehicleMaintenance>) => {
    if (db) await updateDoc(doc(db, 'fleet_maintenance', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteVehicleMaintenance = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'fleet_maintenance', id));
  }, [db]);

  const addTransportRoute = React.useCallback(async (route: Omit<TransportRoute, 'id' | 'branchId' | 'createdAt'>) => {
    if (db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'transport_routes', id), { ...sanitizeUpdate(route), id, branchId: branchRootId, createdAt: new Date().toISOString() });
    }
  }, [db, branchRootId, sanitizeUpdate]);

  const updateTransportRoute = React.useCallback(async (id: string, updates: Partial<TransportRoute>) => {
    if (db) await updateDoc(doc(db, 'transport_routes', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const deleteTransportRoute = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'transport_routes', id));
  }, [db]);

  const assignStudentTransport = React.useCallback(async (studentId: string, transportData: Partial<Student>) => {
    if (!db) return;
    // Transport fields passed as `undefined` mean "clear this field". The generic
    // sanitizer drops undefined keys, which left the old route name and trip type
    // on the student record after a transport removal, so the allocator kept
    // showing the deleted route.
    const payload: Record<string, any> = {};
    Object.entries(transportData).forEach(([key, value]) => {
      payload[key] = value === undefined ? deleteField() : value;
    });
    await updateDoc(doc(db, 'students', studentId), payload);
  }, [db]);

  // Feature 4: Budget
  const addFiscalBudget = React.useCallback(async (budget: Omit<FiscalBudget, 'id' | 'branchId' | 'updatedAt' | 'updatedBy'>) => {
    if (db && branchRootId && user) {
      const id = uuidv4();
      await setDoc(doc(db, 'fiscal_budgets', id), { ...sanitizeUpdate(budget), id, branchId: branchRootId, updatedAt: new Date().toISOString(), updatedBy: user.uid });
    }
  }, [db, branchRootId, user, sanitizeUpdate]);

  const updateFiscalBudget = React.useCallback(async (id: string, updates: Partial<FiscalBudget>) => {
    if (db && user) await updateDoc(doc(db, 'fiscal_budgets', id), { ...sanitizeUpdate(updates), updatedAt: new Date().toISOString(), updatedBy: user.uid });
  }, [db, user, sanitizeUpdate]);

  const deleteFiscalBudget = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'fiscal_budgets', id));
  }, [db]);

  // Feature 5: Sequential Workflow
  const addWorkflowDefinition = React.useCallback(async (def: Omit<WorkflowDefinition, 'id' | 'branchId' | 'createdAt'>) => {
    const targetBranchId = branchRootId || ((isAdmin || isExecutive || isHeadOffice) ? 'central' : null);
    if (!db || !targetBranchId) return;
    const id = uuidv4();
    const payload = { ...sanitizeUpdate(def), id, branchId: targetBranchId, createdAt: new Date().toISOString() };
    try {
      await setDoc(doc(db, 'workflow_definitions', id), payload);
    } catch (err) {
      if (user && isAdmin) {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/branches-and-workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'create_workflow_definition', definition: payload }),
        });
        if (!res.ok) throw err;
      } else {
        throw err;
      }
    }
    await refreshAdminBranchesAndWorkflows();
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, user, sanitizeUpdate, refreshAdminBranchesAndWorkflows]);

  const updateWorkflowDefinition = React.useCallback(async (id: string, updates: Partial<WorkflowDefinition>) => {
    if (!db) return;
    const cleanUpdates = sanitizeUpdate(updates);
    try {
      await updateDoc(doc(db, 'workflow_definitions', id), cleanUpdates);
    } catch (err) {
      if (user && isAdmin) {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/branches-and-workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'update_workflow_definition', id, updates: cleanUpdates }),
        });
        if (!res.ok) throw err;
      } else {
        throw err;
      }
    }
    await refreshAdminBranchesAndWorkflows();
  }, [db, user, isAdmin, sanitizeUpdate, refreshAdminBranchesAndWorkflows]);

  const deleteWorkflowDefinition = React.useCallback(async (id: string) => {
    if (!db) return;
    try {
      await deleteDoc(doc(db, 'workflow_definitions', id));
    } catch (err) {
      if (user && isAdmin) {
        const token = await user.getIdToken();
        const res = await fetch('/api/admin/branches-and-workflows', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ action: 'delete_workflow_definition', id }),
        });
        if (!res.ok) throw err;
      } else {
        throw err;
      }
    }
    await refreshAdminBranchesAndWorkflows();
  }, [db, user, isAdmin, refreshAdminBranchesAndWorkflows]);

  const createApprovalRequest = React.useCallback(async (req: Omit<ApprovalRequest, 'id' | 'branchId' | 'currentStepIndex' | 'status' | 'history' | 'createdAt' | 'updatedAt'>) => {
    const targetBranchId = branchRootId || ((isAdmin || isExecutive || isHeadOffice) ? 'central' : null);
    if (db && targetBranchId) {
      // Prevent duplicate pending requests for the same record; allow resubmission if Sent Back
      const existingReq = approvalRequests?.find(
        r => r.referenceId === req.referenceId &&
          r.module === req.module &&
          (r.status === 'Pending' || r.status === 'Sent Back')
      );
      const now = new Date().toISOString();
      if (existingReq) {
        if (existingReq.status === 'Pending') {
          throw new Error('A pending approval request already exists for this record.');
        }
        // Resubmission of a Sent Back record: reset stage to principal, status to Pending
        if (!user) throw new Error('Sign in before resubmitting this request.');
        const token = await user.getIdToken();
        const response = await fetch('/api/approval-requests/resubmit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ requestId: existingReq.id, corrections: { referenceTitle: req.referenceTitle } }),
        });
        const result = await response.json();
        if (!response.ok || !result?.success) throw new Error(result?.error || 'Could not resubmit approval request.');
        await refreshAdminBranchesAndWorkflows();
        return;
      }

      const id = uuidv4();
      await setDoc(doc(db, 'approval_requests', id), {
        ...sanitizeUpdate(req),
        id,
        branchId: targetBranchId,
        currentStepIndex: 0,
        approvalStage: 'principal',
        status: 'Pending',
        history: [{
          stepIndex: 0,
          stepRole: 'Requester',
          action: 'Approved' as const,
          actionBy: req.requestedBy,
          actionByName: req.requestedByName,
          timestamp: now,
          comments: 'Request submitted for multi-tier approval'
        }],
        createdAt: now,
        updatedAt: now
      });
      await refreshAdminBranchesAndWorkflows();
    }
  }, [db, branchRootId, isAdmin, isExecutive, isHeadOffice, sanitizeUpdate, approvalRequests, refreshAdminBranchesAndWorkflows]);

  const processApprovalAction = React.useCallback(async (requestId: string, action: 'Approved' | 'Rejected' | 'Sent Back', comments?: string) => {
    if (!db || !user) return;
    const req = approvalRequests?.find(r => r.id === requestId);
    if (!req) throw new Error('Approval request not found or not accessible.');

    if ((req as any).isWorkflowSubmission) {
      const token = await user.getIdToken();
      const apiAction = action === 'Approved' ? 'APPROVE' : action === 'Rejected' ? 'REJECT' : 'RETURN';
      const response = await fetch('/api/workflow-submissions', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          submissionId: (req as any).submissionId || req.id,
          action: apiAction,
          comments: comments || '',
        }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'Could not process workflow submission action.');
      }
      await refreshAdminBranchesAndWorkflows();
      return result.status;
    }

    // Operational approvals are authorized and committed by the server so the
    // request, source record, and approval history cannot be partially updated.
    const approvalToken = await user.getIdToken();
    const approvalResponse = await fetch('/api/approval-requests/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${approvalToken}` },
      body: JSON.stringify({ requestId, action, comments: comments || '' }),
    });
    const approvalResult = await approvalResponse.json();
    if (!approvalResponse.ok || !approvalResult?.success) {
      throw new Error(approvalResult?.error || 'Could not process approval action.');
    }
    if (approvalResult.status === 'Approved' && req.module === 'Salary' && req.referenceId) {
      try {
        const token = await user.getIdToken();
        const response = await fetch('/api/accounting/payroll-accrual', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ salaryIds: [req.referenceId] }),
        });
        const result = await response.json();
        if (!response.ok || !result?.success) throw new Error(result?.error || 'Payroll accrual could not be completed.');
        const item = result.results?.[0];
        if (item?.status === 'awaiting_mapping') {
          toast({ variant: 'destructive', title: 'Salary finally approved; accounting mapping required', description: item.reason || 'Configure payroll accounts before posting the accrual.' });
        }
      } catch (error) {
        toast({ variant: 'destructive', title: 'Salary finally approved; accrual pending', description: error instanceof Error ? error.message : 'Retry payroll accrual from accounting workflow.' });
      }
    }
    await refreshAdminBranchesAndWorkflows();
    return approvalResult.status;

  }, [user, approvalRequests, refreshAdminBranchesAndWorkflows, toast]);

  const deleteApprovalRequest = React.useCallback(async (id: string) => {
    if (!user) throw new Error('Sign in to cancel this request.');
    const token = await user.getIdToken();
    const response = await fetch('/api/approval-requests/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ requestId: id, action: 'Cancelled' }),
    });
    const result = await response.json();
    if (!response.ok || !result?.success) throw new Error(result?.error || 'Could not cancel approval request.');
    await refreshAdminBranchesAndWorkflows();
  }, [user, refreshAdminBranchesAndWorkflows]);

  const markNotificationAsRead = React.useCallback(async (id: string) => { if (user && db) await updateDoc(doc(db, 'users', user.uid, 'notifications', id), { read: true }); }, [user, db]);
  const deleteNotification = React.useCallback(async (id: string) => { if (user && db) await deleteDoc(doc(db, 'users', user.uid, 'notifications', id)); }, [user, db]);
  const addSystemNotification = React.useCallback(async (t: string, m: string, ty: NotificationType, tid?: string) => {
    const target = tid || user?.uid;
    if (target && db) {
      const id = uuidv4();
      await setDoc(doc(db, 'users', target, 'notifications', id), {
        id,
        userId: target,
        title: t,
        message: m,
        type: ty,
        createdAt: new Date().toISOString(),
        read: false,
      });
    }
  }, [user, db]);
  const saveBiometricData = React.useCallback(async (d: BiometricRecord[], branchIdOverride?: string) => {
    const targetBranch = branchIdOverride || branchRootId || selectedUserIdForAdmin || currentUserProfile?.branchId || user?.uid || 'default_branch';
    const cleanData: BiometricRecord[] = JSON.parse(JSON.stringify(d || []));

    // Merge incoming records with existing records keyed by `${employeeId}_${date}`
    const existing = biometricData?.data || [];
    const mergedMap = new Map<string, BiometricRecord>();
    existing.forEach((r) => {
      if (r.employeeId && r.date) {
        mergedMap.set(`${String(r.employeeId).trim()}_${r.date}`, r);
      }
    });
    cleanData.forEach((r: BiometricRecord) => {
      if (r.employeeId && r.date) {
        mergedMap.set(`${String(r.employeeId).trim()}_${r.date}`, r);
      }
    });
    const mergedData = Array.from(mergedMap.values());

    // Cache locally for immediate zero-latency UI reactivity (bounded to latest 50 records)
    if (typeof window !== 'undefined') {
      try {
        const previewSlice = mergedData.slice(0, 50);
        safeLocalStorageSet(`sgpc_biometric_data_${targetBranch}`, JSON.stringify(previewSlice));
        safeLocalStorageSet('sgpc_biometric_data_latest', JSON.stringify(previewSlice));
      } catch (_) { }
    }

    try {
      if (user && db) {
        await setDoc(doc(db, 'biometricData', targetBranch), {
          userId: user.uid,
          branchId: targetBranch,
          data: mergedData,
          updatedAt: new Date().toISOString()
        }, { merge: true });
        return;
      }
    } catch (clientErr: any) {
      console.warn('Client saveBiometricData warning, falling back to server action:', clientErr);
    }
    if (!user) throw new Error('Sign in again before saving biometric data.');
    const result = await saveBiometricDataAction(targetBranch, user.uid, mergedData, await user.getIdToken());
    if (!result.success) throw new Error(result.error || 'Could not save biometric attendance data.');
  }, [user, db, branchRootId, selectedUserIdForAdmin, currentUserProfile, biometricData]);
  const getEntityName = React.useCallback((pid: string) => parties?.find(x => x.id === pid)?.name || allUsers.find(x => x.uid === pid)?.displayName || pid, [parties, allUsers]);
  const getUserName = React.useCallback((uid: string) => allUsers.find(x => x.uid === uid)?.displayName || uid, [allUsers]);
  const getGroupName = React.useCallback((gid?: string) => gid ? employeeGroups?.find(x => x.id === gid)?.name || 'Unknown' : 'N/A', [employeeGroups]);
  const getShiftName = React.useCallback((sid?: string) => sid ? shifts?.find(x => x.id === sid)?.name || 'Unknown' : 'N/A', [shifts]);

  const linkEmployeeToUser = React.useCallback(async (employeeId: string, userId: string) => {
    if (!db) return;
    await runTransaction(db, async (transaction) => {
      const userRef = doc(db, 'users', userId);
      const teamMemberRef = doc(db, 'teamMembers', userId);
      const employeeRef = doc(db, 'employees', employeeId);
      const userSnapshot = await transaction.get(userRef);
      const teamMemberSnapshot = await transaction.get(teamMemberRef);
      const employeeSnapshot = await transaction.get(employeeRef);

      if (!employeeSnapshot.exists()) {
        throw new Error('The staff dossier no longer exists.');
      }

      const employeeData = employeeSnapshot.data() as any;
      const userData = userSnapshot.exists() ? (userSnapshot.data() as any) : (teamMemberSnapshot.exists() ? teamMemberSnapshot.data() as any : null);

      // Validate Branch Consistency: Cannot link staff records across branches unless admin
      if (currentUserRole === 'branch' && userData) {
        const userBranch = userData.branchId || currentUserProfile?.branchId;
        const employeeBranch = employeeData.branchId;
        if (userBranch && employeeBranch && userBranch !== employeeBranch) {
          throw new Error(`Branch Security Violation: Staff member belongs to branch ${employeeBranch}, but user account belongs to branch ${userBranch}.`);
        }
      }

      const institutionalStaffId = employeeData.employeeId || (employeeData.srNo ? `#${employeeData.srNo}` : employeeData.biometricId || employeeId);

      const userUpdatePayload: Record<string, any> = {
        linkedEmployeeDocId: employeeId,
        employeeId: institutionalStaffId,
        verificationStatus: 'verified',
        verificationRemarks: `Matched directly with Staff Dossier (${employeeData.name || 'Staff'}) on ${new Date().toISOString()}`,
      };
      if (employeeData.branchId) {
        userUpdatePayload.branchId = employeeData.branchId;
      }
      if (employeeData.branchCode) {
        userUpdatePayload.branchCode = employeeData.branchCode;
      }

      if (!userSnapshot.exists()) {
        transaction.set(userRef, userUpdatePayload, { merge: true });
      } else {
        transaction.update(userRef, userUpdatePayload);
      }

      if (teamMemberSnapshot.exists()) {
        transaction.update(teamMemberRef, userUpdatePayload);
      } else {
        transaction.set(teamMemberRef, {
          id: userId,
          name: userData?.displayName || userData?.name || employeeData.name || 'Staff User',
          email: userData?.email || employeeData.email || '',
          role: userData?.designation || employeeData.designation || 'Staff',
          ...userUpdatePayload,
        }, { merge: true });
      }

      const prevLink = userData;
      const previousEmployeeId = prevLink?.linkedEmployeeDocId || prevLink?.employeeId;
      const previousEmployeeRef = previousEmployeeId && previousEmployeeId !== employeeId
        ? doc(db, 'employees', previousEmployeeId)
        : null;
      const previousEmployeeSnapshot = previousEmployeeRef
        ? await transaction.get(previousEmployeeRef)
        : null;

      const previousUserId = employeeData.userId;
      const previousUserRef = previousUserId && previousUserId !== userId
        ? doc(db, 'users', previousUserId)
        : null;
      const previousUserSnapshot = previousUserRef
        ? await transaction.get(previousUserRef)
        : null;

      if (previousEmployeeRef && previousEmployeeSnapshot?.exists() && previousEmployeeSnapshot.data().userId === userId) {
        transaction.update(previousEmployeeRef, {
          userId: null,
          userEmail: null,
          hasUserAccount: false,
        });
      }

      if (previousUserRef && previousUserSnapshot?.exists()) {
        const previousUserData = previousUserSnapshot.data();
        if (
          previousUserData.linkedEmployeeDocId === employeeId ||
          previousUserData.employeeId === employeeId ||
          previousUserData.employeeId === institutionalStaffId
        ) {
          transaction.update(previousUserRef, {
            linkedEmployeeDocId: null,
            employeeId: null,
            verificationStatus: 'unlinked',
          });
        }
      }

      transaction.update(employeeRef, {
        userId,
        userEmail: (userData?.email) || null,
        hasUserAccount: true,
        verificationStatus: 'verified',
        onboardedAt: new Date().toISOString(),
      });
    });
  }, [db, currentUserRole, currentUserProfile?.branchId]);

  const updateBranchPolicy = React.useCallback(async (branchId: string, updates: Partial<Branch>) => {
    if (!db) return;
    await updateDoc(doc(db, 'branches', branchId), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);

  const updateUserProfile = React.useCallback(async (d: any, uid?: string) => {
    const target = uid || user?.uid;
    if (!target) throw new Error('A target user is required to update a user profile.');
    if (!db) throw new Error('Firestore database is unavailable.');
    await setDoc(doc(db, 'users', target), sanitizeUpdate(d), { merge: true });
  }, [user, db, sanitizeUpdate]);
  const addParty = React.useCallback(async (d: any, uid: string) => {
    if (db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'users', branchRootId, 'parties', id), { ...sanitizeUpdate(d), userId: uid, branchId: branchRootId, id });
      return id;
    }
  }, [db, branchRootId, sanitizeUpdate]);
  const updateParty = React.useCallback(async (id: string, uid: string, u: any) => { if (branchRootId && db) await updateDoc(doc(db, 'users', branchRootId, 'parties', id), sanitizeUpdate(u)); }, [db, branchRootId, sanitizeUpdate]);
  const deleteParty = React.useCallback(async (id: string, uid: string) => {
    if (branchRootId && db) {
      const party = (parties || []).find(p => p.id === id);
      const partyName = party?.name;

      // 1. Delete party document from branch registry
      await deleteDoc(doc(db, 'users', branchRootId, 'parties', id));

      // 2. Cascade delete linked advances for this party
      const linkedAdvances = (advances || []).filter(a => a.partyId === id || (partyName && a.partyId === partyName));
      for (const adv of linkedAdvances) {
        const owner = adv.branchId || branchRootId;
        try { await deleteDoc(doc(db, 'users', owner, 'advances', adv.id)); } catch (_) {}
        await purgeLinkedAccountingAndBrsEntries({ targetId: adv.id, targetType: 'advance', branchId: owner, db });
      }

      // 3. Cascade delete linked expenses for this party
      const linkedExpenses = (expenses || []).filter(e => e.partyId === id || (partyName && (e.partyId === partyName || e.firmName === partyName)));
      for (const exp of linkedExpenses) {
        const owner = exp.branchId || exp.userId || branchRootId;
        try { await deleteDoc(doc(db, 'users', owner, 'expenses', exp.id)); } catch (_) {}
        await purgeLinkedAccountingAndBrsEntries({ targetId: exp.id, targetType: 'expense', branchId: owner, db });
      }

      // 4. Cascade delete linked salaries if party was an employee/staff
      const linkedSalaries = (salaries || []).filter(s => s.employeeId === id || (partyName && s.employeeId === partyName));
      for (const sal of linkedSalaries) {
        try { await deleteDoc(doc(db, 'salaries', sal.id)); } catch (_) {}
        await purgeLinkedAccountingAndBrsEntries({ targetId: sal.id, targetType: 'salary', branchId: sal.branchId || branchRootId, db });
      }

      // 5. Purge accounting, DayBook, Unified Transactions and BRS for the party itself
      await purgeLinkedAccountingAndBrsEntries({
        targetId: id,
        targetType: 'party',
        partyName,
        branchId: branchRootId,
        db,
      });
    }
  }, [db, branchRootId, parties, advances, expenses, salaries]);
  const updateEmployee = React.useCallback(async (id: string, u: any) => {
    const cleanUpdates = sanitizeUpdate(u);
    let clientSucceeded = false;
    let clientError: any = null;

    if (db) {
      try {
        await updateDoc(doc(db, 'employees', id), cleanUpdates);
        clientSucceeded = true;
      } catch (err: any) {
        clientError = err;
        console.warn('[updateEmployee] Client Firestore write failed, attempting resilient server fallback API...', err);
      }
    }

    if (!clientSucceeded) {
      try {
        const idToken = user && typeof (user as any).getIdToken === 'function' ? await (user as any).getIdToken().catch(() => null) : null;
        const res = await fetch('/api/staff/update', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({ employeeId: id, updates: cleanUpdates }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || clientError?.message || 'Failed to update employee record on server.');
        }
      } catch (fallbackErr: any) {
        throw new Error(fallbackErr.message || clientError?.message || 'Failed to update employee record.');
      }
    }
  }, [db, user, sanitizeUpdate]);
  const deleteEmployee = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'employees', id)); }, [db]);
  const addEmployeeIncrement = React.useCallback(async (eid: string, i: Omit<Increment, 'id'>) => {
    if (db && employees) {
      const emp = employees.find(x => x.id === eid);
      if (!emp) return;
      const id = uuidv4();
      const processedBenefits = (i.extraBenefits || []).map(b => ({
        ...b,
        id: b.id || uuidv4()
      }));
      const benefitsTotal = processedBenefits.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
      const newInc: Increment = {
        ...sanitizeUpdate(i),
        id,
        extraBenefits: processedBenefits,
        extraBenefitsTotal: benefitsTotal,
        newGrossAmount: Number(i.newAmount || 0) + benefitsTotal,
      };
      const upInc = [...(emp.increments || []), newInc];
      const updatePayload: any = {
        increments: upInc,
        amount: i.newAmount
      };
      if (i.payScaleName) updatePayload.payScaleName = i.payScaleName;
      if (i.grade) updatePayload.grade = i.grade;
      if (i.designation) updatePayload.designation = i.designation;
      if (processedBenefits.length > 0) updatePayload.extraBenefits = processedBenefits;
      await updateDoc(doc(db, 'employees', eid), updatePayload);
    }
  }, [db, employees, sanitizeUpdate]);

  const updateEmployeeIncrement = React.useCallback(async (eid: string, incrementId: string, updates: Partial<Increment>) => {
    if (db && employees) {
      const emp = employees.find(x => x.id === eid);
      if (!emp || !emp.increments) return;
      const existingIndex = emp.increments.findIndex(inc => inc.id === incrementId);
      if (existingIndex === -1) return;

      const processedBenefits = updates.extraBenefits ? updates.extraBenefits.map(b => ({
        ...b,
        id: b.id || uuidv4()
      })) : emp.increments[existingIndex].extraBenefits || [];

      const benefitsTotal = processedBenefits.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
      const newAmount = updates.newAmount !== undefined ? updates.newAmount : emp.increments[existingIndex].newAmount;

      const updatedInc: Increment = {
        ...emp.increments[existingIndex],
        ...sanitizeUpdate(updates),
        extraBenefits: processedBenefits,
        extraBenefitsTotal: benefitsTotal,
        newGrossAmount: Number(newAmount || 0) + benefitsTotal
      };

      const upInc = [...emp.increments];
      upInc[existingIndex] = updatedInc;

      const sorted = [...upInc].sort((a, b) => new Date(b.effectiveDate || b.date).getTime() - new Date(a.effectiveDate || a.date).getTime());
      const latestInc = sorted[0];

      const updatePayload: any = { increments: upInc };
      if (latestInc && latestInc.id === incrementId) {
        updatePayload.amount = updatedInc.newAmount;
        if (updatedInc.payScaleName) updatePayload.payScaleName = updatedInc.payScaleName;
        if (updatedInc.grade) updatePayload.grade = updatedInc.grade;
        if (updatedInc.designation) updatePayload.designation = updatedInc.designation;
        if (processedBenefits.length > 0) updatePayload.extraBenefits = processedBenefits;
      }

      await updateDoc(doc(db, 'employees', eid), updatePayload);
    }
  }, [db, employees, sanitizeUpdate]);

  const deleteEmployeeIncrement = React.useCallback(async (eid: string, incrementId: string) => {
    if (db && employees) {
      const emp = employees.find(x => x.id === eid);
      if (!emp || !emp.increments) return;
      const upInc = emp.increments.filter(inc => inc.id !== incrementId);

      let targetAmount = emp.amount;
      let targetPayScale = emp.payScaleName;
      let targetGrade = emp.grade;
      let targetBenefits = emp.extraBenefits;

      if (upInc.length > 0) {
        const sorted = [...upInc].sort((a, b) => new Date(b.effectiveDate || b.date).getTime() - new Date(a.effectiveDate || a.date).getTime());
        const latest = sorted[0];
        targetAmount = latest.newAmount;
        targetPayScale = latest.payScaleName || emp.payScaleName;
        targetGrade = latest.grade || emp.grade;
        targetBenefits = latest.extraBenefits;
      } else {
        const deleted = emp.increments.find(inc => inc.id === incrementId);
        if (deleted && deleted.previousAmount !== undefined) {
          targetAmount = deleted.previousAmount;
          targetPayScale = deleted.previousPayScaleName || emp.payScaleName;
          targetGrade = deleted.previousGrade || emp.grade;
        }
      }

      const updatePayload: any = {
        increments: upInc,
        amount: targetAmount,
      };
      if (targetPayScale !== undefined) updatePayload.payScaleName = targetPayScale;
      if (targetGrade !== undefined) updatePayload.grade = targetGrade;
      if (targetBenefits !== undefined) updatePayload.extraBenefits = targetBenefits;

      await updateDoc(doc(db, 'employees', eid), updatePayload);
    }
  }, [db, employees]);

  const approveEmployeeIncrement = React.useCallback(async (eid: string, incrementId: string, approverName?: string) => {
    if (db && employees) {
      const emp = employees.find(x => x.id === eid);
      if (!emp || !emp.increments) return;
      const upInc = emp.increments.map(inc => {
        if (inc.id === incrementId) {
          return {
            ...inc,
            status: 'Approved' as const,
            isApproved: true,
            approvedBy: user?.uid,
            approvedByName: approverName || currentUserProfile?.displayName || user?.email || 'Authorized Administrator',
            approvedAt: new Date().toISOString(),
          };
        }
        return inc;
      });
      await updateDoc(doc(db, 'employees', eid), { increments: upInc });
    }
  }, [db, employees, user, currentUserProfile]);

  const addAdvance = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'advances', id), { ...d, id, branchId: branchRootId, adjustedAmount: 0, status: 'Draft' }); } }, [user, db, branchRootId]);
  const deleteAdvance = React.useCallback(async (id: string, userId: string) => { 
    const advance = (advances || []).find((item) => item.id === id);
    const ownerBranchId = advance?.branchId || userId || branchRootId;
    if (db) {
      // Delete across all candidate collection paths to guarantee complete removal from Firestore
      const candidatePaths = new Set<string>();
      if (ownerBranchId) candidatePaths.add(ownerBranchId);
      if (advance?.branchId) candidatePaths.add(advance.branchId);
      if (advance?.userId) candidatePaths.add(advance.userId);
      if (userId) candidatePaths.add(userId);
      if (branchRootId) candidatePaths.add(branchRootId);
      if (user?.uid) candidatePaths.add(user.uid);
      if (currentUserProfile?.branchId) candidatePaths.add(currentUserProfile.branchId);
      candidatePaths.add('babaajapalsingh@gmail.com');

      for (const p of candidatePaths) {
        try {
          await deleteDoc(doc(db, 'users', p, 'advances', id));
        } catch (_) {}
      }
      try {
        await deleteDoc(doc(db, 'advances', id));
      } catch (_) {}
    }

    // Clean up any linked or auto-generated expenses (e.g., exp_tally_${id} or expenses with adjustments referencing id)
    const linkedExpenses = (expenses || []).filter(e => e.id === `exp_tally_${id}` || e.id === `exp-tally-${id}` || (e.adjustments && e.adjustments.some((adj: any) => adj.advanceId === id)));
    for (const exp of linkedExpenses) {
      if (db && ownerBranchId) {
        try { await deleteDoc(doc(db, 'users', ownerBranchId, 'expenses', exp.id)); } catch (_) {}
      }
      await purgeLinkedAccountingAndBrsEntries({ targetId: exp.id, targetType: 'expense', branchId: ownerBranchId, db });
    }

    // Decrement utilizedAmount from budgetHead if applicable
    if (advance && advance.budgetHeadId && db && ownerBranchId) {
      try {
        const bhRef = doc(db, 'users', ownerBranchId, 'parties', advance.budgetHeadId);
        const bhSnap = await getDoc(bhRef);
        if (bhSnap.exists()) {
          const curUtil = Number(bhSnap.data().utilizedAmount || 0);
          const advAmt = Number(advance.approvedAmount || advance.amount || 0);
          await updateDoc(bhRef, { utilizedAmount: Math.max(0, curUtil - advAmt) });
        }
      } catch (_) {}
    }

    // Cascade purge across DayBook, Unified Transactions, JVs, Server Journals, BRS
    await purgeLinkedAccountingAndBrsEntries({ targetId: id, targetType: 'advance', branchId: ownerBranchId, db });

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('sgpc:advances-updated', { detail: { advanceId: id } }));
      window.dispatchEvent(new CustomEvent('sgpc:daybook-updated'));
      window.dispatchEvent(new CustomEvent('sgpc:accounts-updated'));
    }
  }, [db, branchRootId, advances, expenses, user, currentUserProfile]);
  const updateAdvance = React.useCallback(async (id: string, uid: string, u: any) => {
    if (!db) return;
    const existingAdvance = (advances || []).find((item) => item.id === id);
    const ownerBranchId = existingAdvance?.branchId || uid || branchRootId;
    if (!ownerBranchId) return;
    if (u.status === 'Approved') {
      const approvalId = (existingAdvance as any)?.approvalRequestId ||
        (approvalRequests || []).find((request) => request.module === 'Advance' && request.referenceId === id)?.id;
      if (!approvalId) throw new Error('Advance has no registered approval request. Submit it through the institutional approval workflow first.');
      const isSalAdv = isSalaryAdvance(existingAdvance || u, parties);
      if (isSalAdv) {
        const auth = canApproveSalaryAdvance(user, currentUserProfile);
        if (!auth.allowed) {
          toast({
            variant: 'destructive',
            title: 'Authorization Required',
            description: auth.reason || `Salary advances can only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`,
          });
          throw new Error(auth.reason || `Salary advances can only be approved by Central Admin (${IADESGPC_ADMIN_EMAIL}).`);
        }
      }
      await processApprovalAction(approvalId, 'Approved');
      return;
    }
    await updateDoc(doc(db, 'users', ownerBranchId, 'advances', id), u);
  }, [db, branchRootId, advances, approvalRequests, parties, user, currentUserProfile, processApprovalAction, toast]);

  const addManualCredit = React.useCallback(async (cr: any[]) => { if (!user || !db || !branchRootId) return; const batch = writeBatch(db); for (const it of cr) { const id = uuidv4(); const h = parties?.find(p => p.id === it.budgetHeadId); const dt = new Date(it.date); const isF = dt >= FISCAL_2026_START; batch.set(doc(db, 'users', branchRootId, 'advances', id), { id, requestId: `manual_${Date.now()}`, partyId: user.uid, date: dt.toISOString(), budget: h?.name || it.description || 'Manual Credit', description: it.description || 'Opening Balance / Credit', budgetHeadId: it.budgetHeadId, amount: it.amount, approvedAmount: it.amount, adjustedAmount: 0, status: 'Approved', userId: user.uid, branchId: branchRootId, bankAccountId: it.bankAccountId, type: 'manual_credit' }); if (h && isF) batch.update(doc(db, 'users', branchRootId, 'parties', h.id), { preapprovedAmount: (h.preapprovedAmount || 0) + it.amount }); } await batch.commit(); }, [user, db, branchRootId, parties, FISCAL_2026_START]);
  const addOpeningBalanceCredit = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'advances', id), { id, requestId: `open_${Date.now()}`, partyId: user.uid, date: new Date(d.date).toISOString(), budget: 'Opening Balance', description: 'Bank Opening Balance', amount: d.amount, approvedAmount: d.amount, adjustedAmount: 0, status: 'Approved', userId: user.uid, branchId: branchRootId, bankAccountId: d.bankAccountId, type: 'manual_credit' }); } }, [user, db, branchRootId]);
  const deleteManualCredit = React.useCallback(async (id: string) => { if (!user || !db || !branchRootId) return; const adv = advances?.find(a => a.id === id); if (!adv) return; await runTransaction(db, async (t) => { const ref = doc(db, 'users', branchRootId, 'advances', id); if (adv.budgetHeadId) { const hRef = doc(db, 'users', branchRootId, 'parties', adv.budgetHeadId); const hDoc = await t.get(hRef); if (hDoc.exists()) t.update(hRef, { preapprovedAmount: Math.max(0, (hDoc.data().preapprovedAmount || 0) - adv.amount) }); } t.delete(ref); }); }, [user, db, branchRootId, advances]);
  const clearAllManualCredits = React.useCallback(async () => { if (!db || !branchRootId || !advances) return; const batch = writeBatch(db); advances.filter(a => a.type === 'manual_credit').forEach(a => batch.delete(doc(db, 'users', branchRootId, 'advances', a.id))); await batch.commit(); }, [db, branchRootId, advances]);
  const submitDraftsToSummary = React.useCallback(async (drafts: Advance[]) => {
    if (!user || !branchRootId) throw new Error('Institutional session is not ready.');
    const token = await user.getIdToken();
    for (const advance of drafts.filter((item) => item.status === 'Draft')) {
      const response = await fetch('/api/approval-requests/submit-advance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ advanceId: advance.id, branchId: advance.branchId || branchRootId }),
      });
      const result = await response.json();
      if (!response.ok || !result?.success) throw new Error(result?.error || `Could not submit advance ${advance.id} for approval.`);
    }
  }, [user, branchRootId]);

  const addExpense = React.useCallback(async (ed: any, p: Party | null) => { if (!user || !db || !branchRootId) return; await runTransaction(db, async (t) => { const eid = uuidv4(); const eRef = doc(db, 'users', branchRootId, 'expenses', eid); const isF = new Date(ed.date) >= FISCAL_2026_START; let bIds: string[] = []; if (ed.billIds) { for (const b of ed.billIds) { const bid = uuidv4(); t.set(doc(db, 'users', branchRootId, 'bills', bid), { id: bid, expenseId: eid, userId: user.uid, branchId: branchRootId, url: b.url || b.dataUrl, fileType: b.fileType, fileName: b.fileName || 'Expense evidence', uploadDate: new Date().toISOString(), uploadedBy: user.uid, status: b.status || 'Pending' }); bIds.push(bid); } } if (p && isF) t.update(doc(db, 'users', branchRootId, 'parties', p.id), { utilizedAmount: (p.utilizedAmount || 0) + ed.amount }); t.set(eRef, { ...ed, id: eid, userId: user.uid, branchId: branchRootId, billIds: bIds, adjustments: [], status: ['branch', 'branch_manager', 'user', 'staff'].includes(String(currentUserProfile?.role || currentUserRole || '').toLowerCase()) ? 'Draft' : 'Pending', createdBy: user.uid }); }); }, [user, db, branchRootId, FISCAL_2026_START, currentUserProfile, currentUserRole]);
  const updateExpense = React.useCallback(async (id: string, uid: string, updates: Partial<Expense>, options?: { requireUnlocked: boolean; branchId: string }) => {
    const owner = options?.branchId || branchRootId;
    if (!owner || !db) throw new Error('Branch session not initialized.');
    const ref = doc(db, 'users', owner, 'expenses', id);
    if (options?.requireUnlocked) {
      await runTransaction(db, async transaction => {
        const expense = await transaction.get(ref);
        if (expense.data()?.isLocked) throw new Error('This expense is locked.');
        transaction.update(ref, updates);
      });
    } else {
      await updateDoc(ref, updates);
    }
  }, [db, branchRootId]);
  const updateExpenseStatus = React.useCallback(async (id: string, uid: string, s: Expense['status'], remarks?: string) => {
    if (!db || !user) return;
    const expense = (expenses || []).find((item) => item.id === id);
    const ownerBranchId = expense?.branchId || uid || branchRootId;
    if (!ownerBranchId) return;
    const expenseRef = doc(db, 'users', ownerBranchId, 'expenses', id);
    const existing = await getDoc(expenseRef);
    const previousStatus = existing.exists() ? String(existing.data()?.status || '') : '';
    await updateDoc(expenseRef, {
      status: s,
      approvalHistory: arrayUnion({
        fromStatus: previousStatus,
        toStatus: s,
        actorUid: user.uid,
        actorRole: String(currentUserProfile?.role || currentUserRole || 'user').toLowerCase(),
        actorName: currentUserProfile?.name || user.displayName || user.email || 'Authorized user',
        remarks: String(remarks || '').slice(0, 500),
        createdAt: new Date().toISOString(),
      }),
    });
  }, [db, branchRootId, expenses, user, currentUserProfile, currentUserRole]);
  const deleteExpense = React.useCallback(async (id: string, uid?: string) => { 
    if (!db) return;
    const expense = (expenses || []).find(e => e.id === id);
    const ownerId = expense?.branchId || expense?.userId || uid || branchRootId;
    if (ownerId) await deleteDoc(doc(db, 'users', ownerId, 'expenses', id)); 
    await purgeLinkedAccountingAndBrsEntries({ targetId: id, targetType: 'expense', branchId: ownerId, db });
  }, [db, branchRootId, expenses]);

  const deleteAllExpenses = React.useCallback(async (includeLocked: boolean = false) => {
    if (!db) return;
    const targets = (expenses || []).filter(e => includeLocked || !e.isLocked);
    if (targets.length === 0) return;
    for (let i = 0; i < targets.length; i += 400) {
      const chunk = targets.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(e => {
        const ownerId = e.branchId || e.userId || branchRootId;
        if (ownerId) {
          batch.delete(doc(db, 'users', ownerId, 'expenses', e.id));
        }
      });
      await batch.commit();
      for (const e of chunk) {
        const ownerId = e.branchId || e.userId || branchRootId;
        await purgeLinkedAccountingAndBrsEntries({ targetId: e.id, targetType: 'expense', branchId: ownerId, db });
      }
    }
  }, [db, branchRootId, expenses]);

  const lockAllExpenses = React.useCallback(async () => {
    if (!db) return;
    const targets = expenses || [];
    if (targets.length === 0) return;
    for (let i = 0; i < targets.length; i += 400) {
      const chunk = targets.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(e => {
        const ownerId = e.branchId || e.userId || branchRootId;
        if (ownerId) {
          batch.update(doc(db, 'users', ownerId, 'expenses', e.id), { isLocked: true });
        }
      });
      await batch.commit();
    }
  }, [db, branchRootId, expenses]);

  const unlockAllExpenses = React.useCallback(async () => {
    if (!db) return;
    const targets = expenses || [];
    if (targets.length === 0) return;
    for (let i = 0; i < targets.length; i += 400) {
      const chunk = targets.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(e => {
        const ownerId = e.branchId || e.userId || branchRootId;
        if (ownerId) {
          batch.update(doc(db, 'users', ownerId, 'expenses', e.id), { isLocked: false });
        }
      });
      await batch.commit();
    }
  }, [db, branchRootId, expenses]);

  const toggleLockExpense = React.useCallback(async (id: string, isLocked: boolean) => {
    if (!db) return;
    const expense = (expenses || []).find(e => e.id === id);
    const ownerId = expense?.branchId || expense?.userId || branchRootId;
    if (ownerId) {
      await updateDoc(doc(db, 'users', ownerId, 'expenses', id), { isLocked });
    }
  }, [db, branchRootId, expenses]);

  const attachBillToExpense = React.useCallback(async (params: {
    expenseId: string;
    billNumber?: string;
    billDate?: string;
    vendorName?: string;
    totalAmount?: number;
    url: string;
    fileType: string;
    fileName?: string;
    storeReceipt?: any;
    supportingDocuments?: any[];
  }): Promise<string> => {
    if (!branchRootId || !db || !user) throw new Error('Branch session not initialized.');
    const billId = uuidv4();
    const timestamp = new Date().toISOString();
    const actorRole = String(currentUserProfile?.role || currentUserRole || 'user').toLowerCase();
    const actorName = currentUserProfile?.name || user.displayName || user.email || 'Authorized Officer';

    const auditHistory = [
      {
        id: uuidv4(),
        action: 'UPLOADED' as const,
        actorUid: user.uid,
        actorRole,
        actorName,
        remarks: 'Bill invoice attached to expense dossier',
        timestamp,
      }
    ];

    const storeReceipts = params.storeReceipt ? [params.storeReceipt] : [];
    const storeReceiptStatus = storeReceipts.length > 0 ? ('fully_received' as const) : ('not_received' as const);

    const billPayload: any = {
      id: billId,
      expenseId: params.expenseId,
      userId: user.uid,
      branchId: branchRootId,
      url: params.url,
      fileType: params.fileType,
      fileName: params.fileName || 'Invoice',
      uploadDate: timestamp,
      uploadedBy: user.uid,
      uploadedByName: actorName,
      status: 'Pending',
      billNumber: params.billNumber || '',
      billDate: params.billDate || timestamp.split('T')[0],
      vendorName: params.vendorName || '',
      totalAmount: Number(params.totalAmount || 0),
      storeReceiptStatus,
      storeReceipts,
      supportingDocuments: params.supportingDocuments || [],
      auditHistory,
    };

    const cleanBill = sanitizeUpdate(billPayload);
    await setDoc(doc(db, 'users', branchRootId, 'bills', billId), cleanBill);

    // Link bill ID into the Expense document
    const expenseRef = doc(db, 'users', branchRootId, 'expenses', params.expenseId);
    await updateDoc(expenseRef, {
      billIds: arrayUnion(billId),
      billProofUrl: params.url,
      billNo: params.billNumber || undefined,
    });

    return billId;
  }, [branchRootId, db, user, currentUserProfile, currentUserRole, sanitizeUpdate]);

  const updateBillSupportingDocuments = React.useCallback(async (billId: string, supportingDoc: any, remarks?: string) => {
    if (!branchRootId || !db || !user) return;
    const billRef = doc(db, 'users', branchRootId, 'bills', billId);
    const timestamp = new Date().toISOString();
    const actorRole = String(currentUserProfile?.role || currentUserRole || 'user').toLowerCase();
    const actorName = currentUserProfile?.name || user.displayName || user.email || 'Authorized Officer';

    await updateDoc(billRef, {
      supportingDocuments: arrayUnion(supportingDoc),
      auditHistory: arrayUnion({
        id: uuidv4(),
        action: 'DOCUMENT_ADDED',
        actorUid: user.uid,
        actorRole,
        actorName,
        remarks: remarks || `Attached supporting document: ${supportingDoc.label || supportingDoc.type}`,
        timestamp,
      })
    });
  }, [branchRootId, db, user, currentUserProfile, currentUserRole]);

  const addStoreReceiptToBill = React.useCallback(async (billId: string, storeReceipt: any) => {
    if (!branchRootId || !db || !user) return;
    const billRef = doc(db, 'users', branchRootId, 'bills', billId);
    const timestamp = new Date().toISOString();
    const actorRole = String(currentUserProfile?.role || currentUserRole || 'user').toLowerCase();
    const actorName = currentUserProfile?.name || user.displayName || user.email || 'Authorized Officer';

    await updateDoc(billRef, {
      storeReceipts: arrayUnion(storeReceipt),
      storeReceiptStatus: 'fully_received',
      auditHistory: arrayUnion({
        id: uuidv4(),
        action: 'STORE_RECEIPT_ADDED',
        actorUid: user.uid,
        actorRole,
        actorName,
        remarks: `Recorded Store GRN ${storeReceipt.grnNumber}`,
        timestamp,
      })
    });
  }, [branchRootId, db, user, currentUserProfile, currentUserRole]);
  const clearAllUtilizedAmounts = React.useCallback(async () => { if (db && branchRootId && parties) { const batch = writeBatch(db); parties.forEach(p => batch.update(doc(db, 'users', branchRootId, 'parties', p.id), { utilizedAmount: 0 })); await batch.commit(); } }, [db, branchRootId, parties]);

  const addBankDetail = React.useCallback(async (d: any): Promise<string> => {
    if (!user || !db || !branchRootId) throw new Error('Bank account could not be created: branch session unavailable.');
    const id = uuidv4();
    const bankPayload = { ...d, id, userId: user.uid, branchId: branchRootId };
    await setDoc(doc(db, 'users', branchRootId, 'bank_details', id), bankPayload);
    try {
      syncBankAccountToMaster(bankPayload, user.displayName || 'Finance Officer');
      refreshAccounts();
    } catch (e) { console.warn('Bank master sync notice:', e); }
    return id;
  }, [user, db, branchRootId, refreshAccounts]);
  const updateBankDetail = React.useCallback(async (id: string, d: any) => {
    if (db && branchRootId) {
      await updateDoc(doc(db, 'users', branchRootId, 'bank_details', id), d);
      try {
        syncBankAccountToMaster({ ...d, id, branchId: branchRootId }, user?.displayName || 'Finance Officer');
        refreshAccounts();
      } catch (e) { console.warn('Bank master sync notice:', e); }
    }
  }, [db, branchRootId, refreshAccounts, user]);
  const deleteBankDetail = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'bank_details', id)); }, [db, branchRootId]);

  const addEmployeesBatch = React.useCallback(async (es: any[]) => {
    if (!branchRootId) throw new Error('Branch context is required to register staff.');
    const branchObj = branches?.find(b => b.id === branchRootId || b.branchId === branchRootId);
    const branchPrefix = extractBranchPrefix(branchRootId, branchObj);
    const usedCodes = new Set<string>((employees || []).map(employee => String(employee.signupCode || '').trim().toUpperCase()).filter(Boolean));

    const preparedEmployees = es.map(e => {
      const id = e.id || uuidv4();
      let signupCode = typeof e.signupCode === 'string' ? e.signupCode.trim().toUpperCase() : '';
      if (!signupCode || usedCodes.has(signupCode)) {
        signupCode = getNextSignupCodeForBranch(branchPrefix, employees || [], usedCodes);
      }
      usedCodes.add(signupCode.toUpperCase());
      const canonicalCode = signupCode.toUpperCase();
      const staffCode = e.staffId || e.employeeId || canonicalCode;
      return {
        ...sanitizeUpdate(e),
        id,
        branchId: branchRootId,
        staffId: staffCode,
        employeeId: staffCode,
        signupCode: canonicalCode,
        signupStatus: e.userId ? 'Registered' : 'Not Registered',
      };
    });

    let clientSucceeded = false;
    let clientError: any = null;

    if (db) {
      try {
        const batch = writeBatch(db);
        preparedEmployees.forEach(emp => {
          batch.set(doc(db, 'employees', emp.id), emp);
        });
        await batch.commit();
        clientSucceeded = true;
      } catch (err: any) {
        clientError = err;
        console.warn('[addEmployeesBatch] Client Firestore batch failed, attempting resilient server fallback API...', err);
      }
    }

    if (!clientSucceeded) {
      try {
        const idToken = user && typeof (user as any).getIdToken === 'function' ? await (user as any).getIdToken().catch(() => null) : null;
        const res = await fetch('/api/staff/save', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { 'Authorization': `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify({ employees: preparedEmployees, branchId: branchRootId }),
        });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || clientError?.message || 'Failed to enroll staff on server.');
        }
      } catch (fallbackErr: any) {
        throw new Error(fallbackErr.message || clientError?.message || 'Failed to save staff records.');
      }
    }
  }, [db, branchRootId, branches, employees, user, sanitizeUpdate]);
  const lockAllEmployees = React.useCallback(async () => { if (db && employees) { const batch = writeBatch(db); employees.forEach(e => batch.update(doc(db, 'employees', e.id), { isLocked: true })); await batch.commit(); } }, [db, employees]);
  const unlockAllEmployees = React.useCallback(async () => { if (db && employees) { const batch = writeBatch(db); employees.forEach(e => batch.update(doc(db, 'employees', e.id), { isLocked: false })); await batch.commit(); } }, [db, employees]);
  const deleteSalary = React.useCallback(async (id: string) => { 
    const salary = (salaries || []).find(s => s.id === id);
    const branchId = salary?.branchId || branchRootId;
    if (db) await deleteDoc(doc(db, 'salaries', id)); 
    await purgeLinkedAccountingAndBrsEntries({ targetId: id, targetType: 'salary', branchId, db });
  }, [db, salaries, branchRootId]);
  const syncApprovedSalaryAccrual = React.useCallback(async (salaryIds: string[]) => {
    if (!user || !salaryIds.length) return;
    try {
      const token = await user.getIdToken(true);
      const response = await fetch('/api/accounting/payroll-accrual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ salaryIds }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Payroll accrual sync failed.');
      const awaiting = Number(result.awaitingMapping || 0);
      if (awaiting > 0) {
        console.warn(`[Payroll accounting] ${awaiting} approved salary record(s) are awaiting explicit account mappings.`);
      }
    } catch (error) {
      // Salary approval is an HR workflow and must not be rolled back by a
      // temporary accounting sync outage. The deterministic API is safe to retry.
      console.error('[Payroll accounting] Could not sync approved salary accruals:', error);
    }
  }, [user]);

  const approveSalaryRecord = React.useCallback(async (id: string, updates?: any) => {
    if (!db) return false;
    const salaryRef = doc(db, 'salaries', id);

    return runTransaction(db, async transaction => {
      const salarySnapshot = await transaction.get(salaryRef);
      if (!salarySnapshot.exists()) throw new Error('Salary record not found. Refresh and try again.');
      const salary = { ...salarySnapshot.data(), id: salarySnapshot.id } as Salary;
      if (salary.status === 'approved') return false;

      const employeeRef = doc(db, 'employees', salary.employeeId);
      const employeeSnapshot = await transaction.get(employeeRef);
      const now = new Date().toISOString();
      const salaryUpdates: Record<string, any> = {
        ...(updates || {}),
        status: 'approved',
        approvedAt: now,
        approvedBy: user?.uid || currentUserProfile?.uid || 'system',
      };
      const employeeUpdates: Record<string, any> = {};

      if (employeeSnapshot.exists()) {
        const employee = employeeSnapshot.data() as Employee;
        const clTaken = Number(salary.cl) || 0;
        const mlTaken = Number(salary.ml) || 0;
        if (clTaken > 0 || mlTaken > 0) {
          const newUsedCL = (Number(employee.usedCL) || 0) + clTaken;
          const newUsedML = (Number(employee.usedML) || 0) + mlTaken;
          const totalAllowedCL = (employee.allowedCL ?? 12) + (employee.carriedForwardLeaves ?? 0);
          const totalAllowedML = employee.allowedML ?? 10;
          Object.assign(employeeUpdates, {
            usedCL: newUsedCL,
            usedML: newUsedML,
            remainingCL: Math.max(0, totalAllowedCL - newUsedCL),
            remainingML: Math.max(0, totalAllowedML - newUsedML),
          });
        }

        const adjustment = salary.salaryAdjustment;
        const changeAmount = Number(adjustment?.amount) || 0;
        const changePercentage = Number(adjustment?.percentage) || 0;
        if (adjustment && (changeAmount !== 0 || changePercentage !== 0)) {
          const effectiveDate = new Date(salary.year, salary.month - 1, 1).toISOString();
          const remarks = `Automated from Salary Hub (${salary.month}/${salary.year})`;
          const increments = employee.increments || [];
          const legacyIncrementAlreadyRecorded = increments.some(increment =>
            increment.remarks === remarks && increment.effectiveDate === effectiveDate
          );

          if (!salary.salaryIncrementAppliedAt && !legacyIncrementAlreadyRecorded) {
            const previousAmount = Number(employee.amount) || Number(salary.baseAmount) || 0;
            const direction = adjustment.type === 'decrease' ? -1 : 1;
            const calculatedNewAmount = previousAmount + direction * (
              changeAmount + previousAmount * changePercentage / 100
            );
            const savedNewAmount = salary.salaryAdjustmentNewBaseAmount;
            const newAmount = savedNewAmount != null && Number.isFinite(Number(savedNewAmount))
              ? Number(savedNewAmount)
              : Math.round(calculatedNewAmount);
            const incrementId = `salary-${salary.id}`;
            const benefitsTotal = (employee.extraBenefits || []).reduce(
              (sum, benefit) => sum + (Number(benefit.amount) || 0),
              0
            );
            const appliedIncrement: Increment = {
              id: incrementId,
              date: now,
              previousAmount,
              newAmount,
              type: adjustment.type,
              changeType: changeAmount > 0 ? 'fixed' : 'percentage',
              changeValue: changeAmount > 0 ? changeAmount : changePercentage,
              effectiveDate,
              remarks,
              extraBenefits: employee.extraBenefits || [],
              extraBenefitsTotal: benefitsTotal,
              newGrossAmount: newAmount + benefitsTotal,
            };
            employeeUpdates.amount = newAmount;
            employeeUpdates.increments = [...increments, appliedIncrement];
          }

          salaryUpdates.salaryIncrementAppliedAt = now;
        }
      }

      transaction.update(salaryRef, salaryUpdates);
      if (Object.keys(employeeUpdates).length > 0) transaction.update(employeeRef, employeeUpdates);
      return true;
    });
  }, [db, user, currentUserProfile]);

  const updateSalaryStatus = React.useCallback(async (id: string, s: any, u?: any) => {
    if (!db) return;
    if (s === 'approved') {
      const salary = (salaries || []).find((item) => item.id === id);
      const approvalId = (salary as any)?.approvalRequestId || (approvalRequests || []).find((item) => item.module === 'Salary' && item.referenceId === id)?.id;
      if (!approvalId) throw new Error('Salary has no registered approval request. Submit it through the institutional approval workflow first.');
      await processApprovalAction(approvalId, 'Approved', u?.remarks || u?.comments || '');
      return;
    }
    if (s === 'disbursed') {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'salaries', id), {
        ...u,
        status: 'disbursed',
        isDisbursed: true,
        disbursedAt: u?.disbursedAt || now,
        disbursedBy: u?.disbursedBy || user?.uid || currentUserProfile?.uid || 'payroll_disbursement',
      });
      return;
    }
    await updateDoc(doc(db, 'salaries', id), { ...u, status: s });
  }, [db, salaries, approvalRequests, processApprovalAction, user, currentUserProfile]);
  const lockSalary = React.useCallback(async (id: string, locked = true) => {
    const role = String(currentUserRole || currentUserProfile?.role || '').trim().toLowerCase();
    if (!['admin', 'auditor', 'internal_auditor'].includes(role)) {
      throw new Error('Only an authorized Admin or Auditor can lock or unlock salary records.');
    }
    if (!db) throw new Error('Salary locking requires a live database connection.');
    await updateDoc(doc(db, 'salaries', id), { isLocked: locked });
  }, [db, currentUserRole, currentUserProfile?.role]);
  const approveAllSalaries = React.useCallback(async () => {
    if (!db || !salaries) return;
    const submitted = salaries.filter(s => s.status === 'submitted');
    for (const salary of submitted) await updateSalaryStatus(salary.id, 'approved');
  }, [db, salaries, updateSalaryStatus]);
  const submitAllDraftsForApproval = React.useCallback(async () => {
    if (db && salaries && user) {
      const targetBranch = branchRootId || currentUserProfile?.branchId || null;
      if (!targetBranch) throw new Error('Select an institution before submitting salary drafts.');
      const drafts = salaries.filter(s => s.status === 'draft' && (
        s.createdBy === user.uid ||
        s.branchId === targetBranch
      ));
      const token = await user.getIdToken();
      for (const salary of drafts) {
        const response = await fetch('/api/approval-requests/submit-salary', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ salaryId: salary.id }),
        });
        const result = await response.json();
        if (!response.ok || !result?.success) throw new Error(result?.error || `Could not register salary ${salary.id} for approval.`);
      }
    }
  }, [db, salaries, user, branchRootId, currentUserProfile]);

  const deleteAllApprovedSalariesForAllUsers = React.useCallback(async () => {
    if (db && salaries) {
      const targets = salaries.filter(s => s.status === 'approved' && !s.isLocked);
      const batch = writeBatch(db);
      targets.forEach(s => batch.delete(doc(db, 'salaries', s.id)));
      await batch.commit();

      for (const s of targets) {
        await purgeLinkedAccountingAndBrsEntries({ targetId: s.id, targetType: 'salary', branchId: s.branchId || branchRootId, db });
      }
    }
  }, [db, salaries, branchRootId]);

  const updateAllDraftsToReview = React.useCallback(async () => {
    if (db && salaries && user) {
      const batch = writeBatch(db);
      const targetBranch = branchRootId || currentUserProfile?.branchId || null;
      if (!targetBranch) throw new Error('Select an institution before submitting salary drafts.');
      salaries.filter(s => (s.status === 'draft' || s.status === 'review') && (
        s.createdBy === user.uid ||
        s.branchId === targetBranch
      )).forEach(s => batch.update(doc(db, 'salaries', s.id), { status: 'submitted' }));
      await batch.commit();
    }
  }, [db, salaries, user, branchRootId, currentUserProfile]);

  const deleteAllDraftSalaries = React.useCallback(async (uid: string) => {
    if (db && salaries) {
      const targets = salaries.filter(s => s.status === 'draft' && (
        s.createdBy === uid ||
        s.branchId === uid ||
        s.branchId === branchRootId
      ));
      const batch = writeBatch(db);
      targets.forEach(s => batch.delete(doc(db, 'salaries', s.id)));
      await batch.commit();

      for (const s of targets) {
        await purgeLinkedAccountingAndBrsEntries({ targetId: s.id, targetType: 'salary', branchId: s.branchId || branchRootId, db });
      }
    }
  }, [db, salaries, branchRootId]);

  const saveBiometricAttendance = React.useCallback(async (eid: string, m: number, y: number, cl: number, ml: number, lwp: number, b: number, branchIdOverride?: string) => {
    if (!user) throw new Error('Sign in again before saving attendance.');
    if (!db) throw new Error('Attendance storage is unavailable. Refresh the page and try again.');
    const targetBranch = branchIdOverride || branchRootId || selectedUserIdForAdmin || currentUserProfile?.branchId || (isBranch ? user.uid : null);
    if (!targetBranch) throw new Error('Select a branch before saving attendance records.');
    const existingSalary = salaries?.find(s => s.employeeId === eid && s.month === m && s.year === y && s.branchId === targetBranch);
    if (existingSalary && (existingSalary.status !== 'draft' || existingSalary.isLocked)) {
      throw new Error('This salary period is approved or locked. Use a controlled payroll adjustment instead of changing its attendance totals.');
    }
    const sid = existingSalary?.id || `attendance-${encodeURIComponent(targetBranch)}-${encodeURIComponent(eid)}-${y}-${m}`;
    if (![cl, ml, lwp, b].every(v => Number.isFinite(v) && v >= 0) || m < 1 || m > 12 || !Number.isInteger(m) || !Number.isInteger(y)) throw new Error('Invalid attendance totals or period.');
    const totalDays = new Date(y, m, 0).getDate();
    if (cl + ml + lwp + b > totalDays) throw new Error('Attendance deductions exceed the month length.');
    const employee = (employees || []).find(e => e.id === eid && e.branchId === targetBranch);
    if (!employee) throw new Error('Employee is not available in the selected branch.');
    const savedAt = new Date().toISOString();
    const data: any = {
      cl,
      ml,
      lwp,
      breakDays: b,
      attendanceSavedAt: savedAt,
      attendanceVerificationStatus: 'verified',
      attendanceLocked: true,
      attendanceVerifiedAt: savedAt,
      attendanceVerifiedBy: user.uid,
      calcInputFingerprint: null,
      status: 'draft',
      month: m,
      year: y,
      employeeId: eid,
      totalDays,
      baseAmount: Number(employee.amount) || 0,
      basicSalary: 0,
      grossSalary: 0,
      netSalary: 0,
      payableDays: 0,
      isLocked: false,
      payrollQueueRequested: true,
      payrollPreparedAt: null,
      createdBy: user.uid,
      branchId: targetBranch
    };
    await runTransaction(db, async tx => {
      const ref = doc(db, 'salaries', sid);
      const latest = await tx.get(ref);
      if (latest.exists() && (latest.data().branchId !== targetBranch || latest.data().employeeId !== eid || latest.data().status !== 'draft' || latest.data().isLocked)) throw new Error('Salary is protected or has changed. Refresh and retry.');
      tx.set(ref, { ...data, id: sid, createdBy: latest.exists() ? latest.data().createdBy || user.uid : user.uid }, { merge: true });
    });
  }, [user, db, branchRootId, selectedUserIdForAdmin, currentUserProfile?.branchId, isBranch, salaries, employees, salaryStructures]);

  const clearBiometricData = React.useCallback(async () => {
    if (!branchRootId) return;
    try {
      if (db) await deleteDoc(doc(db, 'biometricData', branchRootId));
    } catch (clientErr) {
      console.warn('Client clearBiometricData warning, falling back to server action:', clientErr);
      if (!user) throw new Error('Sign in again before clearing biometric data.');
      await clearBiometricDataAction(branchRootId, await user.getIdToken());
    }
  }, [db, branchRootId, user]);
  const updateHolidays = React.useCallback(async (arg: string[] | { holidays: string[]; holidayItems?: HolidayItem[] }) => {
    if (!db || !branchRootId) return;
    let holidaysList: string[] = [];
    let itemsList: HolidayItem[] = [];
    if (Array.isArray(arg)) {
      holidaysList = arg;
      const existingItems = holidays?.holidayItems || [];
      itemsList = existingItems.filter(item => holidaysList.includes(item.date));
      holidaysList.forEach(date => {
        if (!itemsList.some(item => item.date === date)) {
          itemsList.push({
            id: `hol-${date}`,
            date,
            name: 'Institutional Holiday',
            category: 'institutional',
          });
        }
      });
    } else {
      holidaysList = arg.holidays;
      itemsList = arg.holidayItems || [];
    }
    await setDoc(doc(db, 'holidays', branchRootId), {
      holidays: holidaysList,
      holidayItems: itemsList,
      branchId: branchRootId,
      userId: user?.uid
    });
  }, [db, branchRootId, user, holidays]);

  const addSalaryStructure = React.useCallback(async (d: Omit<SalaryStructure, 'id' | 'branchId'>) => {
    if (!user || !db || !branchRootId) {
      throw new Error('Salary structures require an authenticated user and active branch.');
    }

    const id = uuidv4();
    await setDoc(doc(db, 'salary_structures', id), {
      ...sanitizeUpdate(d),
      id,
      branchId: branchRootId,
      userId: user.uid,
      revision: 1,
    });
  }, [user, db, branchRootId, sanitizeUpdate]);
  const updateSalaryStructure = React.useCallback(async (
    id: string,
    d: Partial<Omit<SalaryStructure, 'id' | 'userId' | 'branchId'>>,
    expectedRevision?: number
  ) => {
    if (!db) {
      throw new Error('Firestore is unavailable; the salary structure was not updated.');
    }

    const structureRef = doc(db, 'salary_structures', id);
    await runTransaction(db, async (transaction) => {
      const snapshot = await transaction.get(structureRef);
      if (!snapshot.exists()) {
        throw new Error('Salary structure no longer exists.');
      }

      const data = snapshot.data();
      const currentRevision = data.revision === undefined ? 0 : data.revision;
      if (typeof currentRevision !== 'number' || !Number.isSafeInteger(currentRevision) || currentRevision < 0) {
        throw new Error('Salary structure revision is invalid; contact an administrator.');
      }
      if (expectedRevision !== undefined && currentRevision !== expectedRevision) {
        throw new Error('This salary structure changed since it was opened. Reload it and reapply your changes.');
      }

      transaction.update(structureRef, {
        ...sanitizeUpdate(d),
        revision: currentRevision + 1,
      });
    });
  }, [db, sanitizeUpdate]);
  const deleteSalaryStructure = React.useCallback(async (id: string) => {
    if (!db) {
      throw new Error('Firestore is unavailable; the salary structure was not deleted.');
    }
    await deleteDoc(doc(db, 'salary_structures', id));
  }, [db]);
  const lockAllSalaryStructures = React.useCallback(async () => {
    if (!db || !salaryStructures) {
      throw new Error('Salary structures are unavailable; lock status was not changed.');
    }
    const batch = writeBatch(db);
    salaryStructures.forEach(s => batch.update(doc(db, 'salary_structures', s.id), {
      isLocked: true,
      revision: (s.revision ?? 0) + 1,
    }));
    await batch.commit();
  }, [db, salaryStructures]);
  const unlockAllSalaryStructures = React.useCallback(async () => {
    if (!db || !salaryStructures) {
      throw new Error('Salary structures are unavailable; lock status was not changed.');
    }
    const batch = writeBatch(db);
    salaryStructures.forEach(s => batch.update(doc(db, 'salary_structures', s.id), {
      isLocked: false,
      revision: (s.revision ?? 0) + 1,
    }));
    await batch.commit();
  }, [db, salaryStructures]);
  const applyStructureToEmployees = React.useCallback(async (sid: string | null, eids: string[], effectiveDate?: string, endDate?: string, advanced = false) => {
    if (db) {
      const batch = writeBatch(db);
      const effDate = effectiveDate || new Date().toISOString().split('T')[0];
      eids.forEach(id => {
        const employee = (employees || []).find(item => item.id === id);
        const existingAssignments = employee?.salaryStructureAssignments || [];
        const updates: Record<string, any> = sid && advanced
          ? {
            salaryStructureAssignments: [
              ...existingAssignments.filter(item => item.fromDate !== effDate),
              { id: uuidv4(), salaryStructureId: sid, fromDate: effDate, ...(endDate ? { toDate: endDate } : {}) },
            ],
          }
          : {
            salaryStructureId: sid,
            salaryStructureEffectiveDate: sid ? effDate : null,
          };
        batch.update(doc(db, 'employees', id), updates);
      });
      await batch.commit();
    }
  }, [db, employees]);

  const addEmployeeGroup = React.useCallback(async (n: string, sr?: number, cs?: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'employee_groups', id), { id, name: n, srNo: sr, calculationSource: cs, userId: user.uid, branchId: branchRootId }); } }, [user, db, branchRootId]);
  const updateEmployeeGroup = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'employee_groups', id), u); }, [db]);
  const deleteEmployeeGroup = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'employee_groups', id)); }, [db]);
  const lockAllEmployeeGroups = React.useCallback(async () => { if (db && employeeGroups) { const batch = writeBatch(db); employeeGroups.forEach(g => batch.update(doc(db, 'employee_groups', g.id), { isLocked: true })); await batch.commit(); } }, [db, employeeGroups]);
  const unlockAllEmployeeGroups = React.useCallback(async () => { if (db && employeeGroups) { const batch = writeBatch(db); employeeGroups.forEach(g => batch.update(doc(db, 'employee_groups', g.id), { isLocked: false })); await batch.commit(); } }, [db, employeeGroups]);
  const applyGroupToEmployees = React.useCallback(async (gid: string | null, eids: string[]) => {
    if (db) {
      const batch = writeBatch(db);
      const groupToApply = gid ? employeeGroups?.find(g => g.id === gid) : null;
      eids.forEach(id => {
        const emp = employees?.find(e => e.id === id);
        if (emp && !emp.isLocked) {
          const updates: any = { groupId: gid };
          if (groupToApply?.calculationSource) {
            updates.calculationSource = groupToApply.calculationSource;
          }
          batch.update(doc(db, 'employees', id), updates);
        }
      });
      await batch.commit();
    }
  }, [db, employees, employeeGroups]);

  const addShift = React.useCallback(async (n: string, t: string) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'shifts', id), { id, name: n, timing: t, userId: user.uid, branchId: branchRootId }); } }, [user, db, branchRootId]);
  const updateShift = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'shifts', id), u); }, [db]);
  const deleteShift = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'shifts', id)); }, [db]);
  const lockAllShifts = React.useCallback(async () => { if (db && shifts) { const batch = writeBatch(db); shifts.forEach(s => batch.update(doc(db, 'shifts', s.id), { isLocked: true })); await batch.commit(); } }, [db, shifts]);
  const unlockAllShifts = React.useCallback(async () => { if (db && shifts) { const batch = writeBatch(db); shifts.forEach(s => batch.update(doc(db, 'shifts', s.id), { isLocked: false })); await batch.commit(); } }, [db, shifts]);
  const applyShiftToEmployees = React.useCallback(async (sid: string | null, eids: string[]) => { if (db) { const batch = writeBatch(db); eids.forEach(id => batch.update(doc(db, 'employees', id), { shiftId: sid })); await batch.commit(); } }, [db]);

  const addTeamMember = React.useCallback(async (d: any) => { if (user && db && branchRootId) await setDoc(doc(db, 'users', branchRootId, 'team_members', d.id), { ...d, createdBy: user.uid, branchId: d.branchId || branchRootId }); }, [user, db, branchRootId]);
  const updateTeamMember = React.useCallback(async (id: string, u: any) => {
    if (!user || !db || !branchRootId) throw new Error('The branch database context is unavailable.');
    await updateDoc(doc(db, 'users', branchRootId, 'team_members', id), sanitizeUpdate(u));
  }, [user, db, branchRootId, sanitizeUpdate]);
  const deleteTeamMember = React.useCallback(async (id: string, email?: string) => {
    if (user) {
      const targetUser = allUsers?.find(u => u.uid === id) || teamMembers?.find(tm => tm.id === id);
      const targetEmail = email || targetUser?.email;
      const accessToken = await user.getIdToken();
      let apiSucceeded = false;
      try {
        const response = await fetch('/api/auth/delete-user', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({ userId: id, email: targetEmail }),
        });
        const contentType = response.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const result = await response.json();
          if (response.ok && result?.success) {
            apiSucceeded = true;
          }
        }
      } catch (apiErr) {
        console.warn('[deleteTeamMember] Server auth endpoint call failed, falling back to direct database removal:', apiErr);
      }

      // Ensure local/branch Firestore documents are always removed in real time
      if (db) {
        try {
          await deleteDoc(doc(db, 'users', id));
        } catch (_) { }
        if (branchRootId) {
          try {
            await deleteDoc(doc(db, 'users', branchRootId, 'team_members', id));
          } catch (_) { }
        }
        // Also ensure linked employee in employees collection has userId cleared and signup code invalidated
        try {
          const matchingEmp = (employees || []).find((e) => e.userId === id);
          if (matchingEmp) {
            await updateDoc(doc(db, 'employees', matchingEmp.id), {
              userId: null,
              userEmail: null,
              hasUserAccount: false,
              signupCodeConsumed: true,
              signupStatus: 'Not Registered',
              signupCode: '',
            });
          }
        } catch (_) { }
      }
      return;
    }
    throw new Error('Sign in before deleting a staff account.');
  }, [user, allUsers, teamMembers, employees, db, branchRootId]);

  const cleanupOrphanedAuthUsers = React.useCallback(async () => {
    try {
      const accessToken = await user?.getIdToken();
      const res = await fetch('/api/auth/delete-user', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ action: 'cleanup_orphans' }),
      });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        return await res.json();
      }
      const text = await res.text();
      return { success: false, error: text.slice(0, 100) || 'Non-JSON server response' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to connect to auth cleanup backend' };
    }
  }, [user]);

  const bulkUpdate2FA = React.useCallback(async (enabled: boolean, userIds: string[]) => {
    if (!db) return { success: false, count: 0, error: 'Database not initialized' };
    if (userIds.length === 0) return { success: true, count: 0 };
    try {
      const batchList: Promise<any>[] = [];
      let currentBatch = writeBatch(db);
      let opCount = 0;
      let totalUpdated = 0;

      userIds.forEach((userId) => {
        currentBatch.set(
          doc(db, 'users', userId),
          {
            twoFactorEnabled: enabled,
            twoFactorMethod: enabled ? 'gmail_otp' : null,
            twoFactorUpdatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
        opCount++;
        totalUpdated++;

        if (opCount === 450) {
          batchList.push(currentBatch.commit());
          currentBatch = writeBatch(db);
          opCount = 0;
        }
      });

      if (opCount > 0) {
        batchList.push(currentBatch.commit());
      }

      await Promise.all(batchList);

      return { success: true, count: totalUpdated };
    } catch (err: any) {
      console.error('[Bulk 2FA Error]:', err);
      return { success: false, count: 0, error: err?.message || 'Failed to bulk update 2FA' };
    }
  }, [db]);

  const addRole = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'roles', id), { ...d, id, userId: user.uid, branchId: branchRootId, permissions: [] }); } }, [user, db, branchRootId]);
  const updateRole = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'roles', id), u); }, [db]);
  const deleteRole = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'roles', id)); }, [db]);
  const seedDefaultRoles = React.useCallback(async () => { if (!user || !db || !branchRootId) return; const batch = writeBatch(db); const defs = [{ name: 'Principal', description: 'Institutional Head' }, { name: 'P.R.T.', description: 'Primary Religious Teacher' }, { name: 'K.G.T.', description: 'Kindergarten Teacher' }, { name: 'General Teacher', description: 'Academic Staff' }, { name: 'Nanny', description: 'Caregiving Staff' }, { name: 'Sweeper', description: 'Maintenance Staff' }, { name: 'Driver', description: 'Logistics Staff' }, { name: 'Music Teacher', description: 'Arts Staff' }]; defs.forEach(r => { const id = uuidv4(); batch.set(doc(db, 'roles', id), { id, name: r.name, description: r.description, userId: user.uid, branchId: branchRootId, permissions: [] }); }); await batch.commit(); }, [user, db, branchRootId]);

  const addContractType = React.useCallback(async (name: string, description?: string) => {
    if (user && db && branchRootId) {
      const id = uuidv4();
      await setDoc(doc(db, 'contract_types', id), {
        id,
        name: name.trim(),
        description: description?.trim() || '',
        userId: user.uid,
        branchId: branchRootId,
      });
    }
  }, [user, db, branchRootId]);

  const deleteContractType = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'contract_types', id));
  }, [db]);

  const addStockCategory = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'stock_categories', id), { ...d, id, userId: user.uid, branchId: branchRootId }); } }, [user, db, branchRootId]);
  const updateStockCategory = React.useCallback(async (id: string, u: any) => { if (db && branchRootId) await updateDoc(doc(db, 'users', branchRootId, 'stock_categories', id), u); }, [db, branchRootId]);
  const deleteStockCategory = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'stock_categories', id)); }, [db, branchRootId]);
  const addStockItem = React.useCallback(async (d: any) => {
    if (user && db && branchRootId) {
      const id = uuidv4();
      // Inventory quantities cannot be initialized arbitrarily without transaction data.
      await setDoc(doc(db, 'users', branchRootId, 'stock_items', id), { ...d, quantity: 0, id, userId: user.uid, branchId: branchRootId });
    }
  }, [user, db, branchRootId]);
  const updateStockItem = React.useCallback(async (id: string, u: any) => {
    if (db && branchRootId) {
      const { quantity: _ignoredQuantity, ...safeUpdates } = u || {};
      if (Object.keys(safeUpdates).length > 0) {
        await updateDoc(doc(db, 'users', branchRootId, 'stock_items', id), safeUpdates);
      }
    }
  }, [db, branchRootId]);
  const deleteStockItem = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'stock_items', id)); }, [db, branchRootId]);
  const addStockLedgerEntry = React.useCallback(async (item: any, ty: any, q: number, rem: string, ps?: any, transactionLink?: InventoryTransactionLink) => {
    if (!user || !db) return;
    const targetBranchId = item?.branchId || branchRootId;
    if (!targetBranchId) return;
    const verifiedLink = validateInventoryTransactionLink(transactionLink, {
      purchaseOrders,
      bills,
      expenses,
      studentReceipts,
    });
    const id = uuidv4();
    const bal = ty === 'in' ? Number(item.quantity || 0) + q : Number(item.quantity || 0) - q;
    const batch = writeBatch(db);
    const col = 'storeId' in item ? 'store_ledger' : 'stock_ledger';
    const itemCol = 'storeId' in item ? 'store_items' : 'stock_items';
    batch.set(doc(db, 'users', targetBranchId, col, id), {
      id,
      srNo: 1,
      itemId: item.id,
      date: new Date().toISOString(),
      type: ty,
      quantity: q,
      balance: bal,
      remarks: rem,
      userId: user.uid,
      branchId: targetBranchId,
      proofs: ps || [],
      sourceType: verifiedLink.sourceType,
      sourceId: verifiedLink.sourceId,
      sourceRef: verifiedLink.sourceRef,
    });
    batch.update(doc(db, 'users', targetBranchId, itemCol, item.id), { quantity: bal });
    await batch.commit();
  }, [user, db, branchRootId, purchaseOrders, bills, expenses, studentReceipts]);

  const addStore = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'stores', id), { ...d, id, userId: user.uid, branchId: branchRootId }); } }, [user, db, branchRootId]);
  const updateStore = React.useCallback(async (id: string, u: any) => { if (db && branchRootId) await updateDoc(doc(db, 'users', branchRootId, 'stores', id), u); }, [db, branchRootId]);
  const deleteStore = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'stores', id)); }, [db, branchRootId]);
  const addStoreItem = React.useCallback(async (d: any) => {
    if (user && db && branchRootId) {
      const id = uuidv4();
      // Store inventory quantities cannot be initialized arbitrarily without transaction data.
      await setDoc(doc(db, 'users', branchRootId, 'store_items', id), { ...d, quantity: 0, id, userId: user.uid, branchId: branchRootId });
    }
  }, [user, db, branchRootId]);
  const updateStoreItem = React.useCallback(async (id: string, u: any) => {
    if (db && branchRootId) {
      const { quantity: _ignoredQuantity, ...safeUpdates } = u || {};
      if (Object.keys(safeUpdates).length > 0) {
        await updateDoc(doc(db, 'users', branchRootId, 'store_items', id), safeUpdates);
      }
    }
  }, [db, branchRootId]);
  const deleteStoreItem = React.useCallback(async (id: string) => { 
    if (db && branchRootId) {
      const item = storeItems?.find(i => i.id === id);
      if (item && ((item as any).adminApproved || (item as any).isLocked || (item as any).approvalStatus === 'Approved')) {
        throw new Error('This store item has been approved by admin and is locked. Approved store data cannot be deleted.');
      }
      await deleteDoc(doc(db, 'users', branchRootId, 'store_items', id)); 
    }
  }, [db, branchRootId, storeItems]);
  const addStoreLedgerEntry = React.useCallback(async (item: any, ty: any, q: number, rem: string, ps?: any, transactionLink?: InventoryTransactionLink) => {
    if (!user || !db) return;
    const targetBranchId = item?.branchId || branchRootId;
    if (!targetBranchId) return;
    const verifiedLink = validateInventoryTransactionLink(transactionLink, {
      purchaseOrders,
      bills,
      expenses,
      studentReceipts,
    });
    const id = uuidv4();
    const bal = ty === 'in' ? Number(item.quantity || 0) + q : Number(item.quantity || 0) - q;
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', targetBranchId, 'store_ledger', id), {
      id,
      srNo: 1,
      itemId: item.id,
      date: new Date().toISOString(),
      type: ty,
      quantity: q,
      balance: bal,
      remarks: rem,
      userId: user.uid,
      branchId: targetBranchId,
      proofs: ps || [],
      sourceType: verifiedLink.sourceType,
      sourceId: verifiedLink.sourceId,
      sourceRef: verifiedLink.sourceRef,
    });
    batch.update(doc(db, 'users', targetBranchId, 'store_items', item.id), { quantity: bal });
    await batch.commit();
  }, [user, db, branchRootId, purchaseOrders, bills, expenses, studentReceipts]);
  const addPurchaseStoreLedgerEntries = React.useCallback(async (
    purchaseOrderId: string,
    entries: Array<{ itemId: string; quantity: number; remarks: string }>
  ) => {
    if (!user || !db || !branchRootId) throw new Error('Store inventory is unavailable. Sign in again and select the correct branch.');
    if (!entries.length) throw new Error('No inventory ledger entries were provided.');
    if (entries.some(entry => !entry.itemId || !Number.isFinite(entry.quantity) || entry.quantity <= 0)) {
      throw new Error('Every received item must map to a store inventory item and have a received quantity greater than zero.');
    }

    const aggregatedEntries = Array.from(entries.reduce((byItem, entry) => {
      const current = byItem.get(entry.itemId);
      byItem.set(entry.itemId, current
        ? { ...current, quantity: current.quantity + entry.quantity, remarks: `${current.remarks}; ${entry.remarks}` }
        : { ...entry });
      return byItem;
    }, new Map<string, { itemId: string; quantity: number; remarks: string }>()).values());
    const itemRefs = aggregatedEntries.map(entry => doc(db, 'users', branchRootId, 'store_items', entry.itemId));
    const ledgerRefs = aggregatedEntries.map(entry => doc(db, 'users', branchRootId, 'store_ledger', `purchase_${purchaseOrderId}_${entry.itemId}`));
    await runTransaction(db, async transaction => {
      const itemSnapshots = await Promise.all(itemRefs.map(ref => transaction.get(ref)));
      const ledgerSnapshots = await Promise.all(ledgerRefs.map(ref => transaction.get(ref)));
      itemSnapshots.forEach((snapshot, index) => {
        if (!snapshot.exists()) throw new Error(`Store item ${aggregatedEntries[index].itemId} no longer exists. Refresh and retry.`);
      });

      const timestamp = new Date().toISOString();
      aggregatedEntries.forEach((entry, index) => {
        if (ledgerSnapshots[index].exists()) return;
        const currentQuantity = Number(itemSnapshots[index].data()?.quantity);
        if (!Number.isFinite(currentQuantity)) throw new Error(`Store item ${entry.itemId} has an invalid inventory balance.`);
        const balance = currentQuantity + entry.quantity;
        transaction.set(ledgerRefs[index], {
          id: ledgerRefs[index].id,
          srNo: 1,
          itemId: entry.itemId,
          date: timestamp,
          type: 'in',
          quantity: entry.quantity,
          balance,
          remarks: entry.remarks,
          userId: user.uid,
          branchId: branchRootId,
          purchaseOrderId,
        });
        transaction.update(itemRefs[index], { quantity: balance });
      });
    });
  }, [user, db, branchRootId]);

  const addStationerySet = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'stationery_sets', id), { ...d, id, userId: user.uid, branchId: branchRootId }); } }, [user, db, branchRootId]);
  const deleteStationerySet = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'stationery_sets', id)); }, [db, branchRootId]);

  const addPurchaseOrder = React.useCallback(async (po: any, s: any, bid?: string) => {
    if (user && db && branchRootId) {
      const id = uuidv4();
      let physicalVerificationKey = '';

      // Check for uniqueness within branch scope and memory
      for (let attempt = 0; attempt < 10; attempt += 1) {
        let candidate = '';
        if (globalThis.crypto?.getRandomValues) {
          const random = new Uint32Array(1);
          globalThis.crypto.getRandomValues(random);
          candidate = String(10000000 + (random[0] % 90000000));
        } else {
          candidate = String(Math.floor(10000000 + Math.random() * 90000000));
        }

        const existsInMemory = (purchaseOrders || []).some((p: any) => p.physicalVerificationKey === candidate);
        if (existsInMemory) continue;

        try {
          const q = query(
            collection(db, 'purchase_orders'),
            where('branchId', '==', branchRootId),
            where('physicalVerificationKey', '==', candidate),
            limit(1)
          );
          const existing = await getDocs(q);
          if (existing.empty) {
            physicalVerificationKey = candidate;
            break;
          }
        } catch (queryErr) {
          console.warn('[PO physicalVerificationKey Firestore check fallback]:', queryErr);
          physicalVerificationKey = candidate;
          break;
        }
      }

      if (!physicalVerificationKey) {
        if (globalThis.crypto?.getRandomValues) {
          const random = new Uint32Array(1);
          globalThis.crypto.getRandomValues(random);
          physicalVerificationKey = String(10000000 + (random[0] % 90000000));
        } else {
          physicalVerificationKey = String(Math.floor(10000000 + Math.random() * 90000000));
        }
      }

      await setDoc(doc(db, 'purchase_orders', id), {
        ...po,
        id,
        status: s,
        budgetHeadId: bid || '',
        branchId: branchRootId,
        createdBy: user.uid,
        createdAt: new Date().toISOString(),
        physicalVerificationKey,
        physicalVerification: { status: 'Pending' },
        physicalVerificationHistory: [],
      });

      return { id, physicalVerificationKey };
    }
  }, [user, db, branchRootId, purchaseOrders]);
  const updatePurchaseOrder = React.useCallback(async (id: string, bid: string, u: any) => { if (db) await updateDoc(doc(db, 'purchase_orders', id), u); }, [db]);
  const deletePurchaseOrder = React.useCallback(async (id: string) => { 
    if (db) {
      const existing = purchaseOrders?.find(p => p.id === id);
      if (existing && (existing.status === 'Approved' || existing.status === 'Paid' || (existing as any).adminApproved || (existing as any).isLocked)) {
        throw new Error('This purchase order is locked following admin approval and cannot be deleted.');
      }
      await deleteDoc(doc(db, 'purchase_orders', id)); 
    }
    try { removeLinkedAccountingEntries(id); } catch (e) { console.warn('Sync daybook delete notice:', e); }
  }, [db, purchaseOrders]);

  const addPurchasePermission = React.useCallback(async (d: any) => {
    if (user && db && branchRootId) {
      const id = uuidv4();
      const approvalReqId = uuidv4();
      const batch = writeBatch(db);

      const permRef = doc(db, 'users', branchRootId, 'purchase_permissions', id);
      const permData = {
        ...d,
        id,
        userId: user.uid,
        branchId: branchRootId,
        utilizedAmount: 0,
        status: 'Pending',
        linkedApprovalRequestId: approvalReqId,
        requestedBy: user.uid,
        requestedByName: currentUserProfile?.displayName || user.email || 'Branch Requester',
        createdAt: new Date().toISOString()
      };
      batch.set(permRef, permData);

      // Create linked approval request in workflows collection
      const approvalRef = doc(db, 'approval_requests', approvalReqId);
      batch.set(approvalRef, {
        id: approvalReqId,
        approvalId: approvalReqId,
        canonicalWorkflow: true,
        workflowId: 'grant-purchase-permission-v1',
        workflowVersion: 1,
        version: 0,
        branchId: branchRootId,
        module: 'Grant',
        referenceId: id,
        sourceCollection: `users/${branchRootId}/purchase_permissions`,
        sourcePath: `users/${branchRootId}/purchase_permissions/${id}`,
        referenceTitle: `Grant Purchase Permission: ${d.purpose || 'Institutional Requisition'} (₹${Number(d.totalAmount || 0).toLocaleString('en-IN')})`,
        amount: Number(d.totalAmount || 0),
        requestedBy: user.uid,
        requestedByName: currentUserProfile?.displayName || user.email || 'Branch Requester',
        currentStepIndex: 0,
        approvalStage: 'principal',
        currentStage: 'principal',
        currentApproverRole: 'principal',
        requiredStages: ['principal', 'auditor'],
        approvalStatus: 'Pending Principal',
        status: 'Pending',
        grantId: d.grantId,
        history: [{
          stepIndex: 0,
          stepRole: 'Requester',
          action: 'Pending',
          actionBy: user.uid,
          actionByName: currentUserProfile?.displayName || user.email || 'Branch Requester',
          timestamp: new Date().toISOString(),
          comments: 'Grant purchase permission submitted for official sanction.'
        }],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      await batch.commit();
    }
  }, [user, db, branchRootId, currentUserProfile]);
  const updatePurchasePermission = React.useCallback(async (id: string, u: any) => { if (db && branchRootId) await updateDoc(doc(db, 'users', branchRootId, 'purchase_permissions', id), u); }, [db, branchRootId]);
  const deletePurchasePermission = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'purchase_permissions', id)); }, [db, branchRootId]);

  const addBankStatementUpload = React.useCallback(async (d: any, txs: any[]) => { if (!user || !db || !branchRootId) return; const id = uuidv4(); const batch = writeBatch(db); batch.set(doc(db, 'users', branchRootId, 'bankStatementUploads', id), { ...d, id, uploadedByUserId: user.uid, branchId: branchRootId }); txs.forEach(t => { const tid = uuidv4(); batch.set(doc(db, 'users', branchRootId, 'bankStatementTransactions', tid), { ...t, id: tid, bankStatementUploadId: id, statementUploaderId: user.uid, branchId: branchRootId }); }); await batch.commit(); }, [user, db, branchRootId]);
  const deleteBankStatementTransaction = React.useCallback(async (id: string) => { if (branchRootId && db) await deleteDoc(doc(db, 'users', branchRootId, 'bankStatementTransactions', id)); }, [db, branchRootId]);
  const updateBankStatementTransaction = React.useCallback(async (id: string, u: any) => { if (branchRootId && db) await updateDoc(doc(db, 'users', branchRootId, 'bankStatementTransactions', id), u); }, [db, branchRootId]);

  const addCashBookEntry = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'cashBookEntries', id), { ...d, id, createdByUserId: user.uid, branchId: branchRootId, createdAt: new Date().toISOString(), isMatched: false }); } }, [user, db, branchRootId]);
  const deleteCashBookEntry = React.useCallback(async (id: string) => { if (branchRootId && db) await deleteDoc(doc(db, 'users', branchRootId, 'cashBookEntries', id)); }, [db, branchRootId]);
  const updateCashBookEntry = React.useCallback(async (id: string, u: any) => { if (branchRootId && db) await updateDoc(doc(db, 'users', branchRootId, 'cashBookEntries', id), u); }, [db, branchRootId]);

  const addReconciliationEntry = React.useCallback(async (d: any, its: any[]) => { if (user && db && branchRootId) { const id = uuidv4(); const batch = writeBatch(db); batch.set(doc(db, 'users', branchRootId, 'reconciliationEntries', id), { ...d, id, reconciledByUserId: user.uid, branchId: branchRootId }); its.forEach(it => { const iid = uuidv4(); batch.set(doc(db, 'users', branchRootId, 'reconciliationItems', iid), { ...it, id: iid, reconciliationEntryId: id, reconciliationCreatorId: user.uid, branchId: branchRootId }); }); await batch.commit(); } }, [user, db, branchRootId]);

  const addCheque = React.useCallback(async (d: any) => { if (user && db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'users', branchRootId, 'cheques', id), { ...d, id, userId: user.uid, branchId: branchRootId, createdAt: new Date().toISOString() }); } }, [user, db, branchRootId]);
  const updateCheque = React.useCallback(async (id: string, u: any) => { if (db && branchRootId) await updateDoc(doc(db, 'users', branchRootId, 'cheques', id), u); }, [db, branchRootId]);
  const deleteCheque = React.useCallback(async (id: string) => { if (db && branchRootId) await deleteDoc(doc(db, 'users', branchRootId, 'cheques', id)); }, [db, branchRootId]);

  const addLeaveRequest = React.useCallback(async (d: any) => {
    if (!user || !db) throw new Error('Database connection or user session not available');
    const effectiveBranchId = branchRootId || currentUserProfile?.branchId || currentUserProfile?.branchCode || user.uid;
    if (!effectiveBranchId) throw new Error('No valid branch association found for user account');
    const id = uuidv4();
    await setDoc(doc(db, 'leave_requests', id), sanitizeUpdate({
      status: 'Pending',
      stage: 'HR_Review',
      ...d,
      id,
      branchId: effectiveBranchId,
      requestedBy: user.uid,
      createdAt: new Date().toISOString()
    }));
    return id;
  }, [user, db, branchRootId, currentUserProfile, sanitizeUpdate]);
  const updateLeaveRequest = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'leave_requests', id), sanitizeUpdate(u)); }, [db, sanitizeUpdate]);
  const deleteLeaveRequest = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'leave_requests', id)); }, [db]);
  const verifyLeaveRequestByHR = React.useCallback(async (id: string, hrRemarks: string, hrName: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'leave_requests', id), sanitizeUpdate({
      status: 'HR_Verified',
      stage: 'Branch_Review',
      hrVerifiedBy: hrName,
      hrVerifiedAt: new Date().toISOString(),
      hrRemarks: hrRemarks || undefined,
    }));
  }, [db, sanitizeUpdate]);
  const approveLeaveRequestFinal = React.useCallback(async (id: string, branchRemarks: string, branchAdminName: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'leave_requests', id), sanitizeUpdate({
      status: 'Approved',
      stage: 'Approved',
      branchApprovedBy: branchAdminName,
      branchRemarks: branchRemarks || undefined,
      approvedAt: new Date().toISOString(),
    }));
  }, [db, sanitizeUpdate]);
  const overrideLeaveRequestByBranch = React.useCallback(async (id: string, overrideRemarks: string, branchAdminName: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'leave_requests', id), sanitizeUpdate({
      status: 'Approved',
      stage: 'Approved',
      isOverriddenByBranch: true,
      branchOverrideBy: branchAdminName,
      branchOverrideAt: new Date().toISOString(),
      branchOverrideReason: overrideRemarks || 'Executive Override: HR duties absent/delegated at branch level.',
      finalApprovedBy: branchAdminName,
      finalApprovedAt: new Date().toISOString(),
      approvedBy: branchAdminName,
      approvedAt: new Date().toISOString(),
      remarks: `[Branch Executive Override] ${overrideRemarks || 'Approved directly by Branch Administration.'}`,
    }));
  }, [db, sanitizeUpdate]);
  const rejectLeaveRequest = React.useCallback(async (id: string, rejectionReason: string, rejectedBy: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'leave_requests', id), sanitizeUpdate({
      status: 'Rejected',
      stage: 'Rejected',
      rejectionReason,
      rejectedBy,
      rejectedAt: new Date().toISOString(),
    }));
  }, [db, sanitizeUpdate]);

  const addStaffProfileUpdateRequest = React.useCallback(async (d: Omit<StaffProfileUpdateRequest, 'id' | 'branchId' | 'requestedBy' | 'createdAt' | 'status' | 'stage'>) => {
    if (!user || !db || !branchRootId) return;
    const id = uuidv4();
    const dossier = employees?.find((employee) => employee.id === d.employeeId);
    if (!dossier) {
      throw new Error('Could not find your linked staff dossier. Contact your branch manager.');
    }
    const newReq: StaffProfileUpdateRequest = {
      ...d,
      id,
      branchId: dossier.branchId,
      requestedBy: user.uid,
      requesterEmail: user.email || d.requesterEmail,
      status: 'Pending',
      stage: 'HR_Review',
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'staff_profile_update_requests', id), sanitizeUpdate(newReq));
    return id;
  }, [user, db, branchRootId, employees, sanitizeUpdate]);
  const updateStaffProfileUpdateRequest = React.useCallback(async (id: string, updates: Partial<StaffProfileUpdateRequest>) => {
    if (db) await updateDoc(doc(db, 'staff_profile_update_requests', id), sanitizeUpdate(updates));
  }, [db, sanitizeUpdate]);
  const verifyStaffProfileUpdateRequestByHR = React.useCallback(async (id: string, hrRemarks: string, hrName: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'staff_profile_update_requests', id), sanitizeUpdate({
      status: 'HR_Verified',
      stage: 'Branch_Review',
      hrVerifiedBy: hrName,
      hrVerifiedAt: new Date().toISOString(),
      hrRemarks: hrRemarks || undefined,
    }));
  }, [db, sanitizeUpdate]);
  const approveStaffProfileUpdateRequestFinal = React.useCallback(async (id: string, branchRemarks: string, branchAdminName: string) => {
    if (!db) return;
    const reqRef = doc(db, 'staff_profile_update_requests', id);
    await runTransaction(db, async (transaction) => {
      const reqSnapshot = await transaction.get(reqRef);
      if (!reqSnapshot.exists()) throw new Error('The profile update request no longer exists.');
      const reqData = reqSnapshot.data() as StaffProfileUpdateRequest;
      const employeeRef = doc(db, 'employees', reqData.employeeId);
      const employeeSnapshot = await transaction.get(employeeRef);
      if (!employeeSnapshot.exists()) throw new Error('The staff dossier no longer exists.');
      if (reqData.status !== 'HR_Verified') {
        throw new Error('The request must be verified by HR before final approval.');
      }

      transaction.update(reqRef, sanitizeUpdate({
        status: 'Approved',
        stage: 'Approved',
        branchApprovedBy: branchAdminName,
        branchRemarks: branchRemarks || undefined,
        approvedAt: new Date().toISOString(),
      }));
      transaction.update(employeeRef, sanitizeUpdate(reqData.proposedChanges));
    });
  }, [db, sanitizeUpdate]);
  const rejectStaffProfileUpdateRequest = React.useCallback(async (id: string, rejectionReason: string, rejectedBy: string) => {
    if (!db) return;
    await updateDoc(doc(db, 'staff_profile_update_requests', id), sanitizeUpdate({
      status: 'Rejected',
      stage: 'Rejected',
      rejectionReason,
      rejectedBy,
      rejectedAt: new Date().toISOString(),
    }));
  }, [db, sanitizeUpdate]);
  const deleteStaffProfileUpdateRequest = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'staff_profile_update_requests', id));
  }, [db]);

  const addStudentsBatch = React.useCallback(async (ss: any[]) => { if (db && branchRootId) { const batch = writeBatch(db); ss.forEach(x => { const id = uuidv4(); const studentAccessCode = x.studentAccessCode || generateStudentAccessCode(branchRootId, x.admissionNo); batch.set(doc(db, 'students', id), { ...x, id, branchId: branchRootId, studentAccessCode }); }); await batch.commit(); } }, [db, branchRootId]);
  const updateStudentsBatch = React.useCallback(async (updates: { id: string; data: Partial<Student> }[]) => {
    if (!db) return;
    for (let i = 0; i < updates.length; i += 400) {
      const chunk = updates.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(u => {
        batch.update(doc(db, 'students', u.id), u.data);
      });
      await batch.commit();
    }
  }, [db]);
  const addStudent = React.useCallback(async (s: any) => {
    if (!db) throw new Error('Student registry is unavailable. Check the database connection and try again.');
    const targetBranchId = String(s?.branchId || branchRootId || '').trim();
    if (!targetBranchId || targetBranchId.toLowerCase() === 'all') {
      throw new Error('Select a specific branch before finalizing this admission.');
    }
    const id = uuidv4();
    const studentAccessCode = s.studentAccessCode || generateStudentAccessCode(targetBranchId, s.admissionNo);
    await setDoc(doc(db, 'students', id), { ...sanitizeUpdate(s), id, branchId: targetBranchId, studentAccessCode });
    return id;
  }, [db, branchRootId, sanitizeUpdate]);
  const updateStudent = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'students', id), sanitizeUpdate(u)); }, [db, sanitizeUpdate]);

  const addFeeStructure = React.useCallback(async (d: any) => {
    if (!db) throw new Error('Fee structure database is unavailable. Check your connection and try again.');
    const targetBranchId = String(d?.branchId || branchRootId || '').trim();
    if (!targetBranchId || targetBranchId.toLowerCase() === 'all') throw new Error('Select a specific branch before saving a fee structure.');
    const id = uuidv4();
    await setDoc(doc(db, 'fee_structures', id), { ...sanitizeUpdate(d), id, branchId: targetBranchId });
    return id;
  }, [db, branchRootId, sanitizeUpdate]);
  const updateFeeStructure = React.useCallback(async (id: string, u: any) => {
    if (!db) throw new Error('Fee structure database is unavailable. Check your connection and try again.');
    await updateDoc(doc(db, 'fee_structures', id), sanitizeUpdate(u));
  }, [db, sanitizeUpdate]);
  const deleteFeeStructure = React.useCallback(async (id: string) => {
    if (!db) throw new Error('Fee structure database is unavailable. Check your connection and try again.');
    // Check if counter is closed for today - if so, require admin permission
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const counterClosed = localStorage.getItem(`sgpc_fee_counter_closed_${branchRootId || 'central'}_${todayStr}`);
    
    if (counterClosed && currentUserRole !== 'superadmin' && currentUserRole !== 'admin') {
      toast({ 
        variant: 'destructive', 
        title: 'Counter Closed - Deletion Restricted', 
        description: 'Cannot delete fee structure after counter settlement. Contact admin for permission.' 
      });
      return;
    }
    
    await deleteDoc(doc(db, 'fee_structures', id));
    toast({ title: 'Fee Structure Deleted', description: 'The fee structure has been removed.' });
  }, [db, currentUserRole, branchRootId]);
  const addFeeDiscount = React.useCallback(async (d: any) => { if (db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'fee_discounts', id), { ...sanitizeUpdate(d), id, branchId: branchRootId }); } }, [db, branchRootId, sanitizeUpdate]);
  const updateFeeDiscount = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'fee_discounts', id), sanitizeUpdate(u)); }, [db, sanitizeUpdate]);
  const deleteFeeDiscount = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'fee_discounts', id)); }, [db]);

  const addStudentReceipt = React.useCallback(async (d: any) => {
    const resolvedBranch = String(d?.branchId || branchRootId || currentUserProfile?.branchId || user?.uid || '').trim();
    if (db && resolvedBranch) {
      const id = uuidv4();
      const sanitized = sanitizeUpdate(d || {});
      const receiptDate = normalizeReceiptDateKey(sanitized.receiptDate || sanitized.transactionDate || sanitized.receivedOn) || formatLocalDateKey();
      const modeVal = sanitized.mode || sanitized.paymentMode || 'Cash';
      const payload = {
        ...sanitized,
        id,
        branchId: resolvedBranch,
        receiptDate,
        mode: modeVal,
        paymentMode: sanitized.paymentMode || modeVal,
        receivedOn: sanitized.receivedOn || new Date().toISOString(),
        transactionDate: sanitized.transactionDate || new Date(`${receiptDate}T12:00:00`).toISOString(),
      };
      await setDoc(doc(db, 'student_receipts', id), payload);
      postStudentFeeReceiptToAccounts(payload);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sgpc:counter-settlement-updated', {
          detail: { date: receiptDate, branchId: resolvedBranch }
        }));
      }
      return id;
    }
    return undefined;
  }, [db, branchRootId, currentUserProfile?.branchId, user?.uid, sanitizeUpdate]);
  const addStudentReceiptsBatch = React.useCallback(async (receipts: any[]) => {
    const fallbackBranch = branchRootId || currentUserProfile?.branchId || user?.uid || '';
    if (!db || !fallbackBranch) return;
    for (let i = 0; i < receipts.length; i += 400) {
      const chunk = receipts.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach(r => {
        const id = r.id || uuidv4();
        const sanitized = sanitizeUpdate(r || {});
        const receiptDate = normalizeReceiptDateKey(sanitized.receiptDate || sanitized.transactionDate || sanitized.receivedOn) || formatLocalDateKey();
        const modeVal = sanitized.mode || sanitized.paymentMode || 'Cash';
        const payload = {
          ...sanitized,
          id,
          branchId: sanitized.branchId || fallbackBranch,
          receiptDate,
          mode: modeVal,
          paymentMode: sanitized.paymentMode || modeVal,
          receivedOn: sanitized.receivedOn || new Date().toISOString(),
          transactionDate: sanitized.transactionDate || new Date(`${receiptDate}T12:00:00`).toISOString(),
        };
        batch.set(doc(db, 'student_receipts', id), payload);
        postStudentFeeReceiptToAccounts(payload);
      });
      await batch.commit();
    }
  }, [db, branchRootId, currentUserProfile?.branchId, user?.uid, sanitizeUpdate]);
  const updateStudentReceipt = React.useCallback(async (id: string, u: any) => { if (db) await updateDoc(doc(db, 'student_receipts', id), sanitizeUpdate(u)); }, [db, sanitizeUpdate]);

  const reverseCashCustodyForReceipt = React.useCallback((receiptDate: string, receiptMode: string, receiptAmount: number, branchId: string) => {
    try { removeLinkedAccountingEntries(branchId); } catch {}
    if (receiptMode === 'cash' && receiptAmount > 0 && typeof window !== 'undefined') {
      try {
        const bId = branchId || 'central';
        const handoverKey = `sgpc_cash_handovers_${bId}`;
        const rawHandovers = localStorage.getItem(handoverKey);
        if (rawHandovers) {
          const list = JSON.parse(rawHandovers);
          if (Array.isArray(list)) {
            let rem = receiptAmount;
            const updated = list.map((r: any) => {
              if (r.cashDate === receiptDate && rem > 0) {
                const deduct = Math.min(Number(r.amount || 0), rem);
                rem -= deduct;
                const newAmt = Math.max(0, Number(r.amount || 0) - deduct);
                const newPending = Math.max(0, Number(r.pending || 0) - deduct);
                return { ...r, amount: newAmt, pending: newPending };
              }
              return r;
            }).filter((r: any) => Number(r.amount || 0) > 0);
            localStorage.setItem(handoverKey, JSON.stringify(updated));
          }
        }

        const rawCustody = localStorage.getItem('sgpc_cash_custody_v1');
        if (rawCustody) {
          const list = JSON.parse(rawCustody);
          if (Array.isArray(list)) {
            let rem = receiptAmount;
            const updated = list.map((c: any) => {
              if (c.date === receiptDate && rem > 0) {
                const deduct = Math.min(Number(c.amount || 0), rem);
                rem -= deduct;
                return { ...c, amount: Math.max(0, Number(c.amount || 0) - deduct) };
              }
              return c;
            }).filter((c: any) => Number(c.amount || 0) > 0);
            localStorage.setItem('sgpc_cash_custody_v1', JSON.stringify(updated));
          }
        }

        const closedKey = `sgpc_fee_counter_closed_${bId}_${receiptDate}`;
        const rawSnapshot = localStorage.getItem(closedKey);
        if (rawSnapshot) {
          try {
            const snap = JSON.parse(rawSnapshot);
            if (snap) {
              snap.systemCash = Math.max(0, Number(snap.systemCash || 0) - receiptAmount);
              snap.total = Math.max(0, Number(snap.total || 0) - receiptAmount);
              localStorage.setItem(closedKey, JSON.stringify(snap));
            }
          } catch {}
        }

        window.dispatchEvent(new CustomEvent('sgpc:cash-in-hand-updated', {
          detail: { date: receiptDate, deletedAmount: receiptAmount, branchId: bId }
        }));
        window.dispatchEvent(new CustomEvent('sgpc:counter-settlement-updated', {
          detail: { date: receiptDate, branchId: bId }
        }));
      } catch (adjErr) {
        console.warn('Auto-adjusting cash custody after receipt cancellation notice:', adjErr);
      }
    }
  }, []);

  /**
   * Cancels a fee receipt while strictly preserving the receipt row in Payment History
   * along with the uploaded real hardcopy cancelled receipt photo & audit reason.
   */
  const cancelStudentReceipt = React.useCallback(async (
    id: string,
    details: { cancellationReason: string; cancelledReceiptPhoto: AdvanceProof; cancelledBy?: string }
  ) => {
    if (!db) return;
    if (!details?.cancelledReceiptPhoto?.dataUrl) {
      throw new Error('Cancelled hardcopy receipt photo proof is mandatory.');
    }
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    let receiptDate = todayStr;
    let receiptMode = 'cash';
    let receiptAmount = 0;
    let receiptBranch = branchRootId || 'central';

    const receiptDoc = await getDoc(doc(db, 'student_receipts', id));
    if (receiptDoc.exists()) {
      const rData = receiptDoc.data();
      receiptDate = rData?.transactionDate
        ? new Date(rData.transactionDate).toISOString().split('T')[0]
        : (rData?.receiptDate || todayStr);
      receiptMode = String(rData?.mode || rData?.paymentMode || 'cash').toLowerCase();
      receiptAmount = Number(rData?.amountPaid || rData?.amount || 0);
      receiptBranch = String(rData?.branchId || receiptBranch);
    }

    const cancelledAt = new Date().toISOString();
    const cancelledBy =
      details.cancelledBy ||
      currentUserProfile?.displayName ||
      currentUserProfile?.email ||
      currentUserRole ||
      'Authorised User';

    await updateDoc(doc(db, 'student_receipts', id), sanitizeUpdate({
      status: 'Cancelled',
      cancellationReason: String(details.cancellationReason || '').trim() || 'Cancelled at fee counter',
      cancelledAt,
      cancelledBy,
      cancelledReceiptPhoto: details.cancelledReceiptPhoto,
      cancelledReceiptPhotoUrl: details.cancelledReceiptPhoto.dataUrl,
      isLocked: true,
      lockedAt: cancelledAt,
      lockedBy: cancelledBy,
    }));

    try { removeLinkedAccountingEntries(id); } catch (e) { console.warn('Sync daybook cancel notice:', e); }
    reverseCashCustodyForReceipt(receiptDate, receiptMode, receiptAmount, receiptBranch);
  }, [db, branchRootId, currentUserProfile, currentUserRole, sanitizeUpdate, reverseCashCustodyForReceipt]);

  const deleteStudentReceipt = React.useCallback(async (id: string) => { 
    if (db) {
      // Check if counter is closed for the receipt date - if so, require admin permission with explanation
      const todayStr = format(new Date(), 'yyyy-MM-dd');
      let receiptDate = todayStr;
      let receiptMode = 'cash';
      let receiptAmount = 0;
      try {
        const receiptDoc = await getDoc(doc(db, 'student_receipts', id));
        if (receiptDoc.exists()) {
          const rData = receiptDoc.data();
          receiptDate = rData?.transactionDate ? new Date(rData.transactionDate).toISOString().split('T')[0] : (rData?.receiptDate || todayStr);
          receiptMode = String(rData?.mode || rData?.paymentMode || 'cash').toLowerCase();
          receiptAmount = Number(rData?.amountPaid || rData?.amount || 0);
        }
        const counterClosedKey = `sgpc_fee_counter_closed_${branchRootId || 'central'}_${receiptDate}`;
        const counterClosed = localStorage.getItem(counterClosedKey);
        
        if (counterClosed && currentUserRole !== 'superadmin' && currentUserRole !== 'admin') {
          toast({ 
            variant: 'destructive', 
            title: 'Receipt Locked - Deletion Restricted', 
            description: 'This receipt cannot be deleted after counter settlement. Reopen the counter in Counter Settlement to adjust or delete this receipt.' 
          });
          return;
        }
      } catch (e) {
        console.warn('Could not verify receipt lock status:', e);
      }
      
      await deleteDoc(doc(db, 'student_receipts', id)); 
      try { removeLinkedAccountingEntries(id); } catch (e) { console.warn('Sync daybook delete notice:', e); }

      reverseCashCustodyForReceipt(receiptDate, receiptMode, receiptAmount, branchRootId || 'central');
    }
  }, [db, currentUserRole, branchRootId, reverseCashCustodyForReceipt]);
  const saveDailyClosing = React.useCallback(async (closing: Partial<DailyClosingRecord>) => {
    if (!user || !branchRootId || !closing.closingDate) {
      throw new Error('Authenticated user, branch, and closing date are required.');
    }

    const token = await user.getIdToken();
    const response = await fetch('/api/branch/daily-closing', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ ...closing, branchId: closing.branchId || branchRootId }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || 'Daily closing could not be saved.');
    }
  }, [user, branchRootId]);

  const addClassFee = React.useCallback(async (d: any) => { if (db && branchRootId) { const id = uuidv4(); await setDoc(doc(db, 'class_fees', id), { ...sanitizeUpdate(d), id, branchId: branchRootId }); } }, [db, branchRootId, sanitizeUpdate]);
  const updateClassFee = React.useCallback(async (id: string, updates: Partial<ClassFee>) => { if (db) await updateDoc(doc(db, 'class_fees', id), sanitizeUpdate(updates)); }, [db, sanitizeUpdate]);
  const deleteClassFee = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'class_fees', id)); }, [db]);

  const addDispatchLetter = React.useCallback(async (d: any) => { const effectiveBranchId = branchRootId || (currentUserProfile?.role === 'head_office' ? 'head_office' : null); if (user && db && effectiveBranchId) { const id = uuidv4(); await setDoc(doc(db, 'dispatch_letters', id), { ...sanitizeUpdate(d), id, branchId: effectiveBranchId, createdBy: user.uid }); } }, [user, db, branchRootId, currentUserProfile?.role, sanitizeUpdate]);
  const updateDispatchLetter = React.useCallback(async (id: string, updates: Partial<DispatchLetter>) => { if (db) await updateDoc(doc(db, 'dispatch_letters', id), sanitizeUpdate(updates)); }, [db, sanitizeUpdate]);
  const deleteDispatchLetter = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'dispatch_letters', id)); }, [db]);
  const addReceiptLetter = React.useCallback(async (d: any) => { const effectiveBranchId = branchRootId || (currentUserProfile?.role === 'head_office' ? 'head_office' : null); if (user && db && effectiveBranchId) { const id = uuidv4(); await setDoc(doc(db, 'receipt_letters', id), { ...d, id, branchId: effectiveBranchId, uploadedBy: user.uid }); } }, [user, db, branchRootId, currentUserProfile?.role]);
  const deleteReceiptLetter = React.useCallback(async (id: string) => { if (db) await deleteDoc(doc(db, 'receipt_letters', id)); }, [db]);

  const addCommunication = React.useCallback(async (data: Omit<OfficialCommunication, 'id' | 'createdAt' | 'createdBy' | 'replies'>) => {
    if (!db || !branchRootId || !user) throw new Error('Not initialized');
    await addDoc(collection(db, 'official_communications'), {
      ...data,
      replies: [],
      createdAt: new Date().toISOString(),
      createdBy: user.uid,
    });

    if (data.letterNo || data.fileUrl) {
      const dispatchId = uuidv4();
      await setDoc(doc(db, 'dispatch_letters', dispatchId), {
        id: dispatchId,
        letterNo: data.letterNo || `DISP/${new Date().getFullYear()}/AUTO`,
        date: new Date().toISOString(),
        recipient: data.recipientName,
        subject: data.subject,
        notes: 'Auto-generated from Communication Hub',
        fileUrl: data.fileUrl || '',
        fileName: data.fileName || 'communication_letter.pdf',
        fileType: data.fileType || 'application/pdf',
        branchId: branchRootId,
        createdBy: user.uid,
      });
    }
  }, [db, branchRootId, user]);

  const updateCommunication = React.useCallback(async (id: string, updates: Partial<OfficialCommunication>) => {
    if (!db) throw new Error('Not initialized');
    const ref = doc(db, 'official_communications', id);
    await updateDoc(ref, updates);
  }, [db]);

  const deleteCommunication = React.useCallback(async (id: string) => {
    if (!db) throw new Error('Not initialized');
    const ref = doc(db, 'official_communications', id);
    await deleteDoc(ref);
  }, [db]);

  const addStaffDocument = React.useCallback(async (d: Omit<StaffDocument, 'id' | 'branchId' | 'status' | 'uploadedBy' | 'uploadedByName' | 'uploadedAt'>) => {
    if (!user || !db || !branchRootId) return;
    const id = uuidv4();
    const uploaderName = currentUserProfile?.displayName || user.displayName || user.email || 'Staff Member';
    const newDoc: StaffDocument = cleanFirestoreData({
      ...d,
      id,
      branchId: branchRootId,
      uploadedBy: user.uid,
      uploadedByName: uploaderName,
      uploadedAt: new Date().toISOString(),
      status: 'Pending',
    });
    await setDoc(doc(db, 'staff_documents', id), newDoc);
  }, [user, db, branchRootId, currentUserProfile]);

  const updateStaffDocument = React.useCallback(async (id: string, updates: Partial<StaffDocument>) => {
    if (db) await updateDoc(doc(db, 'staff_documents', id), updates);
  }, [db]);

  const verifyStaffDocument = React.useCallback(async (id: string, status: 'Verified' | 'Rejected', remarks?: string) => {
    if (!user || !db) return;
    const verifierName = currentUserProfile?.displayName || user.displayName || user.email || 'Admin Verifier';
    const updates: Partial<StaffDocument> = {
      status,
      verifiedBy: user.uid,
      verifiedByName: verifierName,
      verifiedAt: new Date().toISOString(),
      verificationRemarks: status === 'Verified' ? (remarks || 'Approved and verified') : undefined,
      rejectionReason: status === 'Rejected' ? (remarks || 'Document rejected') : undefined,
    };
    await updateDoc(doc(db, 'staff_documents', id), updates);
  }, [user, db, currentUserProfile]);

  const deleteStaffDocument = React.useCallback(async (id: string) => {
    if (db) await deleteDoc(doc(db, 'staff_documents', id));
  }, [db]);

  const addFixedAsset = React.useCallback(async (assetData: Omit<FixedAsset, 'id' | 'branchId' | 'createdBy' | 'createdAt'>) => {
    if (!user || !db || !branchRootId) return;
    const id = uuidv4();
    const newAsset: FixedAsset = {
      ...assetData,
      id,
      branchId: branchRootId,
      createdBy: user.uid,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'users', branchRootId, 'fixed_assets', id), newAsset);
  }, [user, db, branchRootId]);

  const updateFixedAsset = React.useCallback(async (assetId: string, updates: Partial<FixedAsset>) => {
    if (!db || !branchRootId) return;
    await updateDoc(doc(db, 'users', branchRootId, 'fixed_assets', assetId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  }, [db, branchRootId]);

  const deleteFixedAsset = React.useCallback(async (assetId: string) => {
    if (!db || !branchRootId) return;
    await deleteDoc(doc(db, 'users', branchRootId, 'fixed_assets', assetId));
  }, [db, branchRootId]);

  const addAssetMaintenanceLog = React.useCallback(async (assetId: string, record: Omit<AssetMaintenanceRecord, 'id'>) => {
    if (!db || !branchRootId) return;
    const assetRef = doc(db, 'users', branchRootId, 'fixed_assets', assetId);
    const assetSnap = await getDoc(assetRef);
    if (assetSnap.exists()) {
      const asset = assetSnap.data() as FixedAsset;
      const newRecord: AssetMaintenanceRecord = {
        ...record,
        id: uuidv4(),
      };
      const currentLogs = asset.maintenanceRecords || [];
      const updates: any = {
        maintenanceRecords: [...currentLogs, newRecord],
        updatedAt: new Date().toISOString(),
      };
      if (record.repairStatus === 'Outward for Repair') {
        updates.status = 'Under Maintenance';
      } else if (record.repairStatus === 'Inward Completed') {
        updates.status = 'Active / In Use';
      }
      await updateDoc(assetRef, updates);
    }
  }, [db, branchRootId]);

  const disposeFixedAsset = React.useCallback(async (assetId: string, disposalData: { date: string; amount: number; reason: string }) => {
    if (!db || !branchRootId) return;
    await updateDoc(doc(db, 'users', branchRootId, 'fixed_assets', assetId), {
      status: 'Disposed / Sold',
      disposalDate: disposalData.date,
      disposalAmount: disposalData.amount,
      disposalReason: disposalData.reason,
      updatedAt: new Date().toISOString(),
    });
  }, [db, branchRootId]);

  const authorizeGmail = React.useCallback(async (t: string, e: string) => { if (user && db) await updateDoc(doc(db, 'users', user.uid), { gmailAuthorized: true, gmailEmail: e, gmailAccessToken: t }); }, [user, db]);
  const disconnectGmail = React.useCallback(async () => { if (user && db) await updateDoc(doc(db, 'users', user.uid), { gmailAuthorized: false, gmailEmail: null, gmailAccessToken: null }); }, [user, db]);

  // Ultra-fast non-blocking loading: Only block if user profile is completely missing and resolving
  const isLoading = isProfileLoading && !currentUserProfile;

  const keyboardShortcuts = React.useMemo(() => {
    const userShortcuts = currentUserProfile?.keyboardShortcuts || [];
    const userMap = new Map(userShortcuts.map(sc => [sc.key, sc]));
    // Ensure all current application slides from defaultShortcutConfig are present
    return defaultShortcutConfig.map(def => {
      const existing = userMap.get(def.key);
      if (existing) {
        return { ...def, disabled: existing.disabled ?? false };
      }
      return { ...def, disabled: false };
    });
  }, [currentUserProfile?.keyboardShortcuts]);

  const saveBranchPermissionBoundaries = React.useCallback(async (branchId: string, boundaries: GranularPermissionMap) => {
    if (!user) throw new Error('Sign in again before updating branch boundaries.');
    const token = await user.getIdToken();
    const response = await fetch('/api/user-permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        targetBranchId: branchId,
        branchBoundaryUpdates: boundaries,
      }),
    });
    const result = await response.json();
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || 'Could not save branch boundaries.');
    }
  }, [user]);

  const setUserPermissionOverride = React.useCallback(async (userId: string, featureId: string, value: boolean | null) => {
    if (!user) throw new Error('Sign in again before changing slide visibility.');
    const token = await user.getIdToken();
    const response = await fetch('/api/user-permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId, featureId, visible: value !== false }),
    });
    const result = await response.json();
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || 'Could not update slide visibility.');
    }
  }, [user]);

  const setUserPermissionOverridesBatch = React.useCallback(async (userId: string, updates: Record<string, boolean>) => {
    if (!user) throw new Error('Sign in again before changing slide visibility.');
    const token = await user.getIdToken();
    const response = await fetch('/api/user-permissions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ userId, updates }),
    });
    const result = await response.json();
    if (!response.ok || !result?.success) {
      throw new Error(result?.error || 'Could not update slide visibility.');
    }
  }, [user]);

  const saveUserDutyPermissions = React.useCallback(async ({ userId, branchId, assignedDuties, assignedPresetId, slideUpdates, granularPermissions }: {
    userId: string;
    branchId?: string | null;
    assignedDuties: Record<string, boolean>;
    assignedPresetId?: string | null;
    slideUpdates?: Record<string, boolean>;
    granularPermissions?: GranularPermissionMap;
  }) => {
    if (!user) throw new Error('Sign in again before updating duty permissions.');

    let apiSuccess = false;
    let apiErrorMessage = '';

    try {
      const token = await user.getIdToken();
      const effectiveBranchId = branchId || branchRootId || currentUserProfile?.branchId || currentUserProfile?.branchCode || null;
      const response = await fetch('/api/user-permissions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          userId,
          branchId: effectiveBranchId,
          targetBranchId: effectiveBranchId,
          assignedDuties,
          assignedPresetId: assignedPresetId !== undefined ? assignedPresetId : null,
          updates: slideUpdates,
          granularPermissions,
        }),
      });

      const rawText = await response.text();
      let result: any = null;
      try {
        result = JSON.parse(rawText);
      } catch {
        apiErrorMessage = `Server returned status ${response.status}`;
      }

      if (response.ok && result?.success) {
        apiSuccess = true;
      } else {
        apiErrorMessage = result?.error || apiErrorMessage || 'API endpoint rejected permission update.';
      }
    } catch (networkOrFetchErr: any) {
      apiErrorMessage = networkOrFetchErr?.message || 'Network request failed.';
    }

    if (!apiSuccess) {
      throw new Error(apiErrorMessage || 'Could not save user duty permissions.');
    }
  }, [user]);

  // Demo seed records stay isolated from the live institutional Admin overview.
  // Selecting a specific branch (including a demo branch) explicitly restores that branch's records.
  const excludeDemoRecordsFromAdmin = isAdmin && !isSuperAdmin && !selectedUserIdForAdmin;

  const activeAccounts = React.useMemo(() => {
    return masterAccountsState.filter(a => a.status === 'Active' || a.isActive !== false);
  }, [masterAccountsState]);

  const masterBankAccounts = React.useMemo(() => {
    return getMasterBankAccounts(branchRootId || undefined);
  }, [branchRootId]);

  const masterCashAccounts = React.useMemo(() => {
    return getMasterCashAccounts(branchRootId || undefined);
  }, [branchRootId]);

  const masterIncomeLedgers = React.useMemo(() => {
    return getMasterIncomeLedgers(branchRootId || undefined);
  }, [branchRootId]);

  const masterExpenseLedgers = React.useMemo(() => {
    return getMasterExpenseLedgers(branchRootId || undefined);
  }, [branchRootId]);

  const masterAdvanceLedgers = React.useMemo(() => {
    return getMasterAdvanceControlLedgers(branchRootId || undefined);
  }, [branchRootId]);

  const masterSalaryPayableLedgers = React.useMemo(() => {
    return getMasterSalaryPayableLedgers(branchRootId || undefined);
  }, [branchRootId]);

  const contextValue: DataContextType = React.useMemo(() => ({
    branchRecordStatuses: {
      advances: collectionStatus(advances, isAdvancesLoading, advancesError),
      expenses: collectionStatus(expenses, isExpensesLoading, expensesError),
      purchaseOrders: collectionStatus(purchaseOrders, isPurchaseOrdersLoading, purchaseOrdersError),
      salaries: collectionStatus(salariesData, isSalariesLoading, salariesError),
      studentReceipts: collectionStatus(studentReceipts, isStudentReceiptsLoading, studentReceiptsError),
      stockLedgerEntries: collectionStatus(stockLedgerEntries, isStockLedgerLoading, stockLedgerError),
      fiscalBudgets: collectionStatus(fiscalBudgets, isFiscalBudgetsLoading, fiscalBudgetsError),
    },
    updateUserProfile, currentUser: user, currentUserProfile: currentUserProfile || null, currentUserRole, isSuperAdmin, isExecutive, isHeadOffice, permissionSettingsStatus, enabledFeatures, rolePermissions, currentBranchId: branchRootId, allUsers: filterAdminDemoRows(allUsers, excludeDemoRecordsFromAdmin), safeUsers: filterAdminDemoRows(safeUsers, excludeDemoRecordsFromAdmin), safeNonAdminUsers: filterAdminDemoRows(safeNonAdminUsers, excludeDemoRecordsFromAdmin), selectedUserIdForAdmin, setSelectedUserIdForAdmin,
    branches: filterAdminDemoRows(branches, excludeDemoRecordsFromAdmin), activeBranchContext, setActiveBranchContext, linkEmployeeToUser, updateBranchPolicy,
    donations: filterAdminDemoRows(donations, excludeDemoRecordsFromAdmin), golakCounts: filterAdminDemoRows(golakCounts, excludeDemoRecordsFromAdmin), addDonation, updateDonation, deleteDonation, addGolakCount, updateGolakCount, deleteGolakCount,
    rooms: filterAdminDemoRows(rooms, excludeDemoRecordsFromAdmin), guests: filterAdminDemoRows(guests, excludeDemoRecordsFromAdmin), bookings: filterAdminDemoRows(bookings, excludeDemoRecordsFromAdmin), addRoom, updateRoom, deleteRoom, addGuest, updateGuest, addBooking, updateBooking, deleteBooking,
    vehicles: filterAdminDemoRows(vehicles, excludeDemoRecordsFromAdmin), fuelLogs: filterAdminDemoRows(fuelLogs, excludeDemoRecordsFromAdmin), vehicleMaintenances: filterAdminDemoRows(vehicleMaintenances, excludeDemoRecordsFromAdmin), transportRoutes: filterAdminDemoRows(transportRoutes, excludeDemoRecordsFromAdmin), addVehicle, updateVehicle, deleteVehicle, addFuelLog, deleteFuelLog, addVehicleMaintenance, updateVehicleMaintenance, deleteVehicleMaintenance, addTransportRoute, updateTransportRoute, deleteTransportRoute, assignStudentTransport,
    fiscalBudgets: filterAdminDemoRows(fiscalBudgets, excludeDemoRecordsFromAdmin), addFiscalBudget, updateFiscalBudget, deleteFiscalBudget,
    workflowDefinitions: filterAdminDemoRows(workflowDefinitions, excludeDemoRecordsFromAdmin), approvalRequests: filterAdminDemoRows(approvalRequests, excludeDemoRecordsFromAdmin), addWorkflowDefinition, updateWorkflowDefinition, deleteWorkflowDefinition, createApprovalRequest, processApprovalAction, deleteApprovalRequest,
    parties: filterAdminDemoRows(parties, excludeDemoRecordsFromAdmin), advances: filterAdminDemoRows(advances, excludeDemoRecordsFromAdmin), expenses: filterAdminDemoRows(expenses, excludeDemoRecordsFromAdmin), bills: filterAdminDemoRows(bills, excludeDemoRecordsFromAdmin), purchaseOrders: filterAdminDemoRows(purchaseOrders, excludeDemoRecordsFromAdmin), bankDetails: filterAdminDemoRows(bankDetails, excludeDemoRecordsFromAdmin),
    accounts: masterAccountsState,
    activeAccounts,
    masterBankAccounts,
    masterCashAccounts,
    masterIncomeLedgers,
    masterExpenseLedgers,
    masterAdvanceLedgers,
    masterSalaryPayableLedgers,
    refreshAccounts,
    canApproveSalaryAdvances,
    salaries: filterAdminDemoRows(salaries, excludeDemoRecordsFromAdmin), employees: filterAdminDemoRows(employees, excludeDemoRecordsFromAdmin), salaryStructures: filterAdminDemoRows(salaryStructures, excludeDemoRecordsFromAdmin), employeeGroups: filterAdminDemoRows(employeeGroups, excludeDemoRecordsFromAdmin), shifts: filterAdminDemoRows(shifts, excludeDemoRecordsFromAdmin),
    teamMembers: filterAdminDemoRows(teamMembers, excludeDemoRecordsFromAdmin), roles: filterAdminDemoRows(roles, excludeDemoRecordsFromAdmin), contractTypes: filterAdminDemoRows(contractTypes, excludeDemoRecordsFromAdmin), stockItems: filterAdminDemoRows(stockItems, excludeDemoRecordsFromAdmin), stockCategories: filterAdminDemoRows(stockCategories, excludeDemoRecordsFromAdmin), stockLedgerEntries: filterAdminDemoRows(stockLedgerEntries, excludeDemoRecordsFromAdmin), stores: filterAdminDemoRows(stores, excludeDemoRecordsFromAdmin), storeItems: filterAdminDemoRows(storeItems, excludeDemoRecordsFromAdmin), storeLedgerEntries: filterAdminDemoRows(storeLedgerEntries, excludeDemoRecordsFromAdmin),
    fixedAssets: filterAdminDemoRows(fixedAssets, excludeDemoRecordsFromAdmin),
    stationerySets: filterAdminDemoRows(stationerySets, excludeDemoRecordsFromAdmin), purchasePermissions: filterAdminDemoRows(purchasePermissions, excludeDemoRecordsFromAdmin),
    keyboardShortcuts,
    biometricData: biometricData || null, holidays: holidays || null,
    bankStatementUploads: filterAdminDemoRows(bankStatementUploads, excludeDemoRecordsFromAdmin), bankStatementTransactions: filterAdminDemoRows(bankStatementTransactions, excludeDemoRecordsFromAdmin), cashBookEntries: filterAdminDemoRows(cashBookEntries, excludeDemoRecordsFromAdmin), reconciliationEntries: filterAdminDemoRows(reconciliationEntries, excludeDemoRecordsFromAdmin), reconciliationItems: filterAdminDemoRows(reconciliationItems, excludeDemoRecordsFromAdmin),
    notifications: filterAdminDemoRows(notifications, excludeDemoRecordsFromAdmin), cheques: filterAdminDemoRows(cheques, excludeDemoRecordsFromAdmin), leaveRequests: filterAdminDemoRows(leaveRequests, excludeDemoRecordsFromAdmin), staffProfileUpdateRequests: filterAdminDemoRows(staffProfileUpdateRequests, excludeDemoRecordsFromAdmin), dispatchLetters: filterAdminDemoRows(dispatchLetters, excludeDemoRecordsFromAdmin), receiptLetters: filterAdminDemoRows(receiptLetters, excludeDemoRecordsFromAdmin), communications: filterAdminDemoRows(communications, excludeDemoRecordsFromAdmin), staffDocuments: filterAdminDemoRows(staffDocuments, excludeDemoRecordsFromAdmin), students: filterAdminDemoRows(students, excludeDemoRecordsFromAdmin), classFees: filterAdminDemoRows(classFees, excludeDemoRecordsFromAdmin), feeStructures: filterAdminDemoRows(feeStructures, excludeDemoRecordsFromAdmin), feeDiscounts: filterAdminDemoRows(feeDiscounts, excludeDemoRecordsFromAdmin), studentReceipts: filterAdminDemoRows(studentReceipts, excludeDemoRecordsFromAdmin), dailyClosings: filterAdminDemoRows(dailyClosings, excludeDemoRecordsFromAdmin),
    markNotificationAsRead, deleteNotification, addSystemNotification, saveBiometricData, isLoading, isProfileLoading, isSalariesLoading, isEmployeesLoading,
    saveDailyClosing,
    addParty, updateParty, deleteParty, updateEmployee, deleteEmployee, addEmployeeIncrement, updateEmployeeIncrement, deleteEmployeeIncrement, approveEmployeeIncrement, addAdvance, deleteAdvance, addManualCredit, addOpeningBalanceCredit, deleteManualCredit, clearAllManualCredits, submitDraftsToSummary, updateAdvance, addExpense, updateExpense, updateExpenseStatus, deleteExpense, deleteAllExpenses, lockAllExpenses, unlockAllExpenses, toggleLockExpense, attachBillToExpense, updateBillSupportingDocuments, addStoreReceiptToBill, clearAllUtilizedAmounts, getEntityName, getUserName, getGroupName, getShiftName, addBankDetail, updateBankDetail, deleteBankDetail, addEmployeesBatch, lockAllEmployees, unlockAllEmployees, deleteSalary, updateSalaryStatus, lockSalary, approveAllSalaries, submitAllDraftsForApproval, deleteAllApprovedSalariesForAllUsers, updateAllDraftsToReview, deleteAllDraftSalaries, saveBiometricAttendance, clearBiometricData, updateHolidays, addSalaryStructure, updateSalaryStructure, deleteSalaryStructure, lockAllSalaryStructures, unlockAllSalaryStructures, applyStructureToEmployees, applyGroupToEmployees, applyShiftToEmployees, addEmployeeGroup, updateEmployeeGroup, deleteEmployeeGroup, lockAllEmployeeGroups, unlockAllEmployeeGroups, addShift, updateShift, deleteShift, lockAllShifts, unlockAllShifts, addTeamMember, updateTeamMember, deleteTeamMember, addRole, updateRole, deleteRole, seedDefaultRoles, addContractType, deleteContractType, addStockCategory, updateStockCategory, deleteStockCategory, addStockItem, updateStockItem, deleteStockItem, addStockLedgerEntry, addStore, updateStore, deleteStore, addStoreItem, updateStoreItem, deleteStoreItem, addStoreLedgerEntry, addPurchaseStoreLedgerEntries, addStationerySet, deleteStationerySet, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, addPurchasePermission, updatePurchasePermission, deletePurchasePermission, addBankStatementUpload, deleteBankStatementTransaction, updateBankStatementTransaction, addCashBookEntry, deleteCashBookEntry, updateCashBookEntry, addReconciliationEntry, addCheque, updateCheque, deleteCheque, addLeaveRequest, updateLeaveRequest, deleteLeaveRequest, verifyLeaveRequestByHR, approveLeaveRequestFinal, overrideLeaveRequestByBranch, rejectLeaveRequest, addStaffProfileUpdateRequest, updateStaffProfileUpdateRequest, verifyStaffProfileUpdateRequestByHR, approveStaffProfileUpdateRequestFinal, rejectStaffProfileUpdateRequest, deleteStaffProfileUpdateRequest, addStudentsBatch, updateStudentsBatch, addStudent, updateStudent, addFeeStructure, updateFeeStructure, deleteFeeStructure, addFeeDiscount, updateFeeDiscount, deleteFeeDiscount, addStudentReceipt, addStudentReceiptsBatch, updateStudentReceipt, cancelStudentReceipt, deleteStudentReceipt, addClassFee, updateClassFee, deleteClassFee, addDispatchLetter, updateDispatchLetter, deleteDispatchLetter, addReceiptLetter, deleteReceiptLetter, addStaffDocument, updateStaffDocument, verifyStaffDocument, deleteStaffDocument,
    addFixedAsset, updateFixedAsset, deleteFixedAsset, addAssetMaintenanceLog, disposeFixedAsset,
    addCommunication, updateCommunication, deleteCommunication,
    authorizeGmail, disconnectGmail, cleanupOrphanedAuthUsers, bulkUpdate2FA,
    twoFactorPolicies, executeSecureAction,
    userPermissionOverrides,
    branchPermissionBoundaries,
    saveBranchPermissionBoundaries,
    isSyncingCloudData,
    syncAllCloudDataToOffline,
    lastCloudSyncTime,
    setUserPermissionOverride,
    setUserPermissionOverridesBatch,
    saveUserDutyPermissions,
  }), [
    advancesError, expensesError, salariesError, stockLedgerError, purchaseOrdersError, fiscalBudgetsError, studentReceiptsError,
    isAdvancesLoading, isExpensesLoading, isStockLedgerLoading, isPurchaseOrdersLoading, isFiscalBudgetsLoading, isStudentReceiptsLoading,
    salariesData,
    updateUserProfile, user, currentUserProfile, currentUserRole, isSuperAdmin, isAdmin, isExecutive, isHeadOffice, excludeDemoRecordsFromAdmin, permissionSettingsStatus, enabledFeatures, rolePermissions, branchRootId, allUsers, safeUsers, safeNonAdminUsers, selectedUserIdForAdmin, setSelectedUserIdForAdmin,
    branches, activeBranchContext, setActiveBranchContext, linkEmployeeToUser, updateBranchPolicy,
    donations, golakCounts, addDonation, updateDonation, deleteDonation, addGolakCount, updateGolakCount, deleteGolakCount,
    rooms, guests, bookings, addRoom, updateRoom, deleteRoom, addGuest, updateGuest, addBooking, updateBooking, deleteBooking,
    vehicles, fuelLogs, vehicleMaintenances, transportRoutes, addVehicle, updateVehicle, deleteVehicle, addFuelLog, deleteFuelLog, addVehicleMaintenance, updateVehicleMaintenance, deleteVehicleMaintenance, addTransportRoute, updateTransportRoute, deleteTransportRoute, assignStudentTransport,
    fiscalBudgets, addFiscalBudget, updateFiscalBudget, deleteFiscalBudget,
    workflowDefinitions, approvalRequests, addWorkflowDefinition, updateWorkflowDefinition, deleteWorkflowDefinition, createApprovalRequest, processApprovalAction, deleteApprovalRequest,
    parties, advances, expenses, bills, purchaseOrders, bankDetails, masterAccountsState, refreshAccounts,
    canApproveSalaryAdvances,
    salaries, employees, salaryStructures, employeeGroups, shifts,
    teamMembers, roles, contractTypes, stockItems, stockCategories, stockLedgerEntries, stores, storeItems, storeLedgerEntries,
    fixedAssets, stationerySets, purchasePermissions,
    keyboardShortcuts,
    biometricData, holidays,
    bankStatementUploads, bankStatementTransactions, cashBookEntries, reconciliationEntries, reconciliationItems,
    notifications, cheques, leaveRequests, staffProfileUpdateRequests, dispatchLetters, receiptLetters, communications, staffDocuments, students, classFees, feeStructures, feeDiscounts, studentReceipts, dailyClosings,
    markNotificationAsRead, deleteNotification, addSystemNotification, saveBiometricData, isLoading, isProfileLoading, isSalariesLoading, isEmployeesLoading,
    saveDailyClosing,
    addParty, updateParty, deleteParty, updateEmployee, deleteEmployee, addEmployeeIncrement, updateEmployeeIncrement, deleteEmployeeIncrement, approveEmployeeIncrement, addAdvance, deleteAdvance, addManualCredit, addOpeningBalanceCredit, deleteManualCredit, clearAllManualCredits, submitDraftsToSummary, updateAdvance, addExpense, updateExpense, updateExpenseStatus, deleteExpense, deleteAllExpenses, lockAllExpenses, unlockAllExpenses, toggleLockExpense, attachBillToExpense, updateBillSupportingDocuments, addStoreReceiptToBill, clearAllUtilizedAmounts, getEntityName, getUserName, getGroupName, getShiftName, addBankDetail, updateBankDetail, deleteBankDetail, addEmployeesBatch, lockAllEmployees, unlockAllEmployees, deleteSalary, updateSalaryStatus, lockSalary, approveAllSalaries, submitAllDraftsForApproval, deleteAllApprovedSalariesForAllUsers, updateAllDraftsToReview, deleteAllDraftSalaries, saveBiometricAttendance, clearBiometricData, updateHolidays, addSalaryStructure, updateSalaryStructure, deleteSalaryStructure, lockAllSalaryStructures, unlockAllSalaryStructures, applyStructureToEmployees, applyGroupToEmployees, applyShiftToEmployees, addEmployeeGroup, updateEmployeeGroup, deleteEmployeeGroup, lockAllEmployeeGroups, unlockAllEmployeeGroups, addShift, updateShift, deleteShift, lockAllShifts, unlockAllShifts, addTeamMember, updateTeamMember, deleteTeamMember, addRole, updateRole, deleteRole, seedDefaultRoles, addContractType, deleteContractType, addStockCategory, updateStockCategory, deleteStockCategory, addStockItem, updateStockItem, deleteStockItem, addStockLedgerEntry, addStore, updateStore, deleteStore, addStoreItem, updateStoreItem, deleteStoreItem, addStoreLedgerEntry, addPurchaseStoreLedgerEntries, addStationerySet, deleteStationerySet, addPurchaseOrder, updatePurchaseOrder, deletePurchaseOrder, addPurchasePermission, updatePurchasePermission, deletePurchasePermission, addBankStatementUpload, deleteBankStatementTransaction, updateBankStatementTransaction, addCashBookEntry, deleteCashBookEntry, updateCashBookEntry, addReconciliationEntry, addCheque, updateCheque, deleteCheque, addLeaveRequest, updateLeaveRequest, deleteLeaveRequest, verifyLeaveRequestByHR, approveLeaveRequestFinal, overrideLeaveRequestByBranch, rejectLeaveRequest, addStaffProfileUpdateRequest, updateStaffProfileUpdateRequest, verifyStaffProfileUpdateRequestByHR, approveStaffProfileUpdateRequestFinal, rejectStaffProfileUpdateRequest, deleteStaffProfileUpdateRequest, addStudentsBatch, updateStudentsBatch, addStudent, updateStudent, addFeeStructure, updateFeeStructure, deleteFeeStructure, addFeeDiscount, updateFeeDiscount, deleteFeeDiscount, addStudentReceipt, addStudentReceiptsBatch, updateStudentReceipt, cancelStudentReceipt, deleteStudentReceipt, addClassFee, updateClassFee, deleteClassFee, addDispatchLetter, updateDispatchLetter, deleteDispatchLetter, addReceiptLetter, deleteReceiptLetter, addStaffDocument, updateStaffDocument, verifyStaffDocument, deleteStaffDocument,
    addFixedAsset, updateFixedAsset, deleteFixedAsset, addAssetMaintenanceLog, disposeFixedAsset,
    addCommunication, updateCommunication, deleteCommunication,
    authorizeGmail, disconnectGmail, cleanupOrphanedAuthUsers, bulkUpdate2FA,
    twoFactorPolicies, executeSecureAction,
    userPermissionOverrides,
    branchPermissionBoundaries,
    saveBranchPermissionBoundaries,
    isSyncingCloudData,
    syncAllCloudDataToOffline,
    lastCloudSyncTime,
    setUserPermissionOverride,
    setUserPermissionOverridesBatch,
    saveUserDutyPermissions,
  ]);

  return (
    <DataContext.Provider value={contextValue}>
      {children}
      <Universal2FADialog
        open={secureModalState.open}
        onOpenChange={(open) => setSecureModalState((prev) => ({ ...prev, open }))}
        actionTitle={secureModalState.title}
        actionDescription={secureModalState.description}
        targetEmail={secureModalState.targetEmail}
        totpSecret={secureModalState.totpSecret}
        onSuccess={secureModalState.onSuccess}
      />
    </DataContext.Provider>
  );
}

const defaultFallbackContext: DataContextType = {
  updateUserProfile: async () => { },
  currentUser: null,
  currentUserProfile: null,
  currentUserRole: 'user',
  isSuperAdmin: false,
  isExecutive: false,
  isHeadOffice: false,
  canApproveSalaryAdvances: false,
  permissionSettingsStatus: 'loading',
  branchRecordStatuses: {
    advances: 'loading',
    expenses: 'loading',
    purchaseOrders: 'loading',
    salaries: 'loading',
    studentReceipts: 'loading',
    stockLedgerEntries: 'loading',
    fiscalBudgets: 'loading',
  },
  enabledFeatures: {},
  rolePermissions: { admin: {}, branch: {} },
  userPermissionOverrides: {},
  branchPermissionBoundaries: {},
  saveBranchPermissionBoundaries: async () => { },
  setUserPermissionOverride: async () => { },
  setUserPermissionOverridesBatch: async () => { },
  saveUserDutyPermissions: async () => { },
  currentBranchId: null,
  allUsers: [],
  safeUsers: [],
  safeNonAdminUsers: [],
  selectedUserIdForAdmin: null,
  setSelectedUserIdForAdmin: () => { },
  branches: [],
  activeBranchContext: null,
  setActiveBranchContext: () => { },
  linkEmployeeToUser: async () => { },
  updateBranchPolicy: async () => { },
  donations: [],
  golakCounts: [],
  addDonation: async () => { },
  updateDonation: async () => { },
  deleteDonation: async () => { },
  addGolakCount: async () => { },
  updateGolakCount: async () => { },
  deleteGolakCount: async () => { },
  rooms: [],
  guests: [],
  bookings: [],
  addRoom: async () => { },
  updateRoom: async () => { },
  deleteRoom: async () => { },
  addGuest: async () => '',
  updateGuest: async () => { },
  addBooking: async () => { },
  updateBooking: async () => { },
  deleteBooking: async () => { },
  vehicles: [],
  fuelLogs: [],
  vehicleMaintenances: [],
  transportRoutes: [],
  addVehicle: async () => { },
  updateVehicle: async () => { },
  deleteVehicle: async () => { },
  addFuelLog: async () => { },
  deleteFuelLog: async () => { },
  addVehicleMaintenance: async () => { },
  updateVehicleMaintenance: async () => { },
  deleteVehicleMaintenance: async () => { },
  addTransportRoute: async () => { },
  updateTransportRoute: async () => { },
  deleteTransportRoute: async () => { },
  assignStudentTransport: async () => { },
  fiscalBudgets: [],
  addFiscalBudget: async () => { },
  updateFiscalBudget: async () => { },
  deleteFiscalBudget: async () => { },
  workflowDefinitions: [],
  approvalRequests: [],
  addWorkflowDefinition: async () => { },
  updateWorkflowDefinition: async () => { },
  deleteWorkflowDefinition: async () => { },
  createApprovalRequest: async () => { },
  processApprovalAction: async () => { },
  deleteApprovalRequest: async () => { },
  parties: [],
  advances: [],
  expenses: [],
  bills: [],
  purchaseOrders: [],
  bankDetails: [],
  accounts: [],
  activeAccounts: [],
  masterBankAccounts: [],
  masterCashAccounts: [],
  masterIncomeLedgers: [],
  masterExpenseLedgers: [],
  masterAdvanceLedgers: [],
  masterSalaryPayableLedgers: [],
  refreshAccounts: () => { },
  salaries: [],
  employees: [],
  salaryStructures: [],
  employeeGroups: [],
  shifts: [],
  teamMembers: [],
  roles: [],
  contractTypes: [],
  stockItems: [],
  stockCategories: [],
  stockLedgerEntries: [],
  stores: [],
  storeItems: [],
  storeLedgerEntries: [],
  fixedAssets: [],
  stationerySets: [],
  purchasePermissions: [],
  keyboardShortcuts: defaultShortcutConfig,
  biometricData: null,
  holidays: null,
  bankStatementUploads: [],
  bankStatementTransactions: [],
  cashBookEntries: [],
  reconciliationEntries: [],
  reconciliationItems: [],
  notifications: [],
  cheques: [],
  leaveRequests: [],
  staffProfileUpdateRequests: [],
  students: [],
  classFees: [],
  feeStructures: [],
  feeDiscounts: [],
  studentReceipts: [],
  dailyClosings: [],
  saveDailyClosing: async () => { },
  dispatchLetters: [],
  receiptLetters: [],
  communications: [],
  staffDocuments: [],
  markNotificationAsRead: async () => { },
  deleteNotification: async () => { },
  addSystemNotification: async () => { },
  saveBiometricData: async () => { },
  isLoading: true,
  isProfileLoading: true,
  isSalariesLoading: true,
  isEmployeesLoading: true,
  addParty: async () => '',
  updateParty: async () => { },
  deleteParty: async () => { },
  updateEmployee: async () => { },
  deleteEmployee: async () => { },
  addEmployeeIncrement: async () => { },
  updateEmployeeIncrement: async () => { },
  deleteEmployeeIncrement: async () => { },
  approveEmployeeIncrement: async () => { },
  addAdvance: async () => '',
  deleteAdvance: async () => { },
  addManualCredit: async () => { },
  addOpeningBalanceCredit: async () => { },
  deleteManualCredit: async () => { },
  clearAllManualCredits: async () => { },
  submitDraftsToSummary: async () => { },
  updateAdvance: async () => { },
  addExpense: async () => { },
  updateExpense: async () => { },
  updateExpenseStatus: async () => { },
  deleteExpense: () => { },
  deleteAllExpenses: async () => { },
  lockAllExpenses: async () => { },
  unlockAllExpenses: async () => { },
  toggleLockExpense: async () => { },
  attachBillToExpense: async () => '',
  updateBillSupportingDocuments: async () => { },
  addStoreReceiptToBill: async () => { },
  clearAllUtilizedAmounts: async () => { },
  getEntityName: () => '',
  getUserName: () => '',
  getGroupName: () => '',
  getShiftName: () => '',
  addBankDetail: async () => '',
  updateBankDetail: async () => { },
  deleteBankDetail: async () => { },
  addEmployeesBatch: async () => { },
  lockAllEmployees: async () => { },
  unlockAllEmployees: async () => { },
  deleteSalary: async () => { },
  updateSalaryStatus: async () => { },
  lockSalary: async () => { },
  approveAllSalaries: async () => { },
  submitAllDraftsForApproval: async () => { },
  deleteAllApprovedSalariesForAllUsers: async () => { },
  updateAllDraftsToReview: async () => { },
  deleteAllDraftSalaries: async () => { },
  saveBiometricAttendance: async () => { },
  clearBiometricData: () => { },
  updateHolidays: async () => { },
  addSalaryStructure: async () => { },
  updateSalaryStructure: async () => { },
  deleteSalaryStructure: async () => { },
  lockAllSalaryStructures: async () => { },
  unlockAllSalaryStructures: async () => { },
  applyStructureToEmployees: async () => { },
  applyGroupToEmployees: async () => { },
  applyShiftToEmployees: async () => { },
  addEmployeeGroup: async () => { },
  updateEmployeeGroup: async () => { },
  deleteEmployeeGroup: async () => { },
  lockAllEmployeeGroups: async () => { },
  unlockAllEmployeeGroups: async () => { },
  addShift: async () => { },
  updateShift: async () => { },
  deleteShift: async () => { },
  lockAllShifts: async () => { },
  unlockAllShifts: async () => { },
  addTeamMember: async () => { },
  updateTeamMember: async () => { },
  deleteTeamMember: async () => { },
  addRole: async () => { },
  updateRole: async () => { },
  deleteRole: async () => { },
  seedDefaultRoles: async () => { },
  addContractType: async () => { },
  deleteContractType: async () => { },
  addStockCategory: async () => { },
  updateStockCategory: async () => { },
  deleteStockCategory: async () => { },
  addStockItem: async () => { },
  updateStockItem: async () => { },
  deleteStockItem: async () => { },
  addStockLedgerEntry: async () => { },
  addStore: async () => { },
  updateStore: async () => { },
  deleteStore: async () => { },
  addStoreItem: async () => { },
  updateStoreItem: async () => { },
  deleteStoreItem: async () => { },
  addStoreLedgerEntry: async () => { },
  addPurchaseStoreLedgerEntries: async () => { },
  addStationerySet: async () => { },
  deleteStationerySet: async () => { },
  addPurchaseOrder: async () => undefined,
  updatePurchaseOrder: async () => { },
  deletePurchaseOrder: async () => { },
  addPurchasePermission: async () => { },
  updatePurchasePermission: async () => { },
  deletePurchasePermission: async () => { },
  addBankStatementUpload: async () => { },
  deleteBankStatementTransaction: async () => { },
  updateBankStatementTransaction: async () => { },
  addCashBookEntry: async () => { },
  deleteCashBookEntry: async () => { },
  updateCashBookEntry: async () => { },
  addReconciliationEntry: async () => { },
  addCheque: async () => { },
  updateCheque: async () => { },
  deleteCheque: async () => { },
  addLeaveRequest: async () => undefined,
  updateLeaveRequest: async () => { },
  deleteLeaveRequest: async () => { },
  verifyLeaveRequestByHR: async () => { },
  approveLeaveRequestFinal: async () => { },
  overrideLeaveRequestByBranch: async () => { },
  rejectLeaveRequest: async () => { },
  addStaffProfileUpdateRequest: async () => undefined,
  updateStaffProfileUpdateRequest: async () => { },
  verifyStaffProfileUpdateRequestByHR: async () => { },
  approveStaffProfileUpdateRequestFinal: async () => { },
  rejectStaffProfileUpdateRequest: async () => { },
  deleteStaffProfileUpdateRequest: async () => { },
  addStudentsBatch: async () => { },
  updateStudentsBatch: async () => { },
  addStudent: async () => '',
  updateStudent: async () => { },
  addFeeStructure: async () => '',
  updateFeeStructure: async () => { },
  deleteFeeStructure: async () => { },
  addFeeDiscount: async () => { },
  updateFeeDiscount: async () => { },
  deleteFeeDiscount: async () => { },
  addStudentReceipt: async () => undefined,
  addStudentReceiptsBatch: async () => { },
  updateStudentReceipt: async () => { },
  cancelStudentReceipt: async () => { },
  deleteStudentReceipt: async () => { },
  addClassFee: async () => { },
  updateClassFee: async () => { },
  deleteClassFee: async () => { },
  addDispatchLetter: async () => { },
  updateDispatchLetter: async () => { },
  deleteDispatchLetter: async () => { },
  addReceiptLetter: async () => { },
  deleteReceiptLetter: async () => { },
  addStaffDocument: async () => { },
  updateStaffDocument: async () => { },
  verifyStaffDocument: async () => { },
  deleteStaffDocument: async () => { },
  addFixedAsset: async () => { },
  updateFixedAsset: async () => { },
  deleteFixedAsset: async () => { },
  addAssetMaintenanceLog: async () => { },
  disposeFixedAsset: async () => { },
  addCommunication: async () => { },
  updateCommunication: async () => { },
  deleteCommunication: async () => { },
  authorizeGmail: async () => { },
  disconnectGmail: async () => { },
  cleanupOrphanedAuthUsers: async () => ({ success: true }),
  bulkUpdate2FA: async () => ({ success: true, count: 0 }),
  twoFactorPolicies: defaultTwoFactorPolicyTree,
  executeSecureAction: async () => { },
  isSyncingCloudData: false,
  syncAllCloudDataToOffline: async () => 0,
  lastCloudSyncTime: null,
};

export function useData() {
  const context = React.useContext(DataContext);
  if (context === undefined) {
    return defaultFallbackContext;
  }
  return context;
}
