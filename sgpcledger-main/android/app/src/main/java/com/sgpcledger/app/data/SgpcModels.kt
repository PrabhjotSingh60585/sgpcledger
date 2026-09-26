package com.sgpcledger.app.data

import java.util.UUID

// --- User & Branch Management ---

data class UserProfile(
    val uid: String = UUID.randomUUID().toString(),
    val name: String = "Admin User",
    val email: String = "admin@sgpc.org",
    val phone: String = "+91 98765 43210",
    val role: String = "superadmin", // superadmin, branch, hr, payroll_officer, user
    val designation: String = "Chief Accountant",
    val employeeId: String = "EMP-001",
    val branchId: String = "BR-MAIN",
    val branchName: String = "Main Administrative Office",
    val status: String = "active",
    val photoURL: String? = null,
    val selectedTheme: String = "theme-blue"
)

data class Role(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val description: String,
    val permissions: List<String> = emptyList(),
    val branchId: String = "BR-MAIN"
)

data class Branch(
    val id: String = UUID.randomUUID().toString(),
    val branchId: String,
    val branchName: String,
    val branchType: String, // Gurdwara, Hospital, School/College, Section Office, Store Depot
    val contactEmail: String = "",
    val contactPhone: String = "",
    val headOfBranch: String = "",
    val maxCashInHandLimit: Double = 50000.0,
    val monthlyDisbursementBudget: Double = 500000.0,
    val status: String = "active" // active, suspended, closed
)

// --- Party & Chart of Accounts ---

data class Party(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val type: String, // Staff, Vendor, Department, School, College, Budget Head, Grant
    val branchId: String = "BR-MAIN",
    val email: String = "",
    val phoneNumber: String = "",
    val nature: String = "Expense", // Income, Expense
    val preapprovedAmount: Double = 0.0,
    val utilizedAmount: Double = 0.0,
    val isLocked: Boolean = false,
    val status: String = "Approved" // Pending, Approved, Rejected
)

data class AccountHead(
    val id: String = UUID.randomUUID().toString(),
    val code: String,
    val name: String,
    val category: String, // Asset, Liability, Capital, Income, Expense
    val balance: Double = 0.0,
    val description: String = ""
)

data class JournalEntry(
    val id: String = UUID.randomUUID().toString(),
    val voucherNo: String,
    val date: String,
    val accountHeadId: String,
    val accountHeadName: String,
    val type: String, // Debit, Credit
    val amount: Double,
    val narration: String,
    val branchId: String = "BR-MAIN"
)

// --- Advances, Expenses & Vouchers ---

data class Advance(
    val id: String = UUID.randomUUID().toString(),
    val requestId: String = "ADV-${System.currentTimeMillis() % 10000}",
    val partyId: String,
    val partyName: String = "",
    val date: String,
    val budget: String = "General Budget",
    val description: String,
    val amount: Double,
    val approvedAmount: Double = amount,
    val adjustedAmount: Double = 0.0,
    val status: String = "Approved", // Draft, Pending, Approved, Rejected, Closed
    val type: String = "advance", // advance, manual_credit, arrears
    val branchId: String = "BR-MAIN"
)

data class Expense(
    val id: String = UUID.randomUUID().toString(),
    val billNo: String = "BILL-${System.currentTimeMillis() % 10000}",
    val partyId: String,
    val partyName: String = "",
    val date: String,
    val description: String,
    val amount: Double,
    val billStatus: String = "Passed Bill", // Passed Bill, Unpassed Bill
    val paymentMode: String = "Bank", // Bank, Cash, To be Paid
    val status: String = "Approved", // Draft, With Storekeeper, With Accountant, Approved, Rejected
    val firmName: String = "",
    val createdBy: String = "System Admin",
    val branchId: String = "BR-MAIN"
)

// --- Purchase Orders & Store Receiving ---

data class PoItem(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val quantity: Int,
    val estimatedAmount: Double,
    val rate: Double = 0.0
)

data class PurchaseOrder(
    val id: String = UUID.randomUUID().toString(),
    val poNumber: String = "PO-${System.currentTimeMillis() % 10000}",
    val purpose: String,
    val createdAt: String,
    val createdBy: String = "Admin",
    val items: List<PoItem> = emptyList(),
    val totalAmount: Double = items.sumOf { it.estimatedAmount },
    val status: String = "Pending", // Draft, Submitted, Approved by Branch, With Store, Paid, Closed
    val branchId: String = "BR-MAIN",
    val vendorName: String = ""
)

// --- Salary Desk & Payroll ---

data class EarningComponent(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val value: Double,
    val calculationType: String = "Fixed" // Fixed, Percentage
)

data class DeductionComponent(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val value: Double,
    val calculationType: String = "Fixed" // Fixed, Percentage
)

data class SalaryStructure(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val paymentMode: String = "Fully SGPC Paid", // Fully SGPC Paid, Grant-in-Aid, Bill Mukta
    val earnings: List<EarningComponent> = emptyList(),
    val deductions: List<DeductionComponent> = emptyList(),
    val isActive: Boolean = true
)

data class Employee(
    val id: String = UUID.randomUUID().toString(),
    val employeeId: String,
    val name: String,
    val designation: String,
    val contractType: String, // Regular, Contract, 89 Days, Part-Time
    val amount: Double, // Base pay
    val status: String = "Active",
    val allowedCL: Int = 12,
    val allowedML: Int = 10,
    val branchId: String = "BR-MAIN",
    val bankAccount: String = "",
    val ifscCode: String = ""
)

data class SalarySlip(
    val id: String = UUID.randomUUID().toString(),
    val employeeId: String,
    val employeeName: String,
    val designation: String,
    val month: Int,
    val year: Int,
    val totalDays: Int = 30,
    val payableDays: Int = 30,
    val basicSalary: Double,
    val hra: Double = 0.0,
    val da: Double = 0.0,
    val medicalAllowance: Double = 0.0,
    val grossSalary: Double,
    val epfDeduction: Double = 0.0,
    val esiDeduction: Double = 0.0,
    val tdsDeduction: Double = 0.0,
    val netSalary: Double,
    val status: String = "Approved" // draft, review, submitted, approved
)

data class Increment(
    val id: String = UUID.randomUUID().toString(),
    val employeeId: String,
    val employeeName: String,
    val date: String,
    val previousAmount: Double,
    val newAmount: Double,
    val category: String = "Annual Increment", // Annual Increment, Promotion, Pay Scale Revision
    val orderNumber: String = ""
)

// --- HR, Leaves & Attendance ---

data class LeaveRequest(
    val id: String = UUID.randomUUID().toString(),
    val employeeId: String,
    val employeeName: String,
    val startDate: String,
    val endDate: String,
    val type: String, // CL, ML, LWP, OD
    val reason: String,
    val status: String = "Pending", // Pending, HR_Verified, Approved, Rejected
    val requestedBy: String = "Employee",
    val daysCount: Int = 1
)

data class BiometricRecord(
    val employeeId: String,
    val name: String,
    val date: String,
    val inTime: String = "09:00 AM",
    val outTime: String = "05:00 PM",
    val workHours: String = "8.0 hrs",
    val status: String = "P" // P, HD, CL, ML, LWP, WO
)

data class EightyNineDayCycle(
    val cycleNumber: Int,
    val startDate: String,
    val endDate: String,
    val breakStartDate: String,
    val breakEndDate: String,
    val status: String = "Active" // Active, In Break, Completed
)

data class HolidayItem(
    val id: String = UUID.randomUUID().toString(),
    val date: String,
    val name: String,
    val category: String // punjab_govt, sgpc, institutional
)

// --- Cheques & BRS ---

data class ChequeEntry(
    val id: String = UUID.randomUUID().toString(),
    val chequeNumber: String,
    val issueDate: String,
    val bankAccount: String,
    val partyName: String,
    val amount: Double,
    val status: String = "Pending" // Pending, Cleared, Bounced, Cancelled
)

data class BrsRecord(
    val id: String = UUID.randomUUID().toString(),
    val date: String,
    val bankAccount: String,
    val cashbookBalance: Double,
    val bankBalance: Double,
    val unclearedChequesTotal: Double,
    val status: String = "Reconciled"
)

data class BankDetail(
    val id: String = UUID.randomUUID().toString(),
    val bankName: String,
    val accountHolderName: String,
    val accountNumber: String,
    val ifscCode: String
)

// --- Budgets & Grants ---

data class BudgetItem(
    val id: String = UUID.randomUUID().toString(),
    val headName: String,
    val allocatedAmount: Double,
    val spentAmount: Double = 0.0,
    val remainingAmount: Double = allocatedAmount - spentAmount
)

data class GrantAllocation(
    val id: String = UUID.randomUUID().toString(),
    val grantName: String,
    val sanctioningAuthority: String,
    val totalGrantAmount: Double,
    val utilizedAmount: Double = 0.0,
    val status: String = "Active"
)

data class PurchasePermission(
    val id: String = UUID.randomUUID().toString(),
    val grantId: String,
    val grantName: String,
    val permissionDate: String,
    val totalAmount: Double,
    val status: String = "Approved"
)

// --- Fixed Assets & Inventory ---

data class FixedAsset(
    val id: String = UUID.randomUUID().toString(),
    val assetTag: String,
    val name: String,
    val category: String, // Land, Machinery, Furniture, Vehicles, IT Equipment
    val location: String,
    val purchaseDate: String,
    val purchaseCost: Double,
    val depreciationMethod: String = "Straight Line (SLM)",
    val status: String = "Active / In Use"
)

data class MaintenanceRecord(
    val id: String = UUID.randomUUID().toString(),
    val assetTag: String,
    val date: String,
    val type: String, // Preventive, Repair, Overhaul
    val cost: Double,
    val notes: String
)

data class StockItem(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val category: String,
    val quantity: Int,
    val unit: String = "Pcs",
    val reorderLevel: Int = 10
)

// --- Fleet & Dispatch Letters ---

data class FleetVehicle(
    val id: String = UUID.randomUUID().toString(),
    val vanNumber: String,
    val routeNo: String,
    val driverName: String,
    val monthlyCost: Double,
    val status: String = "Active"
)

data class DispatchLetter(
    val id: String = UUID.randomUUID().toString(),
    val dispatchNo: String,
    val date: String,
    val recipient: String,
    val subject: String,
    val content: String,
    val language: String = "English" // English, Punjabi
)

// --- Audit & Notifications ---

data class AuditLogEntry(
    val id: String = UUID.randomUUID().toString(),
    val timestamp: String,
    val userEmail: String,
    val action: String,
    val resource: String,
    val success: Boolean = true
)

data class NotificationItem(
    val id: String = UUID.randomUUID().toString(),
    val title: String,
    val message: String,
    val type: String = "info",
    val timestamp: String,
    val isRead: Boolean = false
)

// --- Sarai, Golak & Specialized Operations ---

data class SaraiRoom(
    val id: String = UUID.randomUUID().toString(),
    val roomNumber: String,
    val saraiName: String = "Sri Guru Ram Das Sarai",
    val roomType: String = "AC Deluxe",
    val status: String = "Available" // Available, Occupied, Maintenance
)

data class GuestBooking(
    val id: String = UUID.randomUUID().toString(),
    val guestName: String,
    val roomNumber: String,
    val checkInDate: String,
    val checkOutDate: String,
    val identityProof: String = "Aadhaar Card",
    val status: String = "Checked In"
)

data class GolakCountEntry(
    val id: String = UUID.randomUUID().toString(),
    val date: String,
    val location: String = "Darbar Sahib Main Golak",
    val totalAmount: Double,
    val notes: String = "Counted by Treasury Committee"
)

data class FuelLogEntry(
    val id: String = UUID.randomUUID().toString(),
    val vanNumber: String,
    val date: String,
    val liters: Double,
    val cost: Double
)

data class StationerySet(
    val id: String = UUID.randomUUID().toString(),
    val name: String,
    val targetClass: String = "Standard 10",
    val itemDetails: String = "Textbooks, Notebooks, Drawing Kit",
    val price: Double
)
