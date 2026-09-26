package com.sgpcledger.app.navigation

sealed class ScreenRoute(val route: String, val title: String) {
    // Bottom Bar Primary Routes
    object Dashboard : ScreenRoute("dashboard", "Dashboard")
    object SalaryPayroll : ScreenRoute("salary_payroll", "Salary Desk")
    object ChartOfAccounts : ScreenRoute("chart_of_accounts", "General Ledger")
    object AdvancesExpenses : ScreenRoute("advances_expenses", "Vouchers")
    object PurchaseOrders : ScreenRoute("purchase_orders", "Purchase Orders")

    // Navigation Drawer Secondary Routes
    object HRLeaveAttendance : ScreenRoute("hr_leaves", "HR & Leaves")
    object FinanceBanking : ScreenRoute("finance_banking", "Bank & BRS")
    object BudgetsGrants : ScreenRoute("budgets_grants", "Budgets & Grants")
    object AssetsInventory : ScreenRoute("assets_inventory", "Assets & Stock")
    object FleetDispatch : ScreenRoute("fleet_dispatch", "Fleet & Dispatch")
    object PartiesFeeDonation : ScreenRoute("parties_fee_donation", "Parties & Fees")
    object AdminSecurity : ScreenRoute("admin_security", "Security & Audit")
    object SettingsReports : ScreenRoute("settings_reports", "Settings & Reports")
}
