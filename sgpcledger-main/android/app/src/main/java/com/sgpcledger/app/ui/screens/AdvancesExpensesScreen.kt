package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AccountBalanceWallet
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.Advance
import com.sgpcledger.app.data.Expense
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdvancesExpensesScreen(viewModel: MainViewModel) {
    val expenses by viewModel.repository.expenses.collectAsState()
    val advances by viewModel.repository.advances.collectAsState()
    val parties by viewModel.repository.parties.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var searchQuery by remember { mutableStateOf("") }
    var showNewVoucherDialog by remember { mutableStateOf(false) }

    val filteredExpenses = expenses.filter {
        it.partyName.contains(searchQuery, ignoreCase = true) ||
        it.description.contains(searchQuery, ignoreCase = true) ||
        it.billNo.contains(searchQuery, ignoreCase = true)
    }

    val filteredAdvances = advances.filter {
        it.partyName.contains(searchQuery, ignoreCase = true) ||
        it.description.contains(searchQuery, ignoreCase = true) ||
        it.requestId.contains(searchQuery, ignoreCase = true)
    }

    Scaffold(
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { showNewVoucherDialog = true },
                icon = { Icon(Icons.Default.Add, contentDescription = "New Voucher") },
                text = { Text(if (selectedTab == 0) "New Expense" else "New Advance") },
                containerColor = MaterialTheme.colorScheme.primary
            )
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
                text = "Vouchers, Advances & Expense Register",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                modifier = Modifier.fillMaxWidth(),
                placeholder = { Text("Search by party, bill no, or description...") },
                leadingIcon = { Icon(Icons.Default.Search, contentDescription = "Search") },
                shape = RoundedCornerShape(12.dp)
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Expense Bills (${filteredExpenses.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Advances (${filteredAdvances.size})", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(filteredExpenses) { exp ->
                            ExpenseCard(exp = exp)
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(filteredAdvances) { adv ->
                            AdvanceCard(adv = adv)
                        }
                    }
                }
            }
        }
    }

    // New Voucher Dialog
    if (showNewVoucherDialog) {
        var selectedParty by remember { mutableStateOf(parties.firstOrNull()) }
        var descriptionText by remember { mutableStateOf("") }
        var amountText by remember { mutableStateOf("") }
        var paymentMode by remember { mutableStateOf("Bank") }

        AlertDialog(
            onDismissRequest = { showNewVoucherDialog = false },
            title = { Text(if (selectedTab == 0) "Record Expense Bill" else "Grant Advance") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Select Party / Beneficiary:")
                    parties.take(4).forEach { party ->
                        FilterChip(
                            selected = selectedParty?.id == party.id,
                            onClick = { selectedParty = party },
                            label = { Text("${party.name} (${party.type})") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    OutlinedTextField(
                        value = descriptionText,
                        onValueChange = { descriptionText = it },
                        label = { Text("Purpose / Description") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = amountText,
                        onValueChange = { amountText = it },
                        label = { Text("Amount (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        FilterChip(
                            selected = paymentMode == "Bank",
                            onClick = { paymentMode = "Bank" },
                            label = { Text("Bank Payment") }
                        )
                        FilterChip(
                            selected = paymentMode == "Cash",
                            onClick = { paymentMode = "Cash" },
                            label = { Text("Cash Payment") }
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val party = selectedParty ?: return@Button
                        val amt = amountText.toDoubleOrNull() ?: 0.0
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        if (selectedTab == 0) {
                            viewModel.repository.addExpense(
                                Expense(
                                    billNo = "BILL-${(1000..9999).random()}",
                                    partyId = party.id,
                                    partyName = party.name,
                                    date = todayStr,
                                    description = descriptionText.ifEmpty { "General expense bill" },
                                    amount = amt,
                                    paymentMode = paymentMode,
                                    firmName = party.name
                                )
                            )
                        } else {
                            viewModel.repository.addAdvance(
                                Advance(
                                    requestId = "ADV-${(1000..9999).random()}",
                                    partyId = party.id,
                                    partyName = party.name,
                                    date = todayStr,
                                    description = descriptionText.ifEmpty { "General advance sanction" },
                                    amount = amt,
                                    approvedAmount = amt
                                )
                            )
                        }
                        showNewVoucherDialog = false
                    }
                ) {
                    Text("Save & Sanction")
                }
            },
            dismissButton = {
                TextButton(onClick = { showNewVoucherDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun ExpenseCard(exp: Expense) {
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
                    Icon(imageVector = Icons.Default.Receipt, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text(text = exp.billNo, fontWeight = FontWeight.Bold)
                }
                SuggestionChip(
                    onClick = {},
                    label = { Text(exp.billStatus, color = Color(0xFF059669)) }
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(text = "Party: ${exp.partyName}", fontWeight = FontWeight.SemiBold)
            Text(text = exp.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(text = "Mode: ${exp.paymentMode} | ${exp.date}", style = MaterialTheme.typography.labelSmall)
                Text(text = "₹${"%,.2f".format(exp.amount)}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
            }
        }
    }
}

@Composable
fun AdvanceCard(adv: Advance) {
    val remaining = adv.approvedAmount - adv.adjustedAmount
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
                    Icon(imageVector = Icons.Default.AccountBalanceWallet, contentDescription = null, tint = Color(0xFF2563EB))
                    Text(text = adv.requestId, fontWeight = FontWeight.Bold)
                }
                SuggestionChip(
                    onClick = {},
                    label = { Text(adv.status) }
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(text = "Party: ${adv.partyName}", fontWeight = FontWeight.SemiBold)
            Text(text = adv.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(text = "Sanctioned: ₹${"%,.0f".format(adv.approvedAmount)}", style = MaterialTheme.typography.labelSmall)
                    Text(text = "Adjusted: ₹${"%,.0f".format(adv.adjustedAmount)}", style = MaterialTheme.typography.labelSmall)
                }
                Text(
                    text = "Balance: ₹${"%,.2f".format(remaining)}",
                    fontWeight = FontWeight.Bold,
                    color = if (remaining > 0) Color(0xFF2563EB) else Color.Gray
                )
            }
        }
    }
}
