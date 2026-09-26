package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Security
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.viewmodel.MainViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminSecurityScreen(viewModel: MainViewModel) {
    val auditLogs by viewModel.repository.auditLogs.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Text(
            text = "Admin, RBAC & Security Audit Logs",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold
        )

        PrimaryTabRow(selectedTabIndex = selectedTab) {
            Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                Text("Audit Logs (${auditLogs.size})", modifier = Modifier.padding(12.dp))
            }
            Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                Text("Duty Matrix Scopes", modifier = Modifier.padding(12.dp))
            }
        }

        when (selectedTab) {
            0 -> {
                LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    items(auditLogs) { log ->
                        ElevatedCard(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(16.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(16.dp)
                            ) {
                                Icon(imageVector = Icons.Default.Security, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(text = log.action, fontWeight = FontWeight.Bold)
                                    Text(text = "User: ${log.userEmail}", style = MaterialTheme.typography.bodySmall)
                                    Text(text = "Target: ${log.resource}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                Column(horizontalAlignment = Alignment.End) {
                                    SuggestionChip(onClick = {}, label = { Text("VERIFIED", color = Color(0xFF059669)) })
                                    Text(text = log.timestamp, style = MaterialTheme.typography.labelSmall)
                                }
                            }
                        }
                    }
                }
            }
            1 -> {
                ElevatedCard(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(12.dp)
                ) {
                    Column(modifier = Modifier.padding(16.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Icon(imageVector = Icons.Default.AdminPanelSettings, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text(text = "Role-Based Duty Matrix", fontWeight = FontWeight.Bold)
                        }
                        Spacer(modifier = Modifier.height(12.dp))
                        Text(text = "• Super Admin: Full Executive Sanction & Override", style = MaterialTheme.typography.bodyMedium)
                        Text(text = "• Branch Manager: Local Branch Voucher Sanction & PO Authorization", style = MaterialTheme.typography.bodyMedium)
                        Text(text = "• HR Manager: Staff Verification & Leave Approval", style = MaterialTheme.typography.bodyMedium)
                        Text(text = "• Payroll Officer: Monthly Salary Calculation & Slip Generation", style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
    }
}
