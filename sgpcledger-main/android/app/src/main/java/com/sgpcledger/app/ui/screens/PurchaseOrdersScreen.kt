package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.sgpcledger.app.data.PoItem
import com.sgpcledger.app.data.PurchaseOrder
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PurchaseOrdersScreen(viewModel: MainViewModel) {
    val purchaseOrders by viewModel.repository.purchaseOrders.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showCreatePoDialog by remember { mutableStateOf(false) }

    val filteredOrders = when (selectedTab) {
        1 -> purchaseOrders.filter { it.status == "Submitted" }
        2 -> purchaseOrders.filter { it.status == "Approved by Branch" }
        3 -> purchaseOrders.filter { it.status == "Closed" || it.status == "Paid" }
        else -> purchaseOrders
    }

    Scaffold(
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { showCreatePoDialog = true },
                icon = { Icon(Icons.Default.Add, contentDescription = "Create PO") },
                text = { Text("Create PO") },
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
                text = "Purchase Orders & Store Requisitions",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("All (${purchaseOrders.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Submitted", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 2, onClick = { selectedTab = 2 }) {
                    Text("Approved", modifier = Modifier.padding(12.dp))
                }
            }

            LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                items(filteredOrders) { po ->
                    PoCard(
                        po = po,
                        onApprove = { viewModel.repository.updatePoStatus(po.id, "Approved by Branch") }
                    )
                }
            }
        }
    }

    // Create PO Dialog
    if (showCreatePoDialog) {
        var vendorName by remember { mutableStateOf("") }
        var purposeText by remember { mutableStateOf("") }
        var itemName by remember { mutableStateOf("") }
        var quantityText by remember { mutableStateOf("1") }
        var rateText by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showCreatePoDialog = false },
            title = { Text("Create Purchase Order") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = vendorName,
                        onValueChange = { vendorName = it },
                        label = { Text("Vendor / Firm Name") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    OutlinedTextField(
                        value = purposeText,
                        onValueChange = { purposeText = it },
                        label = { Text("Purpose / Justification") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    HorizontalDivider()

                    Text("Add Initial Line Item:", fontWeight = FontWeight.Bold)

                    OutlinedTextField(
                        value = itemName,
                        onValueChange = { itemName = it },
                        label = { Text("Item Name") },
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        OutlinedTextField(
                            value = quantityText,
                            onValueChange = { quantityText = it },
                            label = { Text("Qty") },
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = rateText,
                            onValueChange = { rateText = it },
                            label = { Text("Rate (₹)") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val qty = quantityText.toIntOrNull() ?: 1
                        val rate = rateText.toDoubleOrNull() ?: 0.0
                        val estAmount = qty * rate
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.createPurchaseOrder(
                            PurchaseOrder(
                                poNumber = "PO-2026-${(100..999).random()}",
                                purpose = purposeText.ifEmpty { "Store requisition procurement" },
                                createdAt = todayStr,
                                vendorName = vendorName.ifEmpty { "General Vendor" },
                                items = listOf(
                                    PoItem(
                                        name = itemName.ifEmpty { "Required Provision Item" },
                                        quantity = qty,
                                        rate = rate,
                                        estimatedAmount = estAmount
                                    )
                                ),
                                status = "Submitted"
                            )
                        )
                        showCreatePoDialog = false
                    }
                ) {
                    Text("Submit PO")
                }
            },
            dismissButton = {
                TextButton(onClick = { showCreatePoDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
fun PoCard(
    po: PurchaseOrder,
    onApprove: () -> Unit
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
                    Icon(imageVector = Icons.Default.ShoppingCart, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Text(text = po.poNumber, fontWeight = FontWeight.Bold)
                }
                SuggestionChip(
                    onClick = {},
                    label = { Text(po.status, color = if (po.status.contains("Approved")) Color(0xFF059669) else Color(0xFFD97706)) }
                )
            }

            Spacer(modifier = Modifier.height(6.dp))
            Text(text = "Vendor: ${po.vendorName}", fontWeight = FontWeight.SemiBold)
            Text(text = "Purpose: ${po.purpose}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

            HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))

            po.items.forEach { item ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(text = "• ${item.name} (x${item.quantity})", style = MaterialTheme.typography.bodySmall)
                    Text(text = "₹${"%,.0f".format(item.estimatedAmount)}", style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.Bold)
                }
            }

            Spacer(modifier = Modifier.height(10.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Total: ₹${"%,.2f".format(po.totalAmount)}",
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )

                if (po.status == "Submitted") {
                    Button(
                        onClick = onApprove,
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        Icon(imageVector = Icons.Default.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Approve PO", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}
