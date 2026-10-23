package com.sgpcledger.app.compose

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.compose.animation.*
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sgpcledger.app.compose.theme.SGPCLedgerTheme
import com.sgpcledger.app.models.BiometricPunch
import com.sgpcledger.app.models.BudgetHead
import com.sgpcledger.app.repository.LocalDataRepository

class NativeComposeActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            SGPCLedgerTheme {
                WhatsAppStyleERPApp(
                    onExitApp = { finish() }
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WhatsAppStyleERPApp(onExitApp: () -> Unit) {
    var selectedTab by remember { mutableIntStateOf(0) } // 0: Dashboard, 1: Modules, 2: Notifications, 3: Settings
    var isQuickSheetOpen by remember { mutableStateOf(false) }
    var selectedRole by remember { mutableStateOf("Admin") }
    var searchQuery by remember { mutableStateOf("") }

    val context = androidx.compose.ui.platform.LocalContext.current
    val repository = remember { LocalDataRepository.getInstance(context) }
    val biometricPunches = remember { repository.localBiometricPunches }
    val budgetHeads = remember { repository.sgpcStandard46BudgetHeads }

    // Android Hardware Back Button Handling
    BackHandler {
        if (isQuickSheetOpen) {
            isQuickSheetOpen = false
        } else if (selectedTab != 0) {
            selectedTab = 0
        } else {
            onExitApp()
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "ੴ SGPC LEDGER ERP",
                            fontWeight = FontWeight.Black,
                            fontSize = 16.sp,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Text(
                            text = "Central Administrative Treasury • Amritsar Sahib",
                            fontSize = 10.sp,
                            color = Color.White.copy(alpha = 0.6f)
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { /* Search */ }) {
                        Icon(Icons.Default.Search, contentDescription = "Search", tint = Color.White)
                    }
                    IconButton(onClick = { selectedTab = 2 }) {
                        Icon(Icons.Default.Notifications, contentDescription = "Alerts", tint = Color.White)
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = Color(0xFF00222E)
                )
            )
        },
        bottomBar = {
            NavigationBar(
                containerColor = Color(0xFF00222E),
                contentColor = Color.White
            ) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = { Icon(Icons.Default.Dashboard, contentDescription = "Dashboard") },
                    label = { Text("Dashboard", fontSize = 10.sp, fontWeight = FontWeight.Bold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = Color(0xFF00171F),
                        selectedTextColor = Color(0xFFF59E0B),
                        indicatorColor = Color(0xFFF59E0B)
                    )
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = { Icon(Icons.Default.Apps, contentDescription = "Modules") },
                    label = { Text("Modules", fontSize = 10.sp, fontWeight = FontWeight.Bold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = Color(0xFF00171F),
                        selectedTextColor = Color(0xFFF59E0B),
                        indicatorColor = Color(0xFFF59E0B)
                    )
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = { Icon(Icons.Default.Notifications, contentDescription = "Alerts") },
                    label = { Text("Alerts", fontSize = 10.sp, fontWeight = FontWeight.Bold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = Color(0xFF00171F),
                        selectedTextColor = Color(0xFFF59E0B),
                        indicatorColor = Color(0xFFF59E0B)
                    )
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = { Icon(Icons.Default.Settings, contentDescription = "Settings") },
                    label = { Text("Settings", fontSize = 10.sp, fontWeight = FontWeight.Bold) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = Color(0xFF00171F),
                        selectedTextColor = Color(0xFFF59E0B),
                        indicatorColor = Color(0xFFF59E0B)
                    )
                )
            }
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = { isQuickSheetOpen = true },
                containerColor = Color(0xFFF59E0B),
                contentColor = Color(0xFF00171F),
                shape = CircleShape
            ) {
                Icon(Icons.Default.Add, contentDescription = "Quick Launch", modifier = Modifier.size(28.dp))
            }
        }
    ) { paddingValues ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .background(Color(0xFF00171F))
        ) {
            when (selectedTab) {
                0 -> NativeDashboardContent(biometricPunches, budgetHeads)
                1 -> NativeModulesDirectoryContent(budgetHeads)
                2 -> NativeNotificationsContent()
                3 -> NativeSettingsContent(selectedRole) { selectedRole = it }
            }

            // Quick Launch Bottom Sheet
            if (isQuickSheetOpen) {
                ModalBottomSheet(
                    onDismissRequest = { isQuickSheetOpen = false },
                    containerColor = Color(0xFF00222E),
                    scrimColor = Color.Black.copy(alpha = 0.7f)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp)
                    ) {
                        Text(
                            text = "INSTANT QUICK LAUNCH",
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp,
                            color = Color(0xFFF59E0B)
                        )
                        Spacer(modifier = Modifier.height(16.dp))
                        QuickLaunchItem(icon = Icons.Default.Receipt, title = "New Journal Voucher", subtitle = "Daybook Entry")
                        QuickLaunchItem(icon = Icons.Default.Send, title = "Dispatch DAK Letter", subtitle = "Speed Post Barcode")
                        QuickLaunchItem(icon = Icons.Default.Fingerprint, title = "Biometric Punch Log", subtitle = "Hardware Sync")
                        QuickLaunchItem(icon = Icons.Default.QrCode, title = "Verify QR Document", subtitle = "Anti-Counterfeit Seal")
                        Spacer(modifier = Modifier.height(24.dp))
                    }
                }
            }
        }
    }
}

@Composable
fun NativeDashboardContent(punches: List<BiometricPunch>, heads: List<BudgetHead>) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Active Session Badge
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color(0xFFF59E0B).copy(alpha = 0.15f)),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "ACTIVE SESSION: iadesgpc@gmail.com (Central Admin)",
                        fontWeight = FontWeight.Bold,
                        fontSize = 12.sp,
                        color = Color(0xFFFDE68A)
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "46 SGPC Budget Heads Synced • Offline Local DB Active",
                        fontSize = 10.sp,
                        color = Color.White.copy(alpha = 0.7f)
                    )
                }
            }
        }

        // Summary Metric Cards
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                MetricCard(title = "46 Heads", value = "SGPC Norms", color = Color(0xFFF59E0B), modifier = Modifier.weight(1f))
                MetricCard(title = "₹1.37 Cr", value = "Outlay Sync", color = Color(0xFF10B981), modifier = Modifier.weight(1f))
            }
        }

        // Attendance Feed Header
        item {
            Text(
                text = "Live Biometric Attendance Feed",
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
                color = Color.White
            )
        }

        // Biometric Punch Cards List
        items(punches.take(6)) { punch ->
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.05f)),
                shape = RoundedCornerShape(12.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(Icons.Default.CheckCircle, contentDescription = null, tint = Color(0xFF10B981), modifier = Modifier.size(28.dp))
                    Spacer(modifier = Modifier.width(12.dp))
                    Column(modifier = Modifier.weight(1f)) {
                        Text(text = "Biometric ID: ${punch.biometricId}", fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color.White)
                        Text(text = "Date: ${punch.logDate} ${punch.logTime}", fontSize = 11.sp, color = Color.White.copy(alpha = 0.6f))
                    }
                    Surface(
                        color = Color(0xFFF59E0B).copy(alpha = 0.2f),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = punch.direction,
                            fontWeight = FontWeight.Bold,
                            fontSize = 10.sp,
                            color = Color(0xFFFDE68A),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
fun NativeModulesDirectoryContent(heads: List<BudgetHead>) {
    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(text = "SGPC 46 Statutory Budget Directory", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
        }

        items(heads) { head ->
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.05f)),
                shape = RoundedCornerShape(16.dp)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Surface(color = Color(0xFFF59E0B).copy(alpha = 0.2f), shape = RoundedCornerShape(6.dp)) {
                            Text(text = head.code, fontWeight = FontWeight.Bold, fontSize = 10.sp, color = Color(0xFFF59E0B), modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp))
                        }
                        Text(text = head.category, fontSize = 10.sp, color = Color.White.copy(alpha = 0.5f))
                    }
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(text = head.namePunjabi, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color.White)
                    Text(text = head.nameEnglish, fontSize = 11.sp, color = Color.White.copy(alpha = 0.6f))
                    Spacer(modifier = Modifier.height(8.dp))
                    LinearProgressIndicator(
                        progress = { 0.45f },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(3.dp)),
                        color = Color(0xFF10B981),
                        trackColor = Color.White.copy(alpha = 0.1f)
                    )
                }
            }
        }
    }
}

@Composable
fun NativeNotificationsContent() {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Icon(Icons.Default.NotificationsNone, contentDescription = null, tint = Color(0xFFF59E0B), modifier = Modifier.size(64.dp))
        Spacer(modifier = Modifier.height(16.dp))
        Text(text = "Official Notifications & Alerts", fontWeight = FontWeight.Bold, fontSize = 16.sp, color = Color.White)
        Spacer(modifier = Modifier.height(8.dp))
        Text(text = "All salary approvals, DAK dispatches, and budget warning locks are up to date.", fontSize = 12.sp, color = Color.White.copy(alpha = 0.6f), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
    }
}

@Composable
fun NativeSettingsContent(currentRole: String, onRoleChange: (String) -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(text = "System Settings & Profile", fontWeight = FontWeight.Bold, fontSize = 18.sp, color = Color.White)
        Card(colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.05f)), shape = RoundedCornerShape(16.dp)) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(text = "Clearance Role: $currentRole", fontWeight = FontWeight.Bold, fontSize = 14.sp, color = Color(0xFFF59E0B))
                Text(text = "Offline Engine: Active (v1.0.5)", fontSize = 11.sp, color = Color.White.copy(alpha = 0.6f))
            }
        }
    }
}

@Composable
fun MetricCard(title: String, value: String, color: Color, modifier: Modifier = Modifier) {
    Card(
        modifier = modifier,
        colors = CardDefaults.cardColors(containerColor = color.copy(alpha = 0.15f)),
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(text = title, fontWeight = FontWeight.Black, fontSize = 18.sp, color = color)
            Spacer(modifier = Modifier.height(4.dp))
            Text(text = value, fontSize = 11.sp, color = Color.White.copy(alpha = 0.8f))
        }
    }
}

@Composable
fun QuickLaunchItem(icon: androidx.compose.ui.graphics.vector.ImageVector, title: String, subtitle: String) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 8.dp)
            .clickable { },
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(icon, contentDescription = null, tint = Color(0xFFF59E0B), modifier = Modifier.size(24.dp))
        Spacer(modifier = Modifier.width(16.dp))
        Column {
            Text(text = title, fontWeight = FontWeight.Bold, fontSize = 13.sp, color = Color.White)
            Text(text = subtitle, fontSize = 10.sp, color = Color.White.copy(alpha = 0.6f))
        }
    }
}
