package com.sgpcledger.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.QrCode
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.sgpcledger.app.data.FixedAsset
import com.sgpcledger.app.viewmodel.MainViewModel
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AssetsInventoryScreen(viewModel: MainViewModel) {
    val assets by viewModel.repository.assets.collectAsState()
    val stockItems by viewModel.repository.stockItems.collectAsState()

    var selectedTab by remember { mutableIntStateOf(0) }
    var showAddAssetDialog by remember { mutableStateOf(false) }

    Scaffold(
        floatingActionButton = {
            if (selectedTab == 0) {
                ExtendedFloatingActionButton(
                    onClick = { showAddAssetDialog = true },
                    icon = { Icon(Icons.Default.Add, contentDescription = "Add Asset") },
                    text = { Text("Add Asset") },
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
                text = "Fixed Assets & Store Inventory",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )

            PrimaryTabRow(selectedTabIndex = selectedTab) {
                Tab(selected = selectedTab == 0, onClick = { selectedTab = 0 }) {
                    Text("Fixed Assets (${assets.size})", modifier = Modifier.padding(12.dp))
                }
                Tab(selected = selectedTab == 1, onClick = { selectedTab = 1 }) {
                    Text("Store Stock (${stockItems.size})", modifier = Modifier.padding(12.dp))
                }
            }

            when (selectedTab) {
                0 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(assets) { asset ->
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
                                            Icon(imageVector = Icons.Default.QrCode, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                            Text(text = asset.assetTag, fontWeight = FontWeight.Bold)
                                        }
                                        SuggestionChip(onClick = {}, label = { Text(asset.status) })
                                    }
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(text = asset.name, fontWeight = FontWeight.Bold)
                                    Text(text = "Category: ${asset.category} | Location: ${asset.location}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    HorizontalDivider(modifier = Modifier.padding(vertical = 10.dp))
                                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                        Text(text = "Purchased: ${asset.purchaseDate}", style = MaterialTheme.typography.labelSmall)
                                        Text(text = "Cost: ₹${"%,.2f".format(asset.purchaseCost)}", fontWeight = FontWeight.Bold, color = MaterialTheme.colorScheme.primary)
                                    }
                                }
                            }
                        }
                    }
                }
                1 -> {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        items(stockItems) { stock ->
                            ElevatedCard(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(12.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(16.dp)
                                ) {
                                    Icon(imageVector = Icons.Default.Inventory2, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(text = stock.name, fontWeight = FontWeight.Bold)
                                        Text(text = "Category: ${stock.category}", style = MaterialTheme.typography.bodySmall)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        SuggestionChip(onClick = {}, label = { Text("${stock.quantity} ${stock.unit}") })
                                        if (stock.quantity <= stock.reorderLevel) {
                                            Text("Low Stock Alert", style = MaterialTheme.typography.labelSmall, color = Color(0xFFDC2626))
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

    // Add Asset Dialog
    if (showAddAssetDialog) {
        var assetName by remember { mutableStateOf("") }
        var category by remember { mutableStateOf("General Equipment") }
        var locationText by remember { mutableStateOf("") }
        var costText by remember { mutableStateOf("") }

        AlertDialog(
            onDismissRequest = { showAddAssetDialog = false },
            title = { Text("Register Fixed Asset") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    OutlinedTextField(
                        value = assetName,
                        onValueChange = { assetName = it },
                        label = { Text("Asset Name") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = locationText,
                        onValueChange = { locationText = it },
                        label = { Text("Location (Gurdwara/Building)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = costText,
                        onValueChange = { costText = it },
                        label = { Text("Purchase Cost (₹)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val cost = costText.toDoubleOrNull() ?: 0.0
                        val todayStr = SimpleDateFormat("dd-MM-yyyy", Locale.getDefault()).format(Date())

                        viewModel.repository.addAsset(
                            FixedAsset(
                                assetTag = "SGPC-AST-${(100..999).random()}",
                                name = assetName.ifEmpty { "Registered Asset" },
                                category = category,
                                location = locationText.ifEmpty { "Central Store Depot" },
                                purchaseDate = todayStr,
                                purchaseCost = cost
                            )
                        )
                        showAddAssetDialog = false
                    }
                ) {
                    Text("Register Asset")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddAssetDialog = false }) {
                    Text("Cancel")
                }
            }
        )
    }
}
