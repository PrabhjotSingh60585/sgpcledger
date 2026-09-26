package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.JournalEntry
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ChartOfAccountsScreen(viewModel: MainViewModel) {
    val accountHeads by viewModel.repository.accountHeads.collectAsState()
    val journalEntries by viewModel.repository.journalEntries.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showNewVoucherDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 1) {
                ExtendedFloatingActionButton(
                    onClick = { showNewVoucherDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "New Journal Entry") },
                    text = { Text("Record Journal") },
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
                text = "Chart of Accounts & General Ledger",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Account Heads (${accountHeads.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Journal Vouchers (${journalEntries.size})", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(accountHeads) { head ->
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
                                        imageVector = Icons.Default.AccountBalance,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.primary
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            Text(text = head.code, fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                            Text(text = head.name, fontWeight = FontWeight.Bold)
                                        }
                                        Text(text = head.description, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        SuggestionChip(
                                            onClick = {},
                                            label = { Text(head.category) }
                                        )
                                        Text(
                                            text = "₹${"%,.2f".format(head.balance)}",
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(journalEntries) { entry ->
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
                                            Icon(imageVector = Icons.Default.ReceiptLong, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                            Text(text = entry.voucherNo, fontWeight = FontWeight.Bold)
                                        }
                                        SuggestionChip(
                                            onClick = {},
                                            label = { Text(entry.type, color = if (entry.type == "Debit") Color(0xFF059669) else Color(0xFFDC2626)) }
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Text(text = "Account: ${entry.accountHeadName}", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                                    Text(text = "Narration: ${entry.narration}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Spacer(modifier = Modifier.height(8.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(text = "Date: ${entry.date}", style = MaterialTheme.typography.labelSmall)
                                        Text(text = "Amount: ₹${"%,.2f".format(entry.amount)}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // New Journal Voucher Dialog
    if (showNewVoucherDialog) {
        var selectedHead by remember { mutableStateOf(accountHeads.firstOrNull()) }
        var type by remember { mutableStateOf("Debit") }
        var amountText by remember { mutableStateOf("") }
        var narrationText by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showNewVoucherDialog = false },
            title = { Text("Record Journal Voucher") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("Select Account Head:")
                    accountHeads.take(4).forEach { head ->
                        FilterChip(
                            selected = selectedHead?.id == head.id,
                            onClick = { selectedHead = head },
                            label = { Text("${head.code} - ${head.name}") },
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        FilterChip(
                            selected = type == "Debit",
                            onClick = { type = "Debit" },
                            label = { Text("Debit (+)") }
                        )
                        FilterChip(
                            selected = type == "Credit",
                            onClick = { type = "Credit" },
                            label = { Text("Credit (-)") }
                        )
                    }

                    OutlinedTextField(
                        value = amountText,
                        onValueChange = { amountText = it },
                        label = { Text("Amount (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = narrationText,
                        onValueChange = { narrationText = it },
                        label = { Text("Narration / Description") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val head = selectedHead ?: return@Button
                        val amt = amountText.toDoubleOrNull() ?: 0.0
                        val dateStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.addJournalEntry(
                            JournalEntry(
                                voucherNo = "JV-2026-${(100..999).random()}",
                                date = dateStr,
                                accountHeadId = head.id,
                                accountHeadName = head.name,
                                type = type,
                                amount = amt,
                                narration = narrationText.ifEmpty { "General journal voucher entry" }
                            )
                        )
                        showNewVoucherDialog = false
                    }
                ) {
                    Text("Save Voucher")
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
