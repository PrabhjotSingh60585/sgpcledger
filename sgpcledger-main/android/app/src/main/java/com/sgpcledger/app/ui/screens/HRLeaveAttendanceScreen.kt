package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Badge
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.LeaveRequest
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HRLeaveAttendanceScreen(viewModel: MainViewModel) {
    val leaveRequests by viewModel.repository.leaveRequests.collectAsState()
    val employees by viewModel.repository.employees.collectAsState()
    val biometricRecords by viewModel.repository.biometricRecords.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showApplyLeaveDialog by remember { mutableStateOf(false) }
    var showSyncedToast by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 0) {
                ExtendedFloatingActionButton(
                    onClick = { showApplyLeaveDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "Apply Leave") },
                    text = { Text("Apply Leave") },
                    containerColor = MaterialTheme.colorScheme.primary
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = "HR Hub, Leaves & Attendance",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Leaves (${leaveRequests.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Staff (${employees.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }) {
                    Text("Biometric Logs", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(leaveRequests) { leave ->
                            LeaveCard(
                                leave = leave,
                                onApprove = { viewModel.repository.updateLeaveStatus(leave.id, "Approved") },
                                onReject = { viewModel.repository.updateLeaveStatus(leave.id, "Rejected") }
                            )
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(employees) { emp ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                                ) {
                                    Icon(imageVector = Icons.Default.Badge, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(text = emp.name, fontWeight = FontWeight.Bold)
                                        Text(text = "${emp.designation} (${emp.contractType})", style = MaterialTheme.typography.bodySmall)
                                        Text(text = "ID: ${emp.employeeId}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        SuggestionChip(onClick = {}, label = { Text("CL: ${emp.allowedCL} | ML: ${emp.allowedML}") })
                                        Text(text = "₹${"%,.0f".format(emp.amount)}/mo", fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }
                }
                2 -> {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        // Biometric Machine Sync Banner
                        ElevatedCard(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Icon(imageVector = Icons.Default.Fingerprint, contentDescription = null, tint = Color(0xFF059669))
                                        Text("ZK Teco & MySQL Biometric Sync", fontWeight = FontWeight.Bold)
                                    }
                                    Button(
                                        onClick = {
                                            viewModel.repository.syncBiometricLogs()
                                            showSyncedToast = true
                                        },
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    ) {
                                        Icon(imageVector = Icons.Default.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
                                        Spacer(modifier = Modifier.width(4.dp))
                                        Text("Sync Now")
                                    }
                                }
                                Text("Rule Cutoffs: Morning Grace 09:30 AM | Half-Day 11:00 AM | Required: 8.0 hrs", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }

                        LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            items(biometricRecords) { bio ->
                                ElevatedCard(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(12.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.padding(16.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(16.dp)
                                    ) {
                                        Icon(imageVector = Icons.Default.Fingerprint, contentDescription = null, tint = Color(0xFF059669))
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(text = bio.name, fontWeight = FontWeight.Bold)
                                            Text(text = "In: ${bio.inTime} | Out: ${bio.outTime}", style = MaterialTheme.typography.bodySmall)
                                            Text(text = "Date: ${bio.date}", style = MaterialTheme.typography.labelSmall)
                                        }
                                        Column(horizontalAlignment = Alignment.End) {
                                            SuggestionChip(onClick = {}, label = { Text(bio.status, color = Color(0xFF059669)) })
                                            Text(text = bio.workHours, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Apply Leave Dialog
    if (showApplyLeaveDialog) {
        var selectedEmployee by remember { mutableStateOf(employees.firstOrNull()) }
        var leaveType by remember { mutableStateOf("CL") }
        var reasonText by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showApplyLeaveDialog = false },
            title = { Text("Submit Leave Application") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Select Employee:")
                    employees.take(4).forEach { emp ->
                        FilterChip(
                            selected = selectedEmployee?.id == emp.id,
                            onClick = { selectedEmployee = emp },
                            label = { Text("${emp.name} (${emp.designation})") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    Text("Leave Type:")
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("CL", "ML", "LWP", "OD").forEach { type ->
                            FilterChip(
                                selected = leaveType == type,
                                onClick = { leaveType = type },
                                label = { Text(type) }
                            )
                        }
                    }

                    OutlinedTextField(
                        value = reasonText,
                        onValueChange = { reasonText = it },
                        label = { Text("Reason for Leave") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val emp = selectedEmployee ?: return@Button
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.requestLeave(
                            LeaveRequest(
                                employeeId = emp.employeeId,
                                employeeName = emp.name,
                                startDate = todayStr,
                                endDate = todayStr,
                                type = leaveType,
                                reason = reasonText.ifEmpty { "Personal Leave Application" },
                                status = "Pending"
                            )
                        )
                        showApplyLeaveDialog = false
                    }
                ) {
                    Text("Submit Application")
                }
            },
            dismissButton = {
                TextButton(onClick = { showApplyLeaveDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }

    if (showSyncedToast) {
        AlertDialog(
            onDismissRequest = { showSyncedToast = false },
            title = { Text("Biometric Logs Synced") },
            text = { Text("Successfully fetched latest attendance punch logs from biometric machine/database.") },
            confirmButton = {
                TextButton(onClick = { showSyncedToast = false }) { Text("OK") }
            }
        )
    }
}

@Composable
fun LeaveCard(
    leave: LeaveRequest,
    onApprove: () -> Unit,
    onReject: () -> Unit
) {
    ElevatedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp)
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(imageVector = Icons.Default.Event, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text(text = leave.employeeName, fontWeight = FontWeight.Bold)
                }
                SuggestionChip(
                    onClick = {},
                    label = { Text("${leave.type} (${leave.status})") }
                )
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(text = "Reason: ${leave.reason}", style = MaterialTheme.typography.bodyMedium)
            Text(text = "Period: ${leave.startDate} to ${leave.endDate} (${leave.daysCount} Day)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

            if (leave.status == "Pending") {
                HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(onClick = onReject) {
                        Text("Reject", color = Color(0xFFDC2626))
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    Button(onClick = onApprove) {
                        Text("Approve Leave")
                    }
                }
            }
        }
    }
}
