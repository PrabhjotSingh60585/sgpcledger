package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.ChequeEntry
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun FinanceBankingScreen(viewModel: MainViewModel) {
    val cheques by viewModel.repository.cheques.collectAsState()
    val brsRecords by viewModel.repository.brsRecords.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showIssueChequeDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 0) {
                ExtendedFloatingActionButton(
                    onClick = { showIssueChequeDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "Issue Cheque") },
                    text = { Text("Issue Cheque") },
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
                text = "Banking, Cheques & Reconciliation (BRS)",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Cheque Register (${cheques.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Bank Reconciliation (BRS)", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(cheques) { chq ->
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
                                            Text(text = chq.chequeNumber, fontWeight = FontWeight.Bold)
                                        }
                                        SuggestionChip(
                                            onClick = {},
                                            label = { Text(chq.status, color = if (chq.status == "Cleared") Color(0xFF059669) else Color(0xFFD97706)) }
                                        )
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(text = "Payee: ${chq.partyName}", fontWeight = FontWeight.SemiBold)
                                    Text(text = "Account: ${chq.bankAccount}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text(text = "Date: ${chq.issueDate}", style = MaterialTheme.typography.labelSmall)
                                        Text(text = "₹${"%,.2f".format(chq.amount)}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(brsRecords) { brs ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(16.dp)
                            ) {
                                Column(modifier = Modifier.padding(16.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Icon(imageVector = Icons.Default.AccountBalance, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                            Text(text = brs.bankAccount, fontWeight = FontWeight.Bold)
                                        }
                                        SuggestionChip(onClick = {}, label = { Text(brs.status, color = Color(0xFF059669)) })
                                    }
                                    HorizontalDivider(modifier = Modifier.padding(vertical = 12.dp))
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Cashbook Ledger Balance:")
                                        Text("₹${"%,.2f".format(brs.cashbookBalance)}", fontWeight = FontWeight.Bold)
                                    }
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Bank Passbook Balance:")
                                        Text("₹${"%,.2f".format(brs.bankBalance)}", fontWeight = FontWeight.Bold, color = Color(0xFF059669))
                                    }
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text("Uncleared Cheques Total:")
                                        Text("₹${"%,.2f".format(brs.unclearedChequesTotal)}", fontWeight = FontWeight.Bold, color = Color(0xFFDC2626))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // Issue Cheque Dialog
    if (showIssueChequeDialog) {
        var chequeNo by remember { mutableStateOf("") }
        var partyName by remember { mutableStateOf("") }
        var amountText by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showIssueChequeDialog = false },
            title = { Text("Issue Cheque") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = chequeNo,
                        onValueChange = { chequeNo = it },
                        label = { Text("Cheque Number") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = partyName,
                        onValueChange = { partyName = it },
                        label = { Text("Payee Name") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = amountText,
                        onValueChange = { amountText = it },
                        label = { Text("Amount (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val amt = amountText.toDoubleOrNull() ?: 0.0
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.issueCheque(
                            ChequeEntry(
                                chequeNumber = chequeNo.ifEmpty { "CHQ-${(100000..999999).random()}" },
                                issueDate = todayStr,
                                bankAccount = "SGPC Central Bank A/C",
                                partyName = partyName.ifEmpty { "General Beneficiary" },
                                amount = amt,
                                status = "Pending"
                            )
                        )
                        showIssueChequeDialog = false
                    }
                ) {
                    Text("Issue Cheque")
                }
            },
            dismissButton = {
                TextButton(onClick = { showIssueChequeDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
