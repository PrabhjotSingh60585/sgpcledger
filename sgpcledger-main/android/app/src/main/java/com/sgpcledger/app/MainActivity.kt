package com.sgpcledger.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.sgpcledger.app.navigation.ScreenRoute
import com.sgpcledger.app.ui.screens.*
import com.sgpcledger.app.ui.theme.SgpcTheme
import com.sgpcledger.app.viewmodel.MainViewModel
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private val mainViewModel: MainViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        com.sgpcledger.app.data.SgpcRepository.initFirebase(this)
        setContent {
            val selectedTheme by mainViewModel.selectedTheme.collectAsState()
            val isDarkMode by mainViewModel.isDarkMode.collectAsState()

            SgpcTheme(themeName = selectedTheme, darkTheme = isDarkMode) {
                SgpcLedgerApp(viewModel = mainViewModel)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SgpcLedgerApp(viewModel: MainViewModel) {
    val navController = rememberNavController()
    val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
    val coroutineScope = rememberCoroutineScope()

    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = navBackStackEntry?.destination?.route ?: ScreenRoute.Dashboard.route

    val bottomNavItems = listOf(
        BottomNavItem(ScreenRoute.Dashboard.route, "Home", Icons.Default.Home),
        BottomNavItem(ScreenRoute.AdvancesExpenses.route, "Vouchers", Icons.Default.Receipt),
        BottomNavItem(ScreenRoute.PurchaseOrders.route, "Orders", Icons.Default.ShoppingCart),
        BottomNavItem(ScreenRoute.SalaryPayroll.route, "Salary", Icons.Default.Payments)
    )

    ModalNavigationDrawer(
        drawerState = drawerState,
        drawerContent = {
            ModalDrawerSheet {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "SGPC Ledger Modules",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = "Native Management Portal",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                HorizontalDivider()

                val drawerScreens = listOf(
                    ScreenRoute.ChartOfAccounts to Icons.Default.AccountBalance,
                    ScreenRoute.HRLeaveAttendance to Icons.Default.Badge,
                    ScreenRoute.FinanceBanking to Icons.Default.AccountBalanceWallet,
                    ScreenRoute.BudgetsGrants to Icons.Default.MonetizationOn,
                    ScreenRoute.AssetsInventory to Icons.Default.Inventory2,
                    ScreenRoute.FleetDispatch to Icons.Default.DirectionsBus,
                    ScreenRoute.PartiesFeeDonation to Icons.Default.Group,
                    ScreenRoute.AdminSecurity to Icons.Default.Security,
                    ScreenRoute.SettingsReports to Icons.Default.Settings
                )

                drawerScreens.forEach { (screen, icon) ->
                    NavigationDrawerItem(
                        icon = { Icon(imageVector = icon, contentDescription = screen.title) },
                        label = { Text(screen.title) },
                        selected = currentRoute == screen.route,
                        onClick = {
                            coroutineScope.launch { drawerState.close() }
                            navController.navigate(screen.route) {
                                popUpTo(ScreenRoute.Dashboard.route)
                                launchSingleTop = true
                            }
                        },
                        modifier = Modifier.padding(NavigationDrawerItemDefaults.ItemPadding)
                    )
                }
            }
        }
    ) {
        Scaffold(
            topBar = {
                CenterAlignedTopAppBar(
                    title = {
                        Text(
                            text = "SGPC LEDGER",
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    },
                    navigationIcon = {
                        IconButton(onClick = { coroutineScope.launch { drawerState.open() } }) {
                            Icon(Icons.Default.Menu, contentDescription = "Menu")
                        }
                    },
                    actions = {
                        IconButton(onClick = { navController.navigate(ScreenRoute.SettingsReports.route) }) {
                            Icon(Icons.Default.Settings, contentDescription = "Settings")
                        }
                    }
                )
            },
            bottomBar = {
                NavigationBar {
                    bottomNavItems.forEach { item ->
                        NavigationBarItem(
                            selected = currentRoute == item.route,
                            onClick = {
                                navController.navigate(item.route) {
                                    popUpTo(ScreenRoute.Dashboard.route)
                                    launchSingleTop = true
                                }
                            },
                            icon = { Icon(imageVector = item.icon, contentDescription = item.label) },
                            label = { Text(item.label) }
                        )
                    }
                }
            }
        ) { paddingValues ->
            Box(modifier = Modifier.padding(paddingValues)) {
                NavHost(
                    navController = navController,
                    startDestination = ScreenRoute.Dashboard.route
                ) {
                    composable(ScreenRoute.Dashboard.route) {
                        DashboardScreen(viewModel = viewModel, onNavigate = { route -> navController.navigate(route) })
                    }
                    composable(ScreenRoute.SalaryPayroll.route) {
                        SalaryPayrollScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.ChartOfAccounts.route) {
                        ChartOfAccountsScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.AdvancesExpenses.route) {
                        AdvancesExpensesScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.PurchaseOrders.route) {
                        PurchaseOrdersScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.HRLeaveAttendance.route) {
                        HRLeaveAttendanceScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.FinanceBanking.route) {
                        FinanceBankingScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.BudgetsGrants.route) {
                        BudgetsGrantsScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.AssetsInventory.route) {
                        AssetsInventoryScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.FleetDispatch.route) {
                        FleetDispatchScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.PartiesFeeDonation.route) {
                        PartiesFeeDonationScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.AdminSecurity.route) {
                        AdminSecurityScreen(viewModel = viewModel)
                    }
                    composable(ScreenRoute.SettingsReports.route) {
                        SettingsReportsScreen(viewModel = viewModel)
                    }
                }
            }
        }
    }
}

data class BottomNavItem(
    val route: String,
    val label: String,
    val icon: ImageVector
)
