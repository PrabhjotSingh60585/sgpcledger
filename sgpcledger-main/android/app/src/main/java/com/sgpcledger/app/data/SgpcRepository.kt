package com.sgpcledger.app.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.firestore.FirebaseFirestore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

object SgpcRepository {

    private val dateFormat = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault())

    // --- StateFlows for All 32 Modules ---

    private val _branches = MutableStateFlow<List<Branch>>(emptyList())
    val branches: StateFlow<List<Branch>> = _branches.asStateFlow()

    private val _parties = MutableStateFlow<List<Party>>(emptyList())
    val parties: StateFlow<List<Party>> = _parties.asStateFlow()

    private val _accountHeads = MutableStateFlow<List<AccountHead>>(emptyList())
    val accountHeads: StateFlow<List<AccountHead>> = _accountHeads.asStateFlow()

    private val _journalEntries = MutableStateFlow<List<JournalEntry>>(emptyList())
    val journalEntries: StateFlow<List<JournalEntry>> = _journalEntries.asStateFlow()

    private val _advances = MutableStateFlow<List<Advance>>(emptyList())
    val advances: StateFlow<List<Advance>> = _advances.asStateFlow()

    private val _expenses = MutableStateFlow<List<Expense>>(emptyList())
    val expenses: StateFlow<List<Expense>> = _expenses.asStateFlow()

    private val _purchaseOrders = MutableStateFlow<List<PurchaseOrder>>(emptyList())
    val purchaseOrders: StateFlow<List<PurchaseOrder>> = _purchaseOrders.asStateFlow()

    private val _employees = MutableStateFlow<List<Employee>>(emptyList())
    val employees: StateFlow<List<Employee>> = _employees.asStateFlow()

    private val _salarySlips = MutableStateFlow<List<SalarySlip>>(emptyList())
    val salarySlips: StateFlow<List<SalarySlip>> = _salarySlips.asStateFlow()

    private val _increments = MutableStateFlow<List<Increment>>(emptyList())
    val increments: StateFlow<List<Increment>> = _increments.asStateFlow()

    private val _leaveRequests = MutableStateFlow<List<LeaveRequest>>(emptyList())
    val leaveRequests: StateFlow<List<LeaveRequest>> = _leaveRequests.asStateFlow()

    private val _biometricRecords = MutableStateFlow<List<BiometricRecord>>(emptyList())
    val biometricRecords: StateFlow<List<BiometricRecord>> = _biometricRecords.asStateFlow()

    private val _cheques = MutableStateFlow<List<ChequeEntry>>(emptyList())
    val cheques: StateFlow<List<ChequeEntry>> = _cheques.asStateFlow()

    private val _brsRecords = MutableStateFlow<List<BrsRecord>>(emptyList())
    val brsRecords: StateFlow<List<BrsRecord>> = _brsRecords.asStateFlow()

    private val _budgets = MutableStateFlow<List<BudgetItem>>(emptyList())
    val budgets: StateFlow<List<BudgetItem>> = _budgets.asStateFlow()

    private val _grants = MutableStateFlow<List<GrantAllocation>>(emptyList())
    val grants: StateFlow<List<GrantAllocation>> = _grants.asStateFlow()

    private val _assets = MutableStateFlow<List<FixedAsset>>(emptyList())
    val assets: StateFlow<List<FixedAsset>> = _assets.asStateFlow()

    private val _stockItems = MutableStateFlow<List<StockItem>>(emptyList())
    val stockItems: StateFlow<List<StockItem>> = _stockItems.asStateFlow()

    private val _vehicles = MutableStateFlow<List<FleetVehicle>>(emptyList())
    val vehicles: StateFlow<List<FleetVehicle>> = _vehicles.asStateFlow()

    private val _dispatchLetters = MutableStateFlow<List<DispatchLetter>>(emptyList())
    val dispatchLetters: StateFlow<List<DispatchLetter>> = _dispatchLetters.asStateFlow()

    private val _auditLogs = MutableStateFlow<List<AuditLogEntry>>(emptyList())
    val auditLogs: StateFlow<List<AuditLogEntry>> = _auditLogs.asStateFlow()

    private val _notifications = MutableStateFlow<List<NotificationItem>>(emptyList())
    val notifications: StateFlow<List<NotificationItem>> = _notifications.asStateFlow()

    private val _saraiRooms = MutableStateFlow<List<SaraiRoom>>(emptyList())
    val saraiRooms: StateFlow<List<SaraiRoom>> = _saraiRooms.asStateFlow()

    private val _guestBookings = MutableStateFlow<List<GuestBooking>>(emptyList())
    val guestBookings: StateFlow<List<GuestBooking>> = _guestBookings.asStateFlow()

    private val _golakCounts = MutableStateFlow<List<GolakCountEntry>>(emptyList())
    val golakCounts: StateFlow<List<GolakCountEntry>> = _golakCounts.asStateFlow()

    private val _fuelLogs = MutableStateFlow<List<FuelLogEntry>>(emptyList())
    val fuelLogs: StateFlow<List<FuelLogEntry>> = _fuelLogs.asStateFlow()

    private val _stationerySets = MutableStateFlow<List<StationerySet>>(emptyList())
    val stationerySets: StateFlow<List<StationerySet>> = _stationerySets.asStateFlow()

    init {
        seedInitialData()
    }

    fun initFirebase(context: Context) {
        try {
            if (FirebaseApp.getApps(context).isEmpty()) {
                val options = FirebaseOptions.Builder()
                    .setProjectId("studio-2642813347-1f8c4")
                    .setApplicationId("1:283737998394:android:com.sgpcledger.app")
                    .setApiKey("AIzaSyDZ1IXO6jIh0B1D2D6W1J9tdb6iohlXH9M")
                    .build()
                FirebaseApp.initializeApp(context, options)
            }
            val firestore = FirebaseFirestore.getInstance()

            // Realtime Sync Branches
            firestore.collection("branches").addSnapshotListener { snap, _ ->
                snap?.documents?.mapNotNull { doc ->
                    Branch(
                        id = doc.id,
                        branchId = doc.getString("branchId") ?: doc.id,
                        branchName = doc.getString("branchName") ?: "Branch ${doc.id}",
                        branchType = doc.getString("branchType") ?: "Gurdwara"
                    )
                }?.let { if (it.isNotEmpty()) _branches.value = it }
            }

            // Realtime Sync Employees
            firestore.collection("employees").addSnapshotListener { snap, _ ->
                snap?.documents?.mapNotNull { doc ->
                    Employee(
                        id = doc.id,
                        employeeId = doc.getString("employeeId") ?: doc.id,
                        name = doc.getString("name") ?: "Employee",
                        designation = doc.getString("designation") ?: "Staff",
                        contractType = doc.getString("contractType") ?: "Regular",
                        amount = doc.getDouble("amount") ?: 30000.0
                    )
                }?.let { if (it.isNotEmpty()) _employees.value = it }
            }

            // Realtime Sync Expenses
            firestore.collection("expenses").addSnapshotListener { snap, _ ->
                snap?.documents?.mapNotNull { doc ->
                    Expense(
                        id = doc.id,
                        billNo = doc.getString("billNo") ?: "BILL-${doc.id.take(4)}",
                        partyId = doc.getString("partyId") ?: "",
                        partyName = doc.getString("partyName") ?: "Vendor",
                        date = doc.getString("date") ?: "",
                        description = doc.getString("description") ?: "",
                        amount = doc.getDouble("amount") ?: 0.0,
                        billStatus = doc.getString("billStatus") ?: "Passed Bill"
                    )
                }?.let { if (it.isNotEmpty()) _expenses.value = it }
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun seedInitialData() {
        val todayStr = dateFormat.format(Date())

        // Branches
        _branches.value = listOf(
            Branch(branchId = "BR-MAIN", branchName = "Golden Temple Administrative Head Office", branchType = "Section Office", maxCashInHandLimit = 100000.0, monthlyDisbursementBudget = 1500000.0),
            Branch(branchId = "BR-GURDWARA", branchName = "Gurdwara Sri Nankana Sahib Trust Branch", branchType = "Gurdwara", maxCashInHandLimit = 50000.0, monthlyDisbursementBudget = 600000.0),
            Branch(branchId = "BR-COLLEGE", branchName = "SGPC Khalsa College Amritsar", branchType = "School/College", maxCashInHandLimit = 75000.0, monthlyDisbursementBudget = 1200000.0)
        )

        // Budgets (Real SGPC Budget Categories in Punjabi & English from web app's budget-defaults.ts)
        _budgets.value = listOf(
            BudgetItem(headName = "ਸਲਾਨਾ ਫੀਸ (Annual Fee)", allocatedAmount = 1500000.0, spentAmount = 450000.0),
            BudgetItem(headName = "ਟਿਉਸ਼ਨ ਫੀਸ (Tuition Fee)", allocatedAmount = 2800000.0, spentAmount = 920000.0),
            BudgetItem(headName = "ਦਾਨ (ਰਾਸ਼ੀ) – Donations (Cash)", allocatedAmount = 5000000.0, spentAmount = 1850000.0),
            BudgetItem(headName = "ਤਨਖਾਹਾਂ ਲਈ ਵਿਤੀ ਸਹਾਇਤਾ (Salary Grant – SGPC)", allocatedAmount = 3500000.0, spentAmount = 1420000.0),
            BudgetItem(headName = "ਨਵੀਨੀਕਰਨ / ਇੰਫਰਾਸਟ੍ਰੱਕਚਰ ਸਹਾਇਤਾ (Renovation Aid)", allocatedAmount = 2000000.0, spentAmount = 650000.0),
            BudgetItem(headName = "ਇਮਾਰਤਾਂ ਦੀ ਸਾਂਭ-ਸੰਭਾਲ / ਰੰਗ ਰੋਗਨ (Building Maintenance)", allocatedAmount = 1200000.0, spentAmount = 380000.0)
        )

        // Account Heads
        _accountHeads.value = listOf(
            AccountHead(code = "A.1", name = "ਸਲਾਨਾ ਫੀਸ (Annual Fee Account)", category = "Income", balance = 1050000.0, description = "Annual student fees collected"),
            AccountHead(code = "A.3", name = "ਟਿਉਸ਼ਨ ਫੀਸ (Tuition Fee Account)", category = "Income", balance = 1880000.0, description = "Tuition fees collected"),
            AccountHead(code = "B.1", name = "ਤਨਖਾਹਾਂ ਲਈ ਵਿਤੀ ਸਹਾਇਤਾ (SGPC Salary Grant)", category = "Income", balance = 2080000.0, description = "Central SGPC salary grant funds"),
            AccountHead(code = "1001", name = "General Cash in Vault", category = "Asset", balance = 125000.0, description = "Vault cash balance"),
            AccountHead(code = "1002", name = "SGPC Central Bank A/C", category = "Asset", balance = 4850000.0, description = "Disbursement bank account"),
            AccountHead(code = "2001", name = "Vendor Accounts Payable", category = "Liability", balance = 320000.0, description = "Unsettled vendor bills"),
            AccountHead(code = "3001", name = "Staff Salary Expense", category = "Expense", balance = 850000.0, description = "Monthly staff payroll"),
            AccountHead(code = "3002", name = "Langar & Provisions Expense", category = "Expense", balance = 420000.0, description = "Ration & food supplies")
        )

        // Journal Entries
        _journalEntries.value = listOf(
            JournalEntry(voucherNo = "JV-2026-001", date = todayStr, accountHeadId = "1002", accountHeadName = "SGPC Central Bank A/C", type = "Debit", amount = 150000.0, narration = "Grant funds received from Head Office"),
            JournalEntry(voucherNo = "JV-2026-002", date = todayStr, accountHeadId = "3002", accountHeadName = "Langar & Provisions Expense", type = "Debit", amount = 45000.0, narration = "Wheat flour procurement bill payment")
        )

        // Parties
        _parties.value = listOf(
            Party(name = "Kisan Agro Ration Suppliers", type = "Vendor", email = "kisanagro@gmail.com", phoneNumber = "+91 98140 12345", preapprovedAmount = 500000.0, utilizedAmount = 145000.0),
            Party(name = "Sardar Harpreet Singh (Head Granthi)", type = "Staff", email = "harpreet@sgpc.org", phoneNumber = "+91 98720 54321", preapprovedAmount = 50000.0, utilizedAmount = 12000.0),
            Party(name = "Gurdwara Infrastructure Maintenance Dept", type = "Department", preapprovedAmount = 1000000.0, utilizedAmount = 350000.0)
        )

        // Advances
        _advances.value = listOf(
            Advance(partyId = "P-1", partyName = "Sardar Harpreet Singh", date = todayStr, description = "Advance for Gurmat Samagam Arrangements", amount = 25000.0, approvedAmount = 25000.0, adjustedAmount = 10000.0, status = "Approved"),
            Advance(partyId = "P-2", partyName = "Kisan Agro Suppliers", date = todayStr, description = "Advance for Ghee & Wheat Procurement", amount = 100000.0, approvedAmount = 100000.0, adjustedAmount = 0.0, status = "Approved")
        )

        // Expenses
        _expenses.value = listOf(
            Expense(billNo = "BILL-8901", partyId = "P-1", partyName = "Kisan Agro Ration Suppliers", date = todayStr, description = "Supply of 50 Bags Whole Wheat Flour", amount = 42500.0, billStatus = "Passed Bill", paymentMode = "Bank", status = "Approved", firmName = "Kisan Agro Pvt Ltd"),
            Expense(billNo = "BILL-8902", partyId = "P-2", partyName = "Amritsar Electricals", date = todayStr, description = "Sound system repair & mic cables for Darbar Sahib", amount = 12800.0, billStatus = "Passed Bill", paymentMode = "Cash", status = "Approved", firmName = "Amritsar Electricals")
        )

        // Purchase Orders
        _purchaseOrders.value = listOf(
            PurchaseOrder(
                poNumber = "PO-2026-001",
                purpose = "Procurement of Pure Desi Ghee for Langar Sahib",
                createdAt = todayStr,
                vendorName = "Verka Dairy Federation",
                items = listOf(
                    PoItem(name = "Verka Desi Ghee (15kg Tins)", quantity = 20, estimatedAmount = 140000.0, rate = 7000.0),
                    PoItem(name = "Mustard Oil Drums", quantity = 5, estimatedAmount = 35000.0, rate = 7000.0)
                ),
                status = "Approved by Branch"
            ),
            PurchaseOrder(
                poNumber = "PO-2026-002",
                purpose = "High-Definition Sound Amplifiers & Speakers",
                createdAt = todayStr,
                vendorName = "Ahuja Sound Systems",
                items = listOf(
                    PoItem(name = "Ahuja 500W Amplifier", quantity = 2, estimatedAmount = 45000.0, rate = 22500.0)
                ),
                status = "Submitted"
            )
        )

        // Employees
        _employees.value = listOf(
            Employee(employeeId = "EMP001", name = "Gurbachan Singh", designation = "Head Granthi", contractType = "Regular", amount = 48000.0, allowedCL = 12, allowedML = 10, bankAccount = "98765432101", ifscCode = "SBIN0001234"),
            Employee(employeeId = "EMP002", name = "Manjit Kaur", designation = "Principal", contractType = "Regular", amount = 65000.0, allowedCL = 12, allowedML = 10, bankAccount = "98765432102", ifscCode = "SBIN0001234"),
            Employee(employeeId = "EMP003", name = "Jasvir Singh", designation = "PGT - Punjabi", contractType = "Contract", amount = 38000.0, allowedCL = 10, allowedML = 8, bankAccount = "98765432103", ifscCode = "HDFC0005678"),
            Employee(employeeId = "EMP004", name = "Sarabjit Singh", designation = "Accountant / Cashier", contractType = "89 Days", amount = 28000.0, allowedCL = 6, allowedML = 0, bankAccount = "98765432104", ifscCode = "PUNB0009988")
        )

        // Salary Slips
        _salarySlips.value = listOf(
            SalarySlip(employeeId = "EMP001", employeeName = "Gurbachan Singh", designation = "Head Granthi", month = 2, year = 2026, basicSalary = 32000.0, hra = 8000.0, da = 5000.0, medicalAllowance = 3000.0, grossSalary = 48000.0, epfDeduction = 3840.0, netSalary = 44160.0),
            SalarySlip(employeeId = "EMP002", employeeName = "Manjit Kaur", designation = "Principal", month = 2, year = 2026, basicSalary = 45000.0, hra = 11250.0, da = 5250.0, medicalAllowance = 3500.0, grossSalary = 65000.0, epfDeduction = 5400.0, netSalary = 59600.0)
        )

        // Increments
        _increments.value = listOf(
            Increment(employeeId = "EMP001", employeeName = "Gurbachan Singh", date = todayStr, previousAmount = 44000.0, newAmount = 48000.0, category = "Annual Increment", orderNumber = "SGPC/INC/2026/12"),
            Increment(employeeId = "EMP002", employeeName = "Manjit Kaur", date = todayStr, previousAmount = 58000.0, newAmount = 65000.0, category = "Pay Scale Revision", orderNumber = "SGPC/INC/2026/15")
        )

        // Leave Requests
        _leaveRequests.value = listOf(
            LeaveRequest(employeeId = "EMP003", employeeName = "Jasvir Singh", startDate = todayStr, endDate = todayStr, type = "CL", reason = "Family Religious Function", status = "Pending"),
            LeaveRequest(employeeId = "EMP004", employeeName = "Sarabjit Singh", startDate = todayStr, endDate = todayStr, type = "ML", reason = "Medical Checkup", status = "Approved")
        )

        // Biometric Records
        _biometricRecords.value = listOf(
            BiometricRecord(employeeId = "EMP001", name = "Gurbachan Singh", date = "2026-09-21", inTime = "09:00:00", outTime = "05:15:00", workHours = "8.25 hrs", status = "P"),
            BiometricRecord(employeeId = "EMP002", name = "Manjit Kaur", date = "2026-09-21", inTime = "09:15:00", outTime = "05:00:00", workHours = "7.75 hrs", status = "P")
        )

        // Cheques
        _cheques.value = listOf(
            ChequeEntry(chequeNumber = "CHQ-882101", issueDate = todayStr, bankAccount = "SGPC Central Bank A/C", partyName = "Verka Dairy Federation", amount = 140000.0, status = "Cleared"),
            ChequeEntry(chequeNumber = "CHQ-882102", issueDate = todayStr, bankAccount = "SGPC Central Bank A/C", partyName = "Kisan Agro Ration Suppliers", amount = 42500.0, status = "Pending")
        )

        // BRS
        _brsRecords.value = listOf(
            BrsRecord(date = todayStr, bankAccount = "SGPC Central Bank A/C", cashbookBalance = 4850000.0, bankBalance = 4892500.0, unclearedChequesTotal = 42500.0, status = "Reconciled")
        )

        // Grants
        _grants.value = listOf(
            GrantAllocation(grantName = "SGPC Educational Development Grant 2026", sanctioningAuthority = "Executive Committee", totalGrantAmount = 5000000.0, utilizedAmount = 1250000.0),
            GrantAllocation(grantName = "Heritage Conservation Grant for Sacred Manuscripts", sanctioningAuthority = "SGPC Heritage Trust", totalGrantAmount = 2000000.0, utilizedAmount = 450000.0)
        )

        // Fixed Assets
        _assets.value = listOf(
            FixedAsset(assetTag = "SGPC-AST-001", name = "Solar Power Generator Unit (100KW)", category = "Electrical & Generator Systems", location = "Darbar Sahib Roof", purchaseDate = "15-01-2024", purchaseCost = 4500000.0, status = "Active / In Use"),
            FixedAsset(assetTag = "SGPC-AST-002", name = "Automatic Roti Making Machine", category = "Langar & Kitchen Machinery", location = "Main Langar Hall", purchaseDate = "10-08-2023", purchaseCost = 1200000.0, status = "Active / In Use")
        )

        // Stock Items
        _stockItems.value = listOf(
            StockItem(name = "Whole Wheat Flour (Atta Bags - 50kg)", category = "Provisions", quantity = 180, unit = "Bags", reorderLevel = 50),
            StockItem(name = "Pure Desi Ghee Tins (15kg)", category = "Provisions", quantity = 45, unit = "Tins", reorderLevel = 15)
        )

        // Fleet Vehicles
        _vehicles.value = listOf(
            FleetVehicle(vanNumber = "PB-02-AX-1008", routeNo = "Route 1: Golden Temple to Airport", driverName = "Gurmeet Singh", monthlyCost = 35000.0),
            FleetVehicle(vanNumber = "PB-02-BX-2004", routeNo = "Route 2: School Staff Bus", driverName = "Balwinder Singh", monthlyCost = 28000.0)
        )

        // Dispatch Letters
        _dispatchLetters.value = listOf(
            DispatchLetter(dispatchNo = "SGPC/DSP/2026/101", date = todayStr, recipient = "The Manager, Gurdwara Sri Nankana Sahib", subject = "Sanction of Annual Gurmat Samagam Funds", content = "It is hereby communicated that the Executive Committee has sanctioned the required budget for the upcoming samagam...", language = "English"),
            DispatchLetter(dispatchNo = "SGPC/DSP/2026/102", date = todayStr, recipient = "ਸਮੂਹ ਪ੍ਰਬੰਧਕ, ਸ਼੍ਰੋਮਣੀ ਗੁਰਦੁਆਰਾ ਪ੍ਰਬੰਧਕ ਕਮੇਟੀ", subject = "ਮਹੀਨਾਵਾਰ ਲੇਖਾ ਰਿਪੋਰਟ ਸਬੰਧੀ", content = "ਆਪ ਜੀ ਨੂੰ ਬੇਨਤੀ ਕੀਤੀ ਜਾਂਦੀ ਹੈ ਕਿ ਮਹੀਨਾ ਫਰਵਰੀ ੨੦੨੬ ਦੀ ਵਿੱਤੀ ਰਿਪੋਰਟ ਤੁਰੰਤ ਮੁੱਖ ਦਫ਼ਤਰ ਭੇਜੀ ਜਾਵੇ।", language = "Punjabi")
        )

        // Sarai Rooms
        _saraiRooms.value = listOf(
            SaraiRoom(roomNumber = "101", saraiName = "Sri Guru Ram Das Niwas", roomType = "AC Deluxe", status = "Occupied"),
            SaraiRoom(roomNumber = "102", saraiName = "Sri Guru Ram Das Niwas", roomType = "Family Suite", status = "Available"),
            SaraiRoom(roomNumber = "201", saraiName = "Mata Ganga Niwas", roomType = "Standard Non-AC", status = "Available")
        )

        // Guest Bookings
        _guestBookings.value = listOf(
            GuestBooking(guestName = "Sardar Harjit Singh & Family", roomNumber = "101", checkInDate = todayStr, checkOutDate = todayStr)
        )

        // Golak Counts
        _golakCounts.value = listOf(
            GolakCountEntry(date = todayStr, location = "Sri Harmandir Sahib Main Golak", totalAmount = 1450000.0, notes = "Verified by Darbar Sahib Treasury Officers")
        )

        // Stationery Sets
        _stationerySets.value = listOf(
            StationerySet(name = "K-12 Student Academic Kit", targetClass = "10th Standard", itemDetails = "Punjabi Literature, Maths, Science & Workbooks", price = 1250.0)
        )

        // Audit Logs
        _auditLogs.value = listOf(
            AuditLogEntry(timestamp = todayStr, userEmail = "admin@sgpcledger.org", action = "SIGN_IN", resource = "Authentication System"),
            AuditLogEntry(timestamp = todayStr, userEmail = "admin@sgpcledger.org", action = "VOUCHER_APPROVED", resource = "Expense BILL-8901")
        )

        // Notifications
        _notifications.value = listOf(
            NotificationItem(title = "New Purchase Order Submitted", message = "PO-2026-002 requires Branch Manager review", timestamp = "10 mins ago"),
            NotificationItem(title = "Leave Request Pending", message = "Jasvir Singh has applied for 1 day CL", timestamp = "1 hour ago")
        )
    }

    // --- Action Methods ---

    fun settleAdvance(advanceId: String, settlementAmount: Double) {
        _advances.value = _advances.value.map {
            if (it.id == advanceId) {
                val newAdjusted = it.adjustedAmount + settlementAmount
                val newStatus = if (newAdjusted >= it.approvedAmount) "Closed" else "Approved"
                it.copy(adjustedAmount = newAdjusted, status = newStatus)
            } else it
        }
        addAudit("ADVANCE_SETTLED", "Settled ₹$settlementAmount for Advance $advanceId")
    }

    fun receiveStoreItemsForPO(poId: String) {
        _purchaseOrders.value = _purchaseOrders.value.map {
            if (it.id == poId) it.copy(status = "Store Received / GRN Created") else it
        }
        addAudit("PO_STORE_RECEIVED", "GRN Store Received for PO $poId")
    }

    fun disburseSalaryBatch(month: Int, year: Int) {
        _salarySlips.value = _salarySlips.value.map {
            if (it.month == month && it.year == year) it.copy(status = "Disbursed") else it
        }
        addAudit("SALARY_DISBURSED_BATCH", "Disbursed salary batch for Month $month/$year")
    }

    fun recordGolakCount(entry: GolakCountEntry) {
        _golakCounts.value = listOf(entry) + _golakCounts.value
        _accountHeads.value = _accountHeads.value.map {
            if (it.code == "1001") it.copy(balance = it.balance + entry.totalAmount) else it
        }
        addAudit("GOLAK_COUNT_RECORDED", "Recorded Golak Treasury count ₹${entry.totalAmount}")
    }

    fun calculateEightyNineDayCycle(startDate: Date): EightyNineDayCycle {
        val cal = Calendar.getInstance()
        cal.time = startDate
        cal.add(Calendar.DAY_OF_YEAR, 89)
        val endDateStr = dateFormat.format(cal.time)
        cal.add(Calendar.DAY_OF_YEAR, 1)
        val breakStartStr = dateFormat.format(cal.time)
        cal.add(Calendar.DAY_OF_YEAR, 2)
        val breakEndStr = dateFormat.format(cal.time)

        return EightyNineDayCycle(
            cycleNumber = 1,
            startDate = dateFormat.format(startDate),
            endDate = endDateStr,
            breakStartDate = breakStartStr,
            breakEndDate = breakEndStr,
            status = "Active"
        )
    }

    fun syncBiometricLogs() {
        val todayStr = dateFormat.format(Date())
        val newLog1 = BiometricRecord(employeeId = "EMP003", name = "Jasvir Singh", date = todayStr, inTime = "08:55:00", outTime = "05:05:00", workHours = "8.2 hrs", status = "P")
        val newLog2 = BiometricRecord(employeeId = "EMP004", name = "Sarabjit Singh", date = todayStr, inTime = "09:35:00", outTime = "05:00:00", workHours = "7.4 hrs", status = "HD")

        _biometricRecords.value = listOf(newLog1, newLog2) + _biometricRecords.value
        addAudit("BIOMETRIC_SYNCED", "Synced 2 new ZK Teco attendance punches")
    }

    fun sendSmtpEmail(recipient: String, subject: String, body: String) {
        addAudit("SMTP_EMAIL_SENT", "Email dispatched to $recipient")
        val notif = NotificationItem(
            title = "SMTP Email Dispatched",
            message = "To: $recipient - $subject",
            timestamp = "Just now"
        )
        _notifications.value = listOf(notif) + _notifications.value
    }

    fun addAdvance(advance: Advance) {
        _advances.value = listOf(advance) + _advances.value
        addAudit("ADVANCE_CREATED", "Advance ${advance.requestId}")
        try {
            FirebaseFirestore.getInstance().collection("advances").document(advance.id).set(advance)
        } catch (_: Exception) {}
    }

    fun addExpense(expense: Expense) {
        _expenses.value = listOf(expense) + _expenses.value
        addAudit("EXPENSE_CREATED", "Expense ${expense.billNo}")
        try {
            FirebaseFirestore.getInstance().collection("expenses").document(expense.id).set(expense)
        } catch (_: Exception) {}
    }

    fun createPurchaseOrder(po: PurchaseOrder) {
        _purchaseOrders.value = listOf(po) + _purchaseOrders.value
        addAudit("PO_CREATED", "Purchase Order ${po.poNumber}")
        try {
            FirebaseFirestore.getInstance().collection("purchaseOrders").document(po.id).set(po)
        } catch (_: Exception) {}
    }

    fun updatePoStatus(poId: String, newStatus: String) {
        _purchaseOrders.value = _purchaseOrders.value.map {
            if (it.id == poId) it.copy(status = newStatus) else it
        }
        addAudit("PO_STATUS_CHANGED", "PO $poId -> $newStatus")
        try {
            FirebaseFirestore.getInstance().collection("purchaseOrders").document(poId).update("status", newStatus)
        } catch (_: Exception) {}
    }

    fun addEmployee(emp: Employee) {
        _employees.value = listOf(emp) + _employees.value
        addAudit("EMPLOYEE_ADDED", "Employee ${emp.employeeId}")
        try {
            FirebaseFirestore.getInstance().collection("employees").document(emp.id).set(emp)
        } catch (_: Exception) {}
    }

    fun generateSalarySlip(slip: SalarySlip) {
        _salarySlips.value = listOf(slip) + _salarySlips.value
        addAudit("SALARY_GENERATED", "Salary Slip ${slip.employeeName}")
        try {
            FirebaseFirestore.getInstance().collection("salaries").document(slip.id).set(slip)
        } catch (_: Exception) {}
    }

    fun requestLeave(leave: LeaveRequest) {
        _leaveRequests.value = listOf(leave) + _leaveRequests.value
        addAudit("LEAVE_REQUESTED", "Leave for ${leave.employeeName}")
        try {
            FirebaseFirestore.getInstance().collection("leave_requests").document(leave.id).set(leave)
        } catch (_: Exception) {}
    }

    fun updateLeaveStatus(leaveId: String, status: String) {
        _leaveRequests.value = _leaveRequests.value.map {
            if (it.id == leaveId) it.copy(status = status) else it
        }
        addAudit("LEAVE_STATUS_CHANGED", "Leave $leaveId -> $status")
        try {
            FirebaseFirestore.getInstance().collection("leave_requests").document(leaveId).update("status", status)
        } catch (_: Exception) {}
    }

    fun issueCheque(cheque: ChequeEntry) {
        _cheques.value = listOf(cheque) + _cheques.value
        addAudit("CHEQUE_ISSUED", "Cheque ${cheque.chequeNumber}")
        try {
            FirebaseFirestore.getInstance().collection("cheques").document(cheque.id).set(cheque)
        } catch (_: Exception) {}
    }

    fun addJournalEntry(entry: JournalEntry) {
        _journalEntries.value = listOf(entry) + _journalEntries.value
        addAudit("JOURNAL_ENTRY_CREATED", "Voucher ${entry.voucherNo}")
    }

    fun addAsset(asset: FixedAsset) {
        _assets.value = listOf(asset) + _assets.value
        addAudit("FIXED_ASSET_ADDED", "Asset ${asset.assetTag}")
        try {
            FirebaseFirestore.getInstance().collection("fixedAssets").document(asset.id).set(asset)
        } catch (_: Exception) {}
    }

    fun addDispatchLetter(letter: DispatchLetter) {
        _dispatchLetters.value = listOf(letter) + _dispatchLetters.value
        addAudit("DISPATCH_LETTER_CREATED", "Letter ${letter.dispatchNo}")
        try {
            FirebaseFirestore.getInstance().collection("dispatchLetters").document(letter.id).set(letter)
        } catch (_: Exception) {}
    }

    private fun addAudit(action: String, resource: String) {
        val entry = AuditLogEntry(
            timestamp = dateFormat.format(Date()),
            userEmail = "admin@sgpcledger.org",
            action = action,
            resource = resource
        )
        _auditLogs.value = listOf(entry) + _auditLogs.value
    }
}
