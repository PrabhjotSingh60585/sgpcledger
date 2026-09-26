package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.SalarySlip
import com.sgpcledger.app.viewmodel.MainViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SalaryPayrollScreen(viewModel: MainViewModel) {
    val salarySlips by viewModel.repository.salarySlips.collectAsState()
    val employees by viewModel.repository.employees.collectAsState()
    val increments by viewModel.repository.increments.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showGenerateSalaryDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 0) {
                ExtendedFloatingActionButton(
                    onClick = { showGenerateSalaryDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "Generate Salary") },
                    text = { Text("Generate Slip") },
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
                text = "Salary Desk & Payroll Management",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Salary Slips (${salarySlips.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Pay Scale Increments (${increments.size})", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(salarySlips) { slip ->
                            SalarySlipCard(slip = slip)
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(increments) { inc ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Default.TrendingUp,
                                        contentDescription = null,
                                        tint = Color(0xFF059669)
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(text = inc.employeeName, fontWeight = FontWeight.Bold)
                                        Text(text = "Category: ${inc.category}", style = MaterialTheme.typography.bodySmall)
                                        Text(text = "Order: ${inc.orderNumber}", style = MaterialTheme.typography.labelSmall)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = "₹${"%,.0f".format(inc.newAmount)}",
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF059669)
                                        )
                                        Text(
                                            text = "Prev: ₹${"%,.0f".format(inc.previousAmount)}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Generate Salary Dialog
    if (showGenerateSalaryDialog) {
        var selectedEmployee by remember { mutableStateOf(employees.firstOrNull()) }
        var basicPayText by remember { mutableStateOf(selectedEmployee?.amount?.toString() ?: "30000") }
        var hraText by remember { mutableStateOf("6000") }
        var daText by remember { mutableStateOf("4000") }

        AlertDialog(
            onDismissRequest = { showGenerateSalaryDialog = false },
            title = { Text("Generate Salary Slip") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Select Employee:")
                    employees.forEach { emp ->
                        FilterChip(
                            selected = selectedEmployee?.id == emp.id,
                            onClick = {
                                selectedEmployee = emp
                                basicPayText = emp.amount.toString()
                            },
                            label = { Text("${emp.name} (${emp.designation})") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = basicPayText,
                        onValueChange = { basicPayText = it },
                        label = { Text("Basic Pay (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = hraText,
                        onValueChange = { hraText = it },
                        label = { Text("HRA (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = daText,
                        onValueChange = { daText = it },
                        label = { Text("DA Allowance (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val emp = selectedEmployee ?: return@Button
                        val basic = basicPayText.toDoubleOrNull() ?: 30000.0
                        val hra = hraText.toDoubleOrNull() ?: 6000.0
                        val da = daText.toDoubleOrNull() ?: 4000.0
                        val gross = basic + hra + da
                        val epf = basic * 0.12
                        val net = gross - epf

                        viewModel.repository.generateSalarySlip(
                            SalarySlip(
                                employeeId = emp.employeeId,
                                employeeName = emp.name,
                                designation = emp.designation,
                                month = 2,
                                year = 2026,
                                basicSalary = basic,
                                hra = hra,
                                da = da,
                                grossSalary = gross,
                                epfDeduction = epf,
                                netSalary = net
                            )
                        )
                        showGenerateSalaryDialog = false
                    }
                ) {
                    Text("Generate & Approve")
                }
            },
            dismissButton = {
                TextButton(onClick = { showGenerateSalaryDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun SalarySlipCard(slip: SalarySlip) {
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
                    Icon(imageVector = Icons.Default.Payments, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Column {
                        Text(text = slip.employeeName, fontWeight = FontWeight.Bold)
                        Text(text = slip.designation, style = MaterialTheme.typography.bodySmall)
                    }
                }
                SuggestionChip(
                    onClick = {},
                    label = { Text(slip.status, color = Color(0xFF059669)) }
                )
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(text = "Basic: ₹${"%,.0f".format(slip.basicSalary)}", style = MaterialTheme.typography.bodySmall)
                    Text(text = "HRA: ₹${"%,.0f".format(slip.hra)}", style = MaterialTheme.typography.bodySmall)
                    Text(text = "DA: ₹${"%,.0f".format(slip.da)}", style = MaterialTheme.typography.bodySmall)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(text = "Gross: ₹${"%,.0f".format(slip.grossSalary)}", style = MaterialTheme.typography.bodySmall)
                    Text(text = "EPF: -₹${"%,.0f".format(slip.epfDeduction)}", style = MaterialTheme.typography.bodySmall, color = Color.Red)
                    Text(
                        text = "Net Payable: ₹${"%,.0f".format(slip.netSalary)}",
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }
    }
}
